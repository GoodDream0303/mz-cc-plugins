---
name: hud-doctor
description: Diagnose the native Codex HUD status line, MCP provider, thread data or configuration.
---

# Diagnose Codex HUD

Resolve the installed root two directories above this skill and check Node.js
20+ on PATH. Run `node "<plugin-root>/bin/hud.mjs" doctor`. It validates
the HUD configuration and checks the local provider entry. A missing settings
file uses defaults. Repair incomplete installed files via the marketplace.

Read `version` as the inspected package. Compare it with `installedVersion`,
`installed` and `enabled` from the marketplace, `selected` from the saved
user profile and `runningVersions` from direct children of this Codex host.
More than one child can serve the same host. Do not infer the number of
visible footers. An empty array means no matching provider was detected.
A null result means unknown. Report the reason if relevant. Python 3.11+
and psutil are optional for the two host checks. Do not install them or
modify preferences during diagnosis.

For a missing footer, check the enabled plugin and `mz-codex-hud` in
`codex mcp list --json`. Report only the target name and status. Check
the user's selection in `/statusline`. Local files alone cannot confirm
live provider selection. After an upgrade a new chat can load the new version.
Never edit Codex settings or restart active chats as a diagnostic step.

For missing activity check the selected layout, visible rows, available
terminal space and the full thread ID match described in the
[display guide](../../docs/statusline-preview.md#data-and-verification).
Use synthetic inputs for tests. Do not print or save session content,
tool payloads or unrelated settings. For an old PowerShell wrapper see
[upgrading from 0.x](../../README.md#upgrading-from-0x).
