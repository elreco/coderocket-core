import { containsCredential } from './credentials'
import { ensure, Problem } from './base'
import {
  catalog,
  needsExternalAction,
  connectors,
  block,
  kinds,
  scenario,
  type Flow,
  type Locale,
  type Step,
} from '../engine'

function closed(properties: Record<string, unknown>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}
const str = { type: 'string' }
const workflowSchema = closed({
  unsupported: { type: 'boolean' },
  name: str,
  locale: { ...str, enum: ['en', 'fr'] },
  welcome: str,
  steps: {
    type: 'array',
    items: closed({
      id: str,
      kind: { ...str, enum: kinds.filter((k) => k !== 'script') },
      text: str,
      key: str,
      amount: { type: 'number' },
      below: { type: 'boolean' },
      connector: { ...str, enum: connectors },
      requires: str,
      questions: { type: 'array', items: str },
    }),
  },
})
type Policy = {
  openAIEnabled: () => boolean
  openAIModel: () => string
  reserveOpenAI?: (
    model: string,
    body: string,
    maxOutput: number,
  ) => Promise<(usage: any) => Promise<void>>
}
export function createAI({ openAIEnabled, openAIModel, reserveOpenAI }: Policy) {
  const providers = () => [
    ...(openAIEnabled() ? ['OpenAI'] : []),
    ...(process.env.ANTHROPIC_API_KEY ? ['Claude'] : []),
    'Local',
  ]
  async function ai(system: string, input: string, provider = providers()[0], structured = false) {
    ensure(!containsCredential([system, input]), 'credential')
    ensure(providers().includes(provider) && provider !== 'Local', 'ai', 503)
    const oa = provider === 'OpenAI'
    const model = oa ? openAIModel() : process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5'
    const maxOutput = structured ? 2500 : 900
    const body = JSON.stringify(
      oa
        ? {
            model,
            store: false,
            service_tier: 'default',
            ...(model === 'gpt-6-luna' ? { reasoning: { effort: 'none' } } : {}),
            ...(structured
              ? {
                  text: {
                    format: {
                      type: 'json_schema',
                      name: 'bot_scenario',
                      strict: true,
                      schema: workflowSchema,
                    },
                  },
                }
              : {}),
            instructions: system,
            input,
            max_output_tokens: maxOutput,
          }
        : {
            model,
            system,
            max_tokens: 2500,
            ...(structured
              ? { output_config: { format: { type: 'json_schema', schema: workflowSchema } } }
              : {}),
            messages: [{ role: 'user', content: input }],
          },
    )
    const settle = oa ? await reserveOpenAI?.(model, body, maxOutput) : undefined
    const r = await fetch(
      oa ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        signal: AbortSignal.timeout(24000),
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          ...(oa
            ? { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }
            : { 'anthropic-version': '2023-06-01', 'x-api-key': process.env.ANTHROPIC_API_KEY! }),
        },
        body,
      },
    ).catch(() => {
      throw new Problem('ai_unavailable', 503)
    })
    if (!r.ok) {
      // Keep diagnostics useful without logging provider messages, prompts or keys.
      const rawCode = await r
        .json()
        .then((j) => j?.error?.code)
        .catch(() => undefined)
      const code = [
        'model_not_found',
        'insufficient_quota',
        'api_key_spend_limit_exceeded',
        'invalid_api_key',
        'invalid_json_schema',
        'rate_limit_exceeded',
        'unsupported_parameter',
        'unsupported_value',
        'missing_scope',
      ].includes(rawCode)
        ? rawCode
        : 'upstream'
      console.warn('AI provider', provider, r.status, code)
      if (code === 'api_key_spend_limit_exceeded') throw new Problem('ai_budget', 429)
      throw new Problem('ai_unavailable', 502)
    }
    const data = await r.json()
    await settle?.(data.usage)
    const text = oa
      ? data.output
          .find((o: any) => o.type === 'message')
          ?.content?.find((o: any) => o.type === 'output_text')?.text
      : data.content[0]?.text
    ensure(typeof text === 'string' && text, 'ai', 502)
    return text as string
  }
  async function generate(p: string, l: Locale, provider: string, previous?: Flow) {
    ensure(!needsExternalAction(p), 'unsupported', 422)
    ensure(!previous?.steps.some((s) => s.kind === 'script'), 'script')
    const system =
      'Design Telegram automation as JSON only. Respond in ' +
      l +
      '. Use only the following block kinds and fields. No scripts or credentials. Keep existing step IDs and paid access rules. Give new steps unique short IDs. For paid alerts, add a member step and reference that membership id in the alerts requires field. Use requires="" for public features. Never gate member, channel, shop or moderate. Never include paid content in welcome. Key is command, symbol, UTC HH:MM, quiz answer or event key. Amount is threshold or Stars. Replace {value}, {key}, {text}, {link} at runtime. If the requested behavior cannot be implemented with these blocks or integrations, return unsupported=true and no steps. Never claim execution with a canned reply. Otherwise unsupported=false. Use questions=[] unless gathering multiple answers via a slash command on lead, support or forward. Use up to 8 questions of 240 characters each. Use "Question | A | B" to validate choices. A booking can ask one question for a slot. No external calendar sync. Shape: {unsupported,name,locale,welcome,steps:[]}. Supported blocks: ' +
      JSON.stringify(
        kinds
          .filter((k) => k !== 'script')
          .map((k) => ({ ...block(k, l), id: undefined, description: catalog[k][2] })),
      ) +
      '. Omit description. Use the exact field names. Every step needs text and a key, using the example key when unspecified. Set connector to webhook unless another is requested. Names must be at most 60 characters, welcomes at most 1200, step text at most 2000. Crypto symbols contain only letters, numbers or hyphens. Max 12 steps.'
    const raw = await ai(system, JSON.stringify({ previous, prompt: p }), provider, true)
    try {
      const obj = JSON.parse(raw.replace(/^```(json)?|```$/gi, ''))
      ensure(!obj.unsupported, 'unsupported', 422)
      delete obj.unsupported
      const ids = new Map<string, string>()
      for (const s of obj.steps as Step[]) {
        ensure(typeof s.id === 'string' && s.id.length > 0 && !ids.has(s.id), 'generation')
        const existing = previous?.steps.find((x) => x.id === s.id)
        ensure(!existing || existing.kind === s.kind, 'generation')
        ids.set(s.id, existing?.id ?? crypto.randomUUID())
      }
      obj.steps = obj.steps.map((s: Step) => {
        const requires = s.requires ? ids.get(s.requires) : undefined
        ensure(!s.requires || requires, 'generation')
        const step = { ...s, id: ids.get(s.id)!, requires }
        if (!requires) delete step.requires
        if (step.questions?.length === 0) delete step.questions
        return step
      })
      for (const step of previous?.steps ?? []) {
        if (step.requires)
          ensure(
            obj.steps.some((next: Step) => next.id === step.id && next.requires === step.requires),
            'generation',
          )
      }
      ensure(!containsCredential(obj), 'credential')
      ensure(!obj.steps.some((s: Step) => s.kind === 'script'), 'ai')
      return scenario.parse({ ...obj, locale: l })
    } catch (e) {
      if (e instanceof Problem && ['unsupported', 'credential'].includes(e.message)) throw e
      throw new Problem('generation', 422)
    }
  }
  return { providers, ai, generate }
}
