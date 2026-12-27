# Reproduce the offline acceptance test

Use Docker, Compose and Node.js 22.16+ from a clean checkout. No credentials, account, global npm modules or database are needed for the isolation test.

```sh
node tests/isolated.mjs
```

The script builds from this directory. The base image and public npm dependencies may require internet during installation. Type checking, bundling and the unit and integration tests run with the build network disabled. The script starts a fresh container with `--network none`, verifies that all its interfaces are loopback and checks the real local HTTP endpoints. No source or storage from a running studio is mounted. It exports a ZIP, extracts it into an empty directory and removes the studio container before building the runner. Both processes run with real SQLite. The isolation test uses generated container names and cleans up its own resources.

| Case | Expected and observed |
| --- | --- |
| Empty database and no keys | No bots. Only Local is available. The EN and FR pages respond. |
| BTC above 70000 | After `/start`, 71000 produces one alert and 72000 produces none. |
| Edit and restore | 78000 is suppressed at 85000. Restoring v1 creates v3. Launching v3 triggers once at 78000. |
| Restart studio | 79000 produces no duplicate. |
| Separate project | Fresh exported runner receives one welcome, one alert and no repeat. |
| Restart exported runner | 73000 produces no repeat. 68000 resets the rule. 75000 produces one new alert. |
| Isolation | Cross-origin writes, stale saves, stale exports and unauthenticated hooks fail. |

## Browser and API checks

```sh
npm ci
npm run check
npm test
npm run build
```

For Chrome, use a disposable Compose project with an empty environment. The browser test requires Chrome, fails if a model key is configured and creates test drafts. The example uses a POSIX shell. On PowerShell set `$env:CORE_PORT='33218'` before starting Compose.

```sh
CORE_PORT=33218 docker compose -p core-review up --build -d --wait
npm run browser
DEMO_DOCKER=1 npm run demo
docker compose -p core-review down
```

The test visits the English and French studio at 1440 and 390 CSS pixels. It selects a template, changes the alert direction by keyboard, checks focus restoration, switches back by pointer, triggers two simulator events, checks a single notification, edits the threshold in chat, saves, restores, exports, runs locally and pauses. The browser blocks and records requests to any other origin. No external traffic is expected. Screenshots go to the system temporary directory or `CORE_SCREENSHOTS`.

## Browser export isolation

The demo test covers both languages at 390 and 1440 pixels. It rejects application API requests, checks a second tab, a simulated payment and expiry, verifies undo and redo, blocks a synthetic credential and inspects the ZIP. With `DEMO_DOCKER=1` it builds the actual downloaded English archive from an empty temporary directory and runs it without network access. The observed message counts for `/start`, 71000, 72000, 69000 and 74000 are **1, 1, 0, 0, 1**. The first message is the welcome. Only fresh crossings alert.

## Test boundaries

The Docker containers, SQLite writes, simulator, runtime, ZIP and browser are real. Market prices are synthetic. Automated tests use mocked HTTP for model responses and Telegram methods, including Stars, refunds and expiration. No charges are made.

Before using real credentials, verify a dedicated bot with `/start` and `/stop`, the intended market or RSS feed, provider output for a representative prompt, and the receiving connector's idempotency. Validate Stars in Telegram's test environment, including checkout, renewal, cancellation, refund, expiration and `/paysupport`. Do not exercise these paths with production customers.
