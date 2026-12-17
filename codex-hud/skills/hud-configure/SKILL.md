---
name: hud-configure
description: Open the Codex HUD configuration center or its keyboard or browser layout editor. Adjust fields, layout, colors, presets, limits, language and startup preferences.
---

# Configure Codex HUD

Resolve the installed plugin root two directories above this skill. With no
arguments or a request for the configuration menu, **open the configuration
center** in an interactive terminal. For `$codex-hud:hud-configure layout`
or an explicit keyboard layout request, open the layout editor directly.
Keep the current Codex chat running. Use the following PowerShell with the
absolute root in `$pluginRoot`. Set `$layoutOnly` to `$true` for the direct
keyboard editor and `$false` for the configuration center.

```powershell
$entry = Join-Path $pluginRoot 'bin/hud.mjs'
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
$arguments = @(('"' + $entry + '"'))
if ($layoutOnly) { $arguments += @('layout', '--terminal') }
else { $arguments += 'configure' }
if ($env:MZ_HUD_CONFIG_FILE) {
    $arguments += @('--config', ('"' + $env:MZ_HUD_CONFIG_FILE + '"'))
}
Start-Process -FilePath $node -ArgumentList $arguments -WindowStyle Normal
```

Report the launch and navigation keys. Do not send keystrokes to another
terminal or wait for the user to finish. Up/Down and Enter select a category.
1 opens the keyboard layout, 8 opens the browser. Esc goes back with the draft,
S saves and Q cancels. Changing startup affects future chats only. The user
chooses Codex HUD or Default status line separately in `/statusline`.

In the keyboard editor, Up/Down select a field, Left/Right change its format,
Space toggles visibility, minus/plus reorder and Tab changes rows. S saves.
Esc cancels a direct layout session or returns to the center with its draft.
For `$codex-hud:hud-configure browser` or a browser request use
`node "<plugin-root>/bin/hud.mjs" layout` and leave
the local service running until the browser closes. Both editors use the
same settings and synthetic preview. See the [native display guide](../../docs/statusline-preview.md).

For specific changes inspect `config show`, apply `config set <dotted-key>
<JSON-value>` through the installed Node CLI, and verify the result. Keep
unrelated values intact. Use `nativeLayout.context` or `nativeLayout.limits`
for context and quota formats. Set `nativeLayout.last` and
`nativeLayout.session` independently to `full`, `short`, `icon`, `minimal`
or `total`. Both default to `icon`. Last is hidden by default. Use
`nativeLayout.visibility.<field>` for individual switches. The HUD
reloads valid changes automatically.

The configuration center follows `language` (en, zh-Hans or zh-Hant).
Use section 6 to switch languages. Use `configure --plain` only for the
older line menu, including advanced pane settings.

Quota has a master switch plus independent five-hour/seven-day switches.
Only the weekly window is enabled by default. Show only reported windows and skip a five-hour placeholder
for a weekly-only account. Initial height defaults to `terminal.initialRows=6`;
explicit `terminal.autoHeight=true` opts into content fitting, while initialRows=0
with auto-height off selects percentage sizing. Those initial-sizing edits apply
at creation. The separate `terminal.dynamicHeight` switch defaults to true for continuous
content fitting in an already running verified host: three visible content rows
use three HUD rows and six use six, within the ratio cap and ten source rows.
Growth waits one stable refresh; shrinking waits at least two seconds. While on,
manual dragging is fitted again after the debounce. Turn it off to preserve
fixed/manual height. Keep existing sizing preferences unless a change is requested.

For import, run `import-claude --path "<claude-hud-config.json>"` to show the mapping report; use `--yes` only when importing has been requested. Never import Claude settings.json, its env, statusLine shell commands, or credentials.

Default language is English. Keep task/session names exactly as written. Some Claude-only fields have no Codex data: explain their unavailable status instead of inventing metrics. See [compatibility](../../docs/compatibility.md) for supported options.
