---
name: hud-setup
description: Set up or restore the native Codex HUD status line in a local Codex chat.
---

# Set up Codex HUD

Resolve the plugin root two directories above this skill. Verify Node.js
20+ on PATH and run `node "<plugin-root>/bin/hud.mjs" doctor`.
Check `installed`, `enabled` and `selected` separately. Treat `null`
as unknown. A running provider alone does not establish selection.
Use the compiled installation without running a build or altering profiles.

For onboarding or restoring the footer, guide the user to `/statusline` →
**Choose a status line provider** → **Codex HUD**. The selection belongs to
Codex. To restore the built-in footer choose **Default status line**.
Do not edit `config.toml` or register a second MCP server.

If the provider is missing, use [hud-doctor](../hud-doctor/SKILL.md).
For an older PowerShell wrapper, see the [upgrade guide](../../README.md#upgrading-from-0x).
Use [hud-configure](../hud-configure/SKILL.md) for layout and display options.
