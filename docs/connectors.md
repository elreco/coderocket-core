# Connections and plugins

Connections are optional. Change the local `.env`, then run `docker compose up -d --force-recreate`. This is a trusted, single-operator instance. Outbound connectors are shared among the operator’s bots. Use separate deployments and volumes for mutually untrusted operators. Never embed credentials in a scenario.

## Outbound connections

Set `CONNECTORS_JSON` to one JSON object. With Docker Compose, use a single line wrapped in single quotes. Replace these example destinations with services you control.

```dotenv
CONNECTORS_JSON='{"rss":"https://example.org/feed.xml","source":"https://example.org/prices.json","webhook":"https://example.org/events"}'
```

| Entry | Format and effect |
| --- | --- |
| `source` | Public HTTPS JSON. A price or stock step with key `item` reads a number from `{"item":21}`, the step kind or `value`. |
| `rss` | HTTPS RSS or Atom. The first entry is identified by its text and URL. A summary also needs a provider key. |
| `rest`, `webhook`, `n8n`, `make` | HTTPS POST of `{"text":"hello","id":"…"}`. Use the Idempotency-Key header to deduplicate. |
| `discord` | Discord webhook under `https://discord.com/api/webhooks/`. Mentions disabled. |
| `database` | Object with `url` for a PostgREST endpoint and `key` for a narrowly scoped insert credential. Provide a unique id column and text column. |
| `sheets` | Service account object with `client_email`, `private_key`, `spreadsheet` and optional `range`. Share only the intended sheet with the service account. |
| `channel` | Telegram private channel ID starting with `-100`. Give the bot permission to invite users. Telegram manages the paid invite. |

Sources are polled about once a minute while running on Telegram. Schedules use UTC. Crypto alerts read public USD prices from CoinGecko. Set `COINGECKO_KEY` for a demo API key. The connector does not execute trades. Custom HTTPS requests use public IPv4 destinations, reject redirects and limit response size.

## Incoming events

An optional random `INBOUND_SECRET` of 32 or more characters protects `POST /hooks/<bot-id>`. The exported bot exposes `POST /events` on port 3219 when configured. Keep the studio private. If remote delivery is necessary, forward only the exact hook path through TLS and pass a local Host header to the studio. Send JSON, `Content-Type: application/json` and `Authorization: Bearer <secret>`. Match a block key. Message and payment events are never accepted here.

```jsonl
{"type":"hook","key":"order","id":"order-13","text":"Ready for pickup"}
{"type":"price","key":"BTC","value":71000}
{"type":"rss","key":"news","id":"article-134","text":"A new post"}
```

Send a stable id for each logical feed or webhook event. The price block triggers once per crossing. Subscribers opt in with `/start` and leave with `/stop`.

## Telegram Stars

Set `PAYMENT_SUPPORT` to a working contact. Use a private test bot and verify [Telegram's current rules](https://core.telegram.org/bots/payments-stars) before selling. Digital purchases use XTR. The member block issues a 30-day renewable subscription. The shop block delivers a one-time digital item. Configure members-only access in the visual editor. A payment must match the user, step, amount and currency. Cancellation preserves the paid period. A refund or expiration removes that entitlement. The operator can review orders in Logs. Use care with live refunds. Local previews never grant production access.

## Plugins

Place a JSON manifest in `plugins/` and rebuild. The [example plugin](../plugins/uppercase.json) sets a name, command, description and expression. Add it under Plugins, save and send `/upper hello` in local execution. The expression receives `text` and runs in a fresh QuickJS context with a 40 ms interrupt deadline and bounded memory. No Node or network functions are exposed. A plugin cannot register a new secret or execute arbitrary host code. Only referenced plugin manifests are exported.

To add a transport adapter, extend the connector enum in `engine/index.ts`, validation and sender in `lib/connect.ts`, then add a stub-based test and document its permissions.
## Order and booking destinations

A store or calendar can notify the team after a confirmed request. Choose a private destination and consider whether that service should receive contact details. All fields below are entries inside CONNECTORS_JSON. Store only in the environment. Never paste secrets into a prompt, bot, template, issue or screenshot.

| Key | Configuration and permissions |
| --- | --- |
| slack | [Incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) URL on hooks.slack.com. Uses a plain-text section. |
| zapier | [Catch Hook](https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks) URL on hooks.zapier.com. Deduplicate using id. |
| airtable | Object with token, base (app ID), table (tbl ID) and field (text column). Limit to [creating records](https://airtable.com/developers/web/api/create-records) in the intended base. |
| notion | Object with token and page (parent page ID). Limit the integration to [inserting child pages](https://developers.notion.com/reference/post-page) there. |
| calendar | Object with client_email, private_key and calendar (calendar ID). Share a dedicated calendar with this service account. Enable Calendar API and turn on Google Calendar in the booking settings. [Insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), [update](https://developers.google.com/workspace/calendar/api/v3/reference/events/update) and [cancel](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete) use the same event ID. The bot is authoritative. |

The Studio inbox is available without connectors. Delivery attempts can repeat after a network interruption. Use the order ID for reconciliation. Use synthetic data for verification. A successful local preview never proves that an external account has permissions.
