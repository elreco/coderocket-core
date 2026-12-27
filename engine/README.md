# @coderocket/engine

The MIT-licensed TypeScript engine has one runtime dependency, Zod. Use Node.js 22+ with tsx or a TypeScript bundler. No database, bot token or provider account is required to evaluate a flow.

```ts
import { localBuild, run, scenario } from '@coderocket/engine'

const flow = scenario.parse(localBuild('BTC above 70000', 'en'))
const start = run(flow, { type: 'message', text: '/start' })
const price = { type: 'price' as const, key: 'BTC', value: 71000, text: '' }
const first = run(flow, price, start.memory)
const second = run(flow, price, first.memory)
// first.effects.length === 1, second.effects.length === 0
```

Persist Memory per bot and chat. Supply only verified paid step IDs and check them again at delivery time. For RSS, webhook and schedule triggers supply a stable event ID. Deduplicate transport IDs before calling run. Scripts are emitted as effects. The engine does not evaluate them. The host supplies the isolated runtime, message limits and deployment policy.

The rest of the hosted product is separate from this license.
