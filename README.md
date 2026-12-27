![CodeRocket Core. Build your own Telegram bots. Run them locally.](docs/cover.png)

# CodeRocket Core · Self-hosted Telegram bot builder

**Create a Telegram bot visually, test it offline and export a standalone TypeScript project.** Start with a template or describe an idea. Drag blocks into place, preview messages in a Telegram simulator and restore previous versions. Run the bot on your own machine with Docker.

[![Core verification](https://github.com/elreco/coderocket-core/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/elreco/coderocket-core/actions/workflows/verify.yml)

[Website](https://coderocket.app/core) · [Quick start](#quick-start) · [Connect Telegram](#connect-telegram) · [Export](#run-an-exported-bot) · [Connectors](docs/connectors.md) · [Verification](docs/verification.md) · [Français](README.fr.md)

Core needs no CodeRocket account, subscription or cloud endpoint. You control the host, tokens and data. Local rules, version history and the simulator work without API keys. Your hosting and any external API usage are your responsibility.

## Quick start

Install Docker with Compose v2.24 or newer. Clone the repository and start the studio.

```sh
git clone https://github.com/elreco/coderocket-core.git
cd coderocket-core
docker compose up --build -d
docker compose ps
```

Open **[the local studio](http://127.0.0.1:3218)** or [the French interface](http://127.0.0.1:3218/fr). The first build downloads a Node image and locked public npm packages. No environment file is required. The studio is a single-operator application bound to loopback. Keep it private.

### Build a working alert in two minutes

1. Choose **Crypto alerts**. Leave the direction at **Above** and the threshold at **70000**.
2. In the simulator, click **Start bot** and **Trigger BTC** twice. Only the first crossing should produce a notification.
3. In **Chat**, apply `above 85000`. Check the threshold in **Visual editor**, then **Save**.
4. In **History**, choose **Restore v1**. The restored draft becomes v3. Your running version only changes when you start the saved version.
5. Choose **Run bot → Run locally**. Send `/start`, switch to **Price** and submit BTC at 71000 then 72000. Inspect **Logs**. Send 69000 to reset, then 75000 to trigger another notification.

![English visual editor showing a BTC threshold beside a simulator with two identical inputs and one notification](docs/studio.png)

Local execution persists events and notifications in SQLite. The interactive simulator has its own disposable memory. Neither one sends a real message. Network effects are shown as previews in local mode.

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

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to submit a template, plugin, fix or translation. Follow the [security policy](SECURITY.md) for private reports. Technical questions are easier to reproduce with a minimal flow and synthetic events.

## License and attribution

The engine in [engine/](engine/) retains its [MIT license](engine/LICENSE). No project-wide license has been selected. The engine's permission does not automatically extend to the rest of Core. Third-party components retain their own licenses. The [Telegram logo](https://telegram.org/press#telegram-logos) identifies the integration. CodeRocket is independent of Telegram.

The editor uses marks from [OpenAI](https://openai.com/brand/), [Anthropic](https://www.anthropic.com/press-kit), [Discord](https://discord.com/branding), [Google Sheets](https://workspace.google.com/products/sheets/), [Make](https://developers.make.com/api-documentation) and [n8n](https://docs.n8n.io/). Each trademark belongs to its owner. The editor serves the files locally and makes no requests to a logo service.
