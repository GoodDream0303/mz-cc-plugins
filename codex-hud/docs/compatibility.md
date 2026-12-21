# Configuration compatibility

The default Windows file is `%LOCALAPPDATA%\mz-codex-hud\config.json`.
`MZ_HUD_CONFIG_FILE` selects an absolute path for the provider and CLI.
Use `--config FILE` for an individual CLI command. Existing native layouts,
language, quota windows, colors and display preferences are read directly.
The first save over an existing file creates `config.json.bak` if absent.

## Legacy settings

The 1.x configuration loader ignores these old controls and omits them on
the next explicit save. They cannot launch another program.

- `host`, `startup` and `terminal` sections
- `showSeparators`, `forceMaxWidth`, `elementOrder` and `gitStatus.branchOverflow`
- `display.mergeGroups`, `display.rightAlign`, `display.toolNameMaxLength`,
  `display.toolsMaxVisible`, `display.agentsMaxVisible` and `display.showAuth`

Other unknown preferences are retained. For ordering, visibility and field
formats, use `nativeLayout` in either [layout editor](statusline-preview.md).
Saved layouts without `last` or `session` formats use icons. Resetting the
appearance preserves the language. Selecting a provider remains a Codex
preference. See the [upgrade instructions](../README.md#upgrading-from-0x)
if a legacy PowerShell wrapper is present.

## Commands in 1.0.1

Use `configure` for the configuration center. The old `configure --plain`
and `list` commands have been removed. Invalid flags or missing option values
stop the command before it writes settings. `config set` rejects unknown and
inactive keys. Existing unknown keys survive normal edits.

## Importing claude-hud preferences

Run `node bin/hud.mjs import-claude --path FILE` from the plugin directory
with a claude-hud `config.json`. Review mapped, unavailable and unknown
options. Confirm at the interactive prompt or use `--yes` to save. This
replaces the HUD configuration. Do not supply Claude settings or credentials.

The importer maps `display.showClaudeCodeVersion` to `display.showCodexVersion`.
Billing, memory, cache expiration, active skills and other unsupported fields
cannot supply native status data. External usage paths are never executed or read.
