# Changelog

## Unreleased

- Use the operating system theme by default. Choose light or dark across the Studio and playground on the same origin. Returning to System removes the saved preference. Changing the appearance never saves the demo project.

- Hosts can provide an optional gallery of local avatar images. The standard self-hosted Studio keeps the file picker. An avatar only changes the public profile after review and confirmation.

- Fix Telegram profile photo uploads from browsers that add a color profile to a cropped JPEG. The Studio removes the extra metadata locally and keeps server checks intact.

## 0.3.0-beta.1 · 2026-12-27

- In hosted mode, share a fresh demo based on a public template. A short link encodes only preset options. It never contains draft text, tokens or messages. Standalone installations do not show Cloud promotion.
- The hosted demo can hand off the current configuration to Cloud after confirmation. The self-hosted Studio works offline and does not send analytics to CodeRocket.
- Configurable tracking periods for price, crypto and inventory bots. Test with sample time, then check the provider polling cadence.
- Shared controls and persistent Studio tabs. A failed initial load can be retried without losing the selected project.
- Standalone exports now carry third-party notices for locked runtime dependencies. [License status](docs/licensing.md).

### Build & Monetize

- Optional Monetization Center with trials, digital unlocks, renewable Stars passes, metered features, promotions and referrals. [Read the seller guide](docs/monetization.md).
- Added four workflows and a business collection of eight. Free projects keep the same engine, export and hosting options.
- Added aggregate AI suggestions and conversation edits. Test purchases stay in the simulator.
- SQLite upgrades existing Stars orders in place. Back up the data volume before updating and keep bot identities and feature IDs stable. No license change.

## 0.2.0-beta.1 · 2026-12-27

Public preview for evaluation. [Read the license coverage](docs/licensing.md) before distributing Core or an exported project. No license change accompanies this release.

### Added

- A browser-only playground in English and French with new drafts, editable templates, undo, redo, simulation and downloadable TypeScript projects.
- Ten templates for alerts, customer support, lead capture, paid communities, appointments, news, affiliate campaigns and FAQs.
- Guided conversations with open questions, allowed choices, cancellation, per-chat state, timeouts and membership checks.
- Automated checks for exported code running offline, separate tabs, common secret formats, localized flows and preview expiry.

### Changed

- The simulator acknowledges recorded data, rejects repeat bookings, previews external effects and can replay a feed item.
- Unrecognized initial local prompts no longer become a reply that repeats the prompt. Providers can explicitly report unsupported requests.
- ZIPs carry sanitized environment keys. Keep real credentials in your deployment environment.
- Subscription messages identify the recurring period. Live financial operations are outside the automated suite.

### Upgrading

Back up the stopped SQLite volume and environment before updating. Rebuild with `docker compose up --build -d`. Existing scenarios can omit guided questions. Earlier runners cannot parse new question fields. Export a fresh runner when you add a guided conversation. Pause the previous instance before starting another poller.

## 0.1.0 · Initial development series

Visual editor, local SQLite operation, version history, Telegram simulator, Telegram polling, user-supplied AI credentials, connectors, scripts and isolated export verification.
