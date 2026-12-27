# Contributing to CodeRocket Core

Start with a small reproducible problem or a useful bot flow. Write in English or French. Please keep contributions focused on the local studio, runtime, templates, plugins and connectors. Include no personal data, tokens, private URLs or proprietary services.

## Develop locally

Use Node.js 22.16 or newer, npm and Docker. Run the following in the Core directory.

```sh
npm ci
npm run check
npm test
npm run build
npm start
```

Open http://127.0.0.1:3218. Rebuild the web bundle after editing the UI. Work on a branch and include a focused regression test. Use synthetic data, including for payments. Keep `package-lock.json` in sync with dependency changes.

- `engine/` defines the Zod flow schema, bilingual catalog and deterministic transitions. Preserve step IDs across edits. Never add network calls to the engine.
- `lib/` contains the durable runtime, provider adapters and the explicit export manifest. A new runtime file must be included in the exported project and tested there.
- `ui/` contains the visual builder and simulator. Use keyboard-accessible controls, visible focus and English and French labels. Check 390 px and 1440 px widths.
- `web/` provides the single-operator server and builds the local React application. It must start with an empty environment and no external network calls.

## Propose a template

1. Build and save a useful flow. Unzip the code export. Copy only `bot.json` to `templates/<short-name>.json`.
2. Remove real names, payment links, identifiers and secrets. Keep stable UUIDs and the flow locale. Community templates cannot include executable script blocks.
3. Document its trigger, sample input, expected output and required external providers. Try it from **Community** in a fresh studio.

For plugins, use a unique lowercase name and a short command. Provide tests for a normal input and an edge case. For connectors, document permissions and test failures without live requests. See [the adapter guide](docs/connectors.md).

## Add a use case

Use a stable, lowercase slug in `ui/recipes.ts`. Supply an English and French title, purpose, test input, setup instructions and editable blocks. Keep template construction deterministic except for fresh block IDs. Extend `tests/recipes.test.ts` with expected effects, a negative case and any access checks. Use placeholder URLs and synthetic records. Do not fetch live data to render the gallery.

## Before submitting

Run the [verification commands](docs/verification.md), describe what changed and attach anonymized screenshots for UI changes. Include any untested external steps. Never post a vulnerability in a public issue. See [security reporting](SECURITY.md).

The engine has its existing MIT license. No global license is implied by these instructions. Until licensing is settled, discuss proposed contributions to other areas with the maintainer before submitting code.
