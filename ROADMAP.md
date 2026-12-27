# Public roadmap

[Try the demo](https://coderocket.app/demo) · [Request a capability](https://github.com/elreco/coderocket-core/issues/new/choose) · [Changelog](CHANGELOG.md)

These are priorities for evaluation. There are no promised release dates.

## Available in the preview

- Visual editing, local generation and optional AI providers with your own keys.
- Self-hosted Docker Studio, private local logs, draft history and restoration.
- A browser playground, ten bilingual use cases, guided conversations and a simulated Telegram chat.
- Standalone source export with a fresh-container acceptance test.

## Before a stable release

1. Resolve the [license scope](docs/licensing.md) for the Studio, runner, templates and client deliverables. Review attribution for bundled dependencies.
2. Verify each supported provider and Telegram payments in dedicated test environments, including cancellation, refund, retry and expiry.
3. Exercise upgrades and backup restoration from earlier SQLite volumes. Document incompatible schema changes.
4. Test keyboard operation, small screens and screen reader feedback across the full editor and simulator.

## Next areas to explore

- Conditional paths based on a validated answer and named variables with explicit scope.
- Calendar availability and cancellation for bookings, connector response mapping and test fixtures.
- A permission model and reproducible tests for reusable extensions.
- Compatibility checks on large scenarios and support for additional delivery adapters.

Describe a concrete input, expected reply and external effect in an issue. Use synthetic data. Report security issues [privately](SECURITY.md).
