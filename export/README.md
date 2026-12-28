# Your standalone Telegram bot

This directory contains your saved bot, the execution engine, the selected plugins and the runner. Keep bot.json private. It contains your messages and may contain paid content. No account is needed.

## Test locally

Use Node.js 22.16+ or Docker. Run `npm ci`, `npm run check`, then `npm run --silent local`. Paste one JSON event per line. End input to exit.

```jsonl
{"type":"message","text":"/start"}
{"type":"price","key":"BTC","value":71000}
{"type":"price","key":"BTC","value":72000}
```

With a BTC > 70000 alert and fresh data the last two results contain one notification then zero. Each result includes a messages array. The local mode simulates network effects. It will never contact Telegram. A local Docker alternative is `docker build -t my-bot .` followed by `docker run --rm -i --network none my-bot npm run --silent local`.

## Run with Telegram

Use a dedicated bot. Stop every other poller and remove its webhook yourself. Copy .env.example to .env and set TELEGRAM_TOKEN. Run `npm start` or use the Docker image with `docker run --rm --env-file .env -v my-bot-data:/bot/data my-bot`. Use raw JSON without outer shell quotes for Docker's --env-file. One instance and one durable data directory per bot. Keep your volume when updating bot.json. Users must start the bot. Bot API polling does not require public HTTPS. The runner refuses to override an existing webhook.

Set OPENAI_API_KEY and optionally OPENAI_MODEL or ANTHROPIC_API_KEY for AI blocks. Your provider may charge you. COINGECKO_KEY is optional. Set PAYMENT_SUPPORT to a real contact for Stars sales. CONNECTORS_JSON maps source, rss, webhook, discord, make, n8n and rest to HTTPS URLs, channel to a private channel ID, database to an object with url and key, and sheets to an object with client_email, private_key, spreadsheet and range. Prices use a numeric value field or a field named after the product. Set INBOUND_SECRET to at least 32 random characters to enable POST /events on port 3219 with Authorization Bearer and application/json. Expose that route only behind TLS. Supported event types are price, rss and hook. Give feed and webhook events a stable id.

State is stored in data/core.sqlite. Back up the entire stopped data directory. No delivery service can guarantee exactly-once Telegram delivery across a crash after a successful network request. The engine is covered by engine/LICENSE. No new license is granted for the other components by this file.

## Before delivering a project

Keep THIRD_PARTY_NOTICES.md and any added plugin licenses with copies. Commercial delivery of a complete bot requires the rights to each component, including the runner and the content. The engine has an MIT notice in engine/LICENSE. This preview has no project-wide license for the runner or the ZIP. Review redistribution rights, including those for plugins, sample material and your client content. Environment values are intentionally blank. Never embed credentials in commands, messages or bot.json.

## Optional payments

Digital goods use Telegram Stars. Configure PAYMENT_SUPPORT and check /terms and /paysupport before launch. Use /offers and /balance to review prices and access. A trial requires /trial followed by the offer name. It never initiates a payment. For physical pickup only, configure the payments key of CONNECTORS_JSON with your own BotFather provider token. Never put secrets in bot.json.

The export includes the pricing rules, not your prior order history or Studio. Keep the same durable data directory across upgrades. Reconcile refunds, provider disputes and manual referral shares. See the [merchant guide](https://github.com/elreco/coderocket-core/blob/main/docs/monetization.md).
## Interactive projects

Use `npm run local` with `{"type":"message","text":"/start"}`. Replay returned buttons by adding `"type":"message"` to each selected button object. Enter /history to see this test chat's orders and bookings. No external delivery occurs in local mode.

For a Telegram Mini App provide `MINI_ORIGIN` as a public HTTPS origin without a trailing slash, and reverse proxy /api/mini/exported to port 3220. Keep data and credentials private. Only the configured bot can authenticate a Telegram session. Configure payment support before enabling sales. Read the [interactive deployment guide](https://github.com/elreco/coderocket-core/blob/main/docs/interactive-bots.md).
