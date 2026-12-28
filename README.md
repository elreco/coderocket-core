# CodeRocket Core · Self-hosted Telegram bot builder

**Build Telegram bots with AI. Turn them into businesses.**

[**Try the writing bot**](https://coderocket.app/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github) · [Watch it in Telegram (1:14)](https://youtu.be/UpxLO-lCsmY) · [Run three exports](#run-three-exported-bots) · [Install with Docker](#quick-start) · [22 templates](#telegram-bot-templates) · [Français](README.fr.md)

Build a bot visually or with your own AI key, test it locally and export a standalone TypeScript project. Keep it free, sell access or offer extra replies through Telegram Stars. Core runs without a CodeRocket account or subscription.

**[Try a booking in Telegram](https://t.me/CodeRocketManagerBot?start=demo_en)** · Book a haircut at a fictional salon, move it, then open the template to build your own bot. No CodeRocket account needed.

[![DraftPilot in the Telegram simulator. Two free edits each day, then 20 more for 100 Stars. Open the editable demo.](docs/draftpilot.png)](https://coderocket.app/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github)

## What happens on the third message?

1. [Open AI SaaS Bot](https://coderocket.app/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github), the template we named DraftPilot in the film. Send `/start`, then three short sentences, one at a time. The first two use the daily allowance. The third prompts you to top up with `/credits`.
2. Send `/credits` and simulate the 100 Stars purchase. Check `/balance`, send another sentence and check again. You should see 20 credits, then 19.
3. In **Monetize**, change **Credits per pack** to 15. In **Visual editor → Welcome · /start**, remove the sentence “Add 20 more for 100 Stars.” The bot already adds the current offer below your greeting.
4. Choose **Export code** and find `"credits": 15` in `bot.json`. [Run the project yourself](export/README.md) or transfer it to [Cloud](https://coderocket.app/#pricing) for managed hosting and built-in AI.

The browser demo works without a login, token or API key. It simulates AI replies and payments. [The live Telegram recording](https://youtu.be/UpxLO-lCsmY?t=34) shows real replies and stops before payment. [How credits work](docs/monetization.md)

<a id="run-two-exported-bots"></a>

## Run three exported bots

Try a pickup order, a quote request and two customers booking the same van. Run all three from a fresh checkout with Node.js 22.16+ and npm.

```sh
git clone --depth 1 https://github.com/elreco/coderocket-core.git
cd coderocket-core
npm ci --ignore-scripts --no-fund --no-audit
node --import tsx examples/try.mjs
```

The [script](examples/try.mjs) exports [Luna Pizza](examples/luna-pizza/), [BriefBot](examples/briefbot/) and [One Van Detailing](examples/one-van/), then runs the exported TypeScript with the dependencies you just installed. It uses sample messages and temporary SQLite databases. After installation, the test works offline without Docker, tokens, a live shop or a calendar.

```text
PASS · exactly one pickup order after a restart · €12.50
PASS · booking confirmed after 8 messages
PASS · one van · separate histories · next opening 11:30 · moved · cancelled · 10:00 available again
```

Change the price of the 26 cm pizza in [the menu](examples/luna-pizza/luna-pizza.json) and rerun the last command. Prices are in cents. To find the examples again, click **Star** at the top of the repository.

**Public preview · v0.3.0-beta.1** · The [engine](engine/LICENSE) is MIT licensed. The Studio and exported runner have no project-wide license yet. [Review the scope before client delivery](docs/licensing.md).

[![Core verification](https://github.com/elreco/coderocket-core/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/elreco/coderocket-core/actions/workflows/verify.yml)

[Self-hosting guide](https://coderocket.app/core?utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github) · [Connect Telegram](#connect-telegram) · [Export](#run-an-exported-bot) · [Connectors](docs/connectors.md) · [Verification](docs/verification.md)

Core needs no cloud endpoint. You control the host, tokens and data. Local rules, version history and the simulator work without API keys. Your hosting and any external API usage are your responsibility.

## Quick start

Install Docker with Compose v2.24 or newer. Clone the repository and start the studio.

```sh
git clone https://github.com/elreco/coderocket-core.git
cd coderocket-core
docker compose up --build -d
docker compose ps
```

Open **[the local studio](http://127.0.0.1:3218)** or [the French interface](http://127.0.0.1:3218/fr). The first build downloads a Node image and locked public npm packages. No environment file is required. The studio is a single-operator application bound to loopback. Keep it private.

Open [the local playground](http://127.0.0.1:3218/demo) to explore without writing to the database. To keep a browser project, unzip your download and import `bot.json` in the studio.

### Build a working alert in two minutes

[Try the price alert in your browser](https://coderocket.app/demo?template=crypto-price-alert) or follow the steps below in your local Studio.

[![Run an alert, skip a duplicate, edit the threshold and download a ZIP.](docs/demo.gif)](https://coderocket.app/demo?template=crypto-price-alert)

1. Choose **Crypto alerts**. Leave the direction at **Above** and the threshold at **70000**.
2. In the simulator, click **Start bot** and **Trigger BTC** twice. Only the first crossing should produce a notification.
3. In **Chat**, apply `above 85000`. Check the threshold in **Visual editor**, then **Save**.
4. In **History**, choose **Restore v1**. The restored draft becomes v3. Your running version only changes when you start the saved version.
5. Choose **Run bot → Run locally**. Send `/start`, switch to **Price** and submit BTC at 71000 then 72000. Inspect **Logs**. Send 69000 to reset, then 75000 to trigger another notification.

![English visual editor showing a BTC threshold beside a simulator with two identical inputs and one notification](docs/studio.png)

Local execution persists events and notifications in SQLite. The interactive simulator has its own disposable memory. Neither one sends a real message. Network effects are shown as previews in local mode.

### Track changes over time

For crypto, prices or inventory, switch **Monitor** to **Over time**. Pick a duration and reporting interval, or describe them to your AI provider. For example, try “Track ETH for 36 hours and update me every 3 hours.” Set the duration to zero for ongoing updates, or set the interval to zero for a final report only. Test with **Start bot**, **Sample** and the time controls. The simulator never contacts a price provider.

In production, each subscriber starts with the first fresh observation after `/start`. The engine reports the change and the observed range, using the next available sample when a report is due. It cannot reconstruct earlier prices or guarantee delivery at a precise second. Use `/stop` to unsubscribe. Send `/start` after completion to start again.

## Telegram bot templates

**[Take a pizza order](examples/luna-pizza/)** · [Open the menu](https://coderocket.app/demo?template=restaurant&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github), test pickup and check that your exported bot remembers the order after a restart.

**[Build BriefBot from a real Telegram walkthrough](examples/briefbot/)** · Collect a client brief, budget and deadline, book a call, then replay all eight messages against your exported code. No token required.

**Share an example.** In the [hosted demo](https://coderocket.app/demo), choose **Share a template**, select public options and preview your link. Anyone with the link gets a fresh editable copy. Private edits, connections and chat history are excluded. Export your ZIP privately to keep the full project.

The Studio and demo follow your device by default. Choose **Switch theme** to override it. The browser only saves a manual light or dark preference for that site. Select **System** to clear it. Changing themes never saves or transfers your draft.

[Build an interactive store, booking desk or Mini App](docs/interactive-bots.md). Try [restaurant ordering](https://coderocket.app/demo?template=restaurant), [retail](https://coderocket.app/demo?template=ecommerce-store), [salon](https://coderocket.app/demo?template=beauty-salon), [barbershop](https://coderocket.app/demo?template=barber-shop), [fitness coaching](https://coderocket.app/demo?template=fitness-coach), [tutoring](https://coderocket.app/demo?template=language-tutor), [a course](https://coderocket.app/demo?template=online-course) or a [personal AI assistant](https://coderocket.app/demo?template=personal-ai-assistant). Review all sample data before going live.

Keep a bot entirely free or use the [Monetization Center](docs/monetization.md) for memberships, one-time purchases and prepaid credits. Core takes no cut of your sales.

Choose **Use cases** in the local library. Each copy gets its own block IDs and access rules. The links below open bilingual guides with a browser demo.

| Template | What you can test |
| --- | --- |
| [Crypto Price Alert Bot](https://coderocket.app/templates/crypto-price-alert) | One alert per crossing |
| [AI Customer Support Bot](https://coderocket.app/templates/ai-customer-support) | AI replies and human tickets |
| [Lead Generation Bot](https://coderocket.app/templates/lead-generation) | Guided brief and timeline |
| [Paid Telegram Community Bot](https://coderocket.app/templates/paid-telegram-community) | Recurring Stars pass and gated commands |
| [Appointment Booking Bot](https://coderocket.app/templates/appointment-booking) | Choose a service, staff member and open time, then reschedule or cancel |
| [E-commerce Stock Alert Bot](https://coderocket.app/templates/ecommerce-stock-alert) | Restock event from a JSON feed |
| [RSS / News Bot](https://coderocket.app/templates/rss-news) | Latest RSS or Atom entry |
| [Product Price Tracker](https://coderocket.app/templates/product-price-tracker) | Notify below a target |
| [Affiliate Marketing Bot](https://coderocket.app/templates/affiliate-marketing) | Disclosed offer and referral link |
| [AI FAQ Bot](https://coderocket.app/templates/ai-faq) | Fixed commands and an AI fallback |
| [Premium Alerts Bot](https://coderocket.app/templates/premium-alerts) | Three-day trial and gated BTC alerts |
| [AI SaaS Bot](https://coderocket.app/templates/ai-saas) | Two free replies a day, then a credit pack. [Watch the Telegram demo (1:14)](https://youtu.be/UpxLO-lCsmY) |
| [Digital Products Store](https://coderocket.app/templates/digital-products) | Free sample and one-time unlock |
| [Subscription Content Bot](https://coderocket.app/templates/subscription-content) | Scheduled posts, recurring pass and referral attribution |

### Build a conversation

In a lead, support or forwarding block, choose **Add a question**. Write `Project type? | Website | Automation` to validate a choice. Add a second question such as `What is your deadline?`. Send the command to start, answer in sequence, or use `/cancel`. The runner creates one record or forwards the completed answers to the configured connection. A booking uses one slot question. It checks allowed values and duplicate reservations without synchronizing an external calendar.

Local rules cover a subset of prompts. With an AI key, a model assembles validated blocks. A scenario accepts up to 24 blocks and each guided conversation up to eight questions. Custom behavior can require a [connector](docs/connectors.md), a [plugin](plugins/uppercase.json) or changes to the exported source. Never paste secrets into a prompt.

## Connect Telegram

Create a dedicated bot with [Telegram’s BotFather](https://t.me/BotFather). Never paste its token into the editor or a GitHub issue. Copy [.env.example](.env.example) to `.env` and set `TELEGRAM_TOKEN` locally. Recreate the service to pick up environment changes.

```sh
docker compose up -d --force-recreate
```

Open the saved bot and choose **Run → Run on Telegram**. Confirm the transition and send `/start` to your bot in Telegram. Core validates the identity and checks for an existing webhook. It uses [long polling](https://core.telegram.org/bots/api#getupdates), so a public URL is unnecessary. Stop other pollers first. Core never silently deletes a webhook.

Use a separate token per bot. For multiple bots, set `TELEGRAM_TOKENS_JSON` to a JSON object mapping the IDs shown in **Settings** to tokens. When using Docker Compose, surround the JSON with single quotes. Do not mix real and test credentials.

## Bring your own AI

| Mode | Configuration | Data path |
| --- | --- | --- |
| Local | No key | Deterministic rules for common requests and edits on this host |
| OpenAI | `OPENAI_API_KEY`, optional `OPENAI_MODEL` | Server to the Responses API |
| Claude | `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL` | Server to the Messages API |

Select a configured provider in the prompt or chat. External generation sends your instructions and any draft to that provider. A strict schema validates the result. Models cannot add custom code. Live assistant and summary blocks use the first configured model provider, OpenAI then Claude. Set limits with your provider. Core has no commercial quota.

## Run an exported bot

Click **Export code** on a saved draft. Unzip the archive into an empty directory. It contains `bot.json`, runner source, the engine, referenced plugins, configuration example, a dependency lock and its own Dockerfile. It contains no database, account, chat logs or environment secrets. Treat your draft text as private.

```sh
docker build -t my-alert .
docker run --rm -i --network none my-alert npm run --silent local
```

Paste a JSON line at a time and end input to exit.

```jsonl
{"type":"message","text":"/start"}
{"type":"price","key":"BTC","value":71000}
{"type":"price","key":"BTC","value":72000}
```

For the example above the notification counts are `1, 1, 0` including the welcome message. To use Telegram, pause the original bot, set the token in the export's own `.env` and follow [the standalone guide](export/README.md). Never run both instances with the same token.

## What's in the box?

| Capability | Where to start |
| --- | --- |
| 22 composable blocks | [Catalog](engine/catalog.ts) · alerts, moderation, subscriptions, quizzes, commerce, bookings, lead collection and more |
| Community templates | [Market Watch](templates/market-watch.json) · [Club Réservation](templates/club.json) · import validated JSON |
| Integrations | [Connectors and event formats](docs/connectors.md) · Telegram Stars, RSS, CoinGecko, Google Sheets, Discord, webhooks, REST, PostgREST, Make and n8n |
| Plugins | [Uppercase example](plugins/uppercase.json) · isolated QuickJS expressions |
| Local runtime | [State and jobs](lib/store.ts) · [event handling and delivery](lib/runtime.ts) · [pure engine](engine/README.md) |

Hosted billing, managed infrastructure, agency tools, premium marketplace, hosted AI credits and advanced cloud reporting are separate services. They are unnecessary for Core.

## Operations and verification

- `docker compose logs --tail=80 core` shows process diagnostics. **Logs** lists recent local deliveries and collected records.
- `docker compose stop` preserves data. `docker compose start` resumes it. To change port, set `CORE_PORT` in `.env` and recreate the container.
- The volume at `/core/data` stores SQLite, including personal data. Stop Core before copying this directory. See [backup, recovery and security](SECURITY.md).
- With Docker and Node.js 22.16+ installed, run `node tests/isolated.mjs` to build and verify both Core and a separate export. No keys required. [Results and remaining live checks](docs/verification.md).

## Project status

[Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/elreco/coderocket-core/releases) · [Security](SECURITY.md)

Self-hosted Core includes local logs, edits, versions, simulations, connectors and exports. [CodeRocket Cloud](https://coderocket.app) is optional for managed hosting and integrated AI. There are no hosted billing modules or commercial bot quotas in Core.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to submit a template, plugin, fix or translation. Follow the [security policy](SECURITY.md) for private reports. Technical questions are easier to reproduce with a minimal flow and synthetic events.

## License and attribution

The engine in [engine/](engine/) retains its [MIT license](engine/LICENSE). No project-wide license has been selected. The engine's permission does not automatically extend to the rest of Core. Third-party components retain their own licenses. The [Telegram logo](https://telegram.org/press#telegram-logos) identifies the integration. CodeRocket is independent of Telegram.

The editor uses marks from [OpenAI](https://openai.com/brand/), [Anthropic](https://www.anthropic.com/press-kit), [Discord](https://discord.com/branding), [Google Sheets](https://workspace.google.com/products/sheets/), [Make](https://developers.make.com/api-documentation) and [n8n](https://docs.n8n.io/). Each trademark belongs to its owner. The editor serves the files locally and makes no requests to a logo service.
