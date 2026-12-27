import { z } from 'zod'
import { containsCredential } from './credentials'
import { ensure, Problem } from './base'
import {
  proposal,
  businessInputs,
  businessStats,
  validBusiness,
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
const integer = { type: 'integer' }
const suggestionSchema = closed({
  model: { type: 'string', enum: ['free', 'subscription', 'purchase', 'credits'] },
  index: integer,
  amount: integer,
  trialDays: integer,
  free: integer,
  credits: {
    ...integer,
    description:
      'Units per prepaid pack. For model credits choose 1 to 100000, normally 20. Use 0 only for other models.',
  },
  experiment: { type: 'string', enum: ['sample', 'onboarding', 'retention', 'pricing', 'referrals'] },
})
const commerceFields = closed({
  trialDays: integer,
  credits: integer,
  commission: integer,
  promoCode: str,
  discount: integer,
  free: integer,
  cost: integer,
  daily: integer,
})
// Both providers return a declarative subset. No payment tokens or physical goods here.
const nonnegative = z.number().int().nonnegative()
const businessChange = z
  .object({
    trialDays: nonnegative,
    credits: nonnegative,
    commission: nonnegative,
    promoCode: z.string(),
    discount: nonnegative,
    free: nonnegative,
    cost: nonnegative,
    daily: nonnegative,
  })
  .partial()
  .strict()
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
      tracking: {
        anyOf: [{ type: 'null' }, closed({ durationMinutes: integer, everyMinutes: integer })],
      },
      connector: { ...str, enum: connectors },
      requires: str,
      questions: { type: 'array', items: str },
      business: { anyOf: [{ type: 'null' }, commerceFields] },
    }),
  },
})
type Policy = {
  openAIEnabled: () => boolean
  openAIModel: () => string
  // Operators must opt in to a second, separately budgeted provider call.
  retryInvalidDraft?: boolean
  reserveOpenAI?: (
    model: string,
    body: string,
    maxOutput: number,
  ) => Promise<(usage: any) => Promise<void>>
}
export function createAI({ openAIEnabled, openAIModel, reserveOpenAI, retryInvalidDraft }: Policy) {
  const providers = () => [
    ...(openAIEnabled() ? ['OpenAI'] : []),
    ...(process.env.ANTHROPIC_API_KEY ? ['Claude'] : []),
    'Local',
  ]
  async function ai(
    system: string,
    input: string,
    provider = providers()[0],
    structured: boolean | 'strategy' = false,
  ) {
    const schema = structured === 'strategy' ? suggestionSchema : workflowSchema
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
                      schema,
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
            ...(structured ? { output_config: { format: { type: 'json_schema', schema } } } : {}),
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
  async function advise(p: string, flow: Flow, provider: string, metrics: unknown) {
    const stats = businessStats.optional().parse(metrics)
    const raw = await ai(
      'Propose one optional experiment for this Telegram bot. Use only the aggregate statistics provided. Never promise revenue. Model free means keep it free. Suggest free for non-commercial bots or when no eligible feature exists. Otherwise choose a single unlocked feature index. Never lock a payment, moderation or channel block. Recurring subscriptions renew every 30 days in XTR. Credits are a prepaid one-time pack. For model credits, supply the paid pack size in credits (usually 20) and the separate daily allowance in free. For every paid model set a positive amount. Return the exact zero-based index of an eligible feature. Use Stars amount 1 to 10000. Trial days 0 to 365 for subscriptions only. Free uses per UTC day 0 to 10000. Use zero for unused fields. No external checkout. Never output personal data.',
      JSON.stringify({ goal: p, locale: flow.locale, features: businessInputs(flow), stats }),
      provider,
      'strategy',
    )
    const result = proposal.safeParse(JSON.parse(raw))
    ensure(result.success && flow.steps[result.data.index], 'generation')
    const v = result.data
    // A provider can return zero for an unspecified pack size. Match the visual editor
    // default in the proposal only. The seller still reviews it before applying it.
    if (v.model === 'credits' && v.credits === 0) v.credits = 20
    ensure(
      v.model === 'free' ||
        (v.amount > 0 &&
          !flow.steps[v.index].requires &&
          !['member', 'channel', 'shop', 'moderate'].includes(flow.steps[v.index].kind)),
      'generation',
    )
    return v
  }
  async function generate(p: string, l: Locale, provider: string, previous?: Flow) {
    ensure(!needsExternalAction(p), 'unsupported', 422)
    ensure(!previous?.steps.some((s) => s.kind === 'script'), 'script')
    const release =
      /^(?:please |merci de )?(?:remove (?:the )?paywall|make .{1,40} (?:public|free)|(?:retire|supprime) (?:le )?paywall|rends? .{1,40} (?:public|gratuit))/i.test(
        p.trim(),
      )
    const system =
      'Design Telegram automation as JSON only. Respond in ' +
      l +
      '. For crypto, stock or price: use tracking=null for threshold crossings. For monitoring over time, performance, summaries or regular updates set tracking={durationMinutes,everyMinutes} instead. Convert user time units to whole minutes. durationMinutes=0 means ongoing, everyMinutes=0 means only a final report at the end. Never set both to 0. Honor explicit timing. If cadence is left open choose a useful frequency for the period and mention it in the welcome. Tracking begins with the first fresh sample after /start. The engine includes baseline, current, percentage change and sampled range. No historical prices, forecasts or trade execution. For crypto use a CoinGecko coin ID or a supported ticker (BTC ETH SOL DOGE ADA XRP), price in USD. Use {key} and {value} in step text, amount=0 and below=false for tracking. Keep existing tracking on unrelated edits. Set tracking=null on all other blocks.' +
      ' Bots are free by default. Only add sales on explicit request. Never guarantee income, use external payments for digital goods or add checkout links. Physical sales require manual setup, return unsupported when requested. Preserve existing offers. For digital products use shop. For buy-once access, set requires to shop id. For prepaid credits put business.credits on shop, require its id on metered features. For subscriptions use member. Put business.trialDays on member only. Optional promotion per offer uses promoCode in upper case and discount 1-99 percent. For referral commissions put commission integer percent on offer and add referral step. A gated feature may have business.free uses per UTC day. Set daily as total cap, cost in credits per use on a gated feature only. Null business means no change. Only include a business object for configured features, use 0 and empty string to disable unused fields. Offer keys are slash commands. Include discovery, preview and upgrade instructions in welcome when commercial. Use only the following block kinds and fields. No scripts or credentials. Keep existing step IDs. Only remove access restrictions if explicitly requested, retaining the exact feature ID. Give new steps unique short IDs. For paid alerts, add a member step and reference that membership id in the alerts requires field. Use requires="" for public features. Never gate member, channel, shop or moderate. Never include paid content in welcome. Key is command, symbol, UTC HH:MM, quiz answer or event key. Amount is threshold or Stars. Replace {value}, {key}, {text}, {link} at runtime. If the requested behavior cannot be implemented with these blocks or integrations, return unsupported=true and no steps. Never claim execution with a canned reply. Otherwise unsupported=false. Use questions=[] unless gathering multiple answers via a slash command on lead, support or forward. Use up to 8 questions of 240 characters each. Use "Question | A | B" to validate choices. A booking can ask one question for a slot. No external calendar sync. Shape: {unsupported,name,locale,welcome,steps:[]}. Supported blocks: ' +
      JSON.stringify(
        kinds
          .filter((k) => k !== 'script')
          .map((k) => ({ ...block(k, l), id: undefined, description: catalog[k][2] })),
      ) +
      '. Omit description. Every step needs nonempty text. An assistant responds to plain messages, never slash commands. Its key is the empty string. Use the example key for other steps when unspecified. Set connector to webhook unless another is requested. Names must be at most 60 characters, welcomes at most 1200, step text at most 2000. Crypto symbols contain only letters, numbers or hyphens. Max 12 steps.' +
      ' Use unique offer commands. Never use /start, /stop, /offers, /balance, /trial, /terms, /cancel or /paysupport as offer commands. A prepaid pack needs two separate steps. Only the shop has the amount in Stars and business.credits for the pack size. Only the gated feature has business.free and business.cost, with requires equal to the exact shop id (not the command). Use daily=0 unless a separate total usage ceiling was requested. A nonzero total ceiling must exceed free.'
    const input = JSON.stringify({ previous, prompt: p })
    const raw = await ai(system, input, provider, true)
    try {
      return parseDraft(raw, l, previous, release)
    } catch (e) {
      // Never replay an edit, unsafe output, unsupported request or provider failure.
      // Regenerate from the original input only, without feeding untrusted output back.
      if (!retryInvalidDraft || previous || !(e instanceof InvalidDraft)) throw e
      const guidance =
        ' The last draft did not pass validation. Build a fresh scenario. Check unique IDs, command names, field lengths, business settings and access references. Keep the requested features, amounts and quotas exactly. Return unsupported if they cannot be represented.'
      const second = await ai(system + guidance, input, provider, true)
      return parseDraft(second, l, previous, release)
    }
  }
  class InvalidDraft extends Problem {
    constructor() {
      super('generation', 422)
    }
  }
  function parseDraft(raw: string, l: Locale, previous: Flow | undefined, release: boolean) {
    try {
      const obj = JSON.parse(raw.replace(/^```(json)?|```$/gi, ''))
      ensure(!obj.unsupported, 'unsupported', 422)
      ensure(!containsCredential(obj), 'credential')
      if (Array.isArray(obj.steps) && obj.steps.some((s: Step) => s?.kind === 'script'))
        throw new Problem('ai')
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
        const previousStep = previous?.steps.find((x) => x.id === s.id)
        const { business: edit, ...rawStep } = s as Step & { business?: unknown }
        const business = edit == null ? null : businessChange.parse(edit)
        delete rawStep.offer
        delete rawStep.meter
        const step = { ...rawStep, id: ids.get(s.id)!, requires }
        if (s.tracking === undefined && previousStep?.tracking) step.tracking = previousStep.tracking
        if (step.tracking == null) delete step.tracking
        if (previousStep?.offer?.pickup) return previousStep
        if (previousStep?.offer) step.offer = previousStep.offer
        if (previousStep?.meter) step.meter = previousStep.meter
        if (release && previousStep?.requires && !requires) {
          if (previousStep.meter?.daily) step.meter = { daily: previousStep.meter.daily }
          else delete step.meter
        }
        if (business) {
          const { trialDays, credits, commission, promoCode, discount, free, cost, daily } = business
          ensure(Boolean(promoCode) === Boolean(discount), 'generation')
          if (trialDays || credits || commission || promoCode || discount)
            step.offer = {
              ...previousStep?.offer,
              ...(trialDays ? { trialDays } : {}),
              ...(credits ? { credits } : {}),
              ...(commission ? { commission } : {}),
              ...(promoCode && discount ? { promo: { code: promoCode, percent: discount } } : {}),
            }
          if (free || cost || daily)
            step.meter = {
              ...previousStep?.meter,
              ...(free ? { free } : {}),
              ...(cost ? { cost } : {}),
              ...(daily ? { daily } : {}),
            }
        }
        ensure(!step.offer?.pickup, 'generation')
        if (!requires) delete step.requires
        if (step.questions?.length === 0) delete step.questions
        return step
      })
      for (const step of previous?.steps ?? []) {
        if (step.offer?.pickup)
          ensure(
            obj.steps.some((next: Step) => next.id === step.id && next.offer?.pickup),
            'generation',
          )
        if (step.requires)
          ensure(
            obj.steps.some(
              (next: Step) =>
                next.id === step.id && (next.requires === step.requires || (release && !next.requires)),
            ),
            'generation',
          )
      }
      ensure(validBusiness(obj.steps), 'generation')
      ensure(!containsCredential(obj), 'credential')
      return scenario.parse({ ...obj, locale: l })
    } catch (e) {
      if (e instanceof Problem && ['unsupported', 'credential'].includes(e.message)) throw e
      if (e instanceof Problem && e.message === 'ai') throw new Problem('generation', 422)
      throw new InvalidDraft()
    }
  }
  return { providers, ai, generate, advise }
}
