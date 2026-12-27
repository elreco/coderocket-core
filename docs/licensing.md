# License coverage of CodeRocket Core

This is a status report for the preview. It does not grant permissions or change a license.

| Material | Current scope |
| --- | --- |
| Engine sources and catalog under `engine/` | [MIT](../engine/LICENSE). Keep that notice with copies. |
| Studio, browser demo, runtime, runner, connectors, example plugins, templates outside the engine, Docker and build scripts | No project-wide license has been selected. Do not assume that the engine's MIT terms cover them. |
| Exported ZIP | Includes the engine and its notice, runner source and configuration, an npm lock, your scenario and any referenced plugin. The ZIP as a whole has no assigned license. |
| Your text, client content and generated material | Review the rights to your own inputs, provider output, media and any third-party plugins before distribution. |
| npm packages, fonts, vendor marks and third-party material | Their respective terms apply. The lockfile lists package metadata. Brand marks identify their respective services. |
| Hosted Cloud | Private and separate. No hosted source is part of this repository or an exported bot. |

**For client work**, review the runner and plugin rights before delivery. A public repository and a working download do not establish redistribution permission. See [GitHub's licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).

The proposal under review is to use consistent permissive terms for CodeRocket-owned Core source, including the Studio and the runner delivered in exports, with an explicit inventory of third-party exceptions. No approval or effective date is implied. See [the roadmap](../ROADMAP.md).

## Client delivery checklist

A customer may buy your services independently of a software license. Before distributing software, separate your own content, engine, runner, plugins and data. For the current preview only the engine has an express project license. Do not promise unrestricted commercial rights to the full ZIP or Studio. Keep the engine notice, [dependency notices](../THIRD_PARTY_NOTICES.md) and [runner notices](../export/THIRD_PARTY_NOTICES.md). Review third-party terms before redistributing marks, images, fonts or plugins. The hosted service remains separate.
