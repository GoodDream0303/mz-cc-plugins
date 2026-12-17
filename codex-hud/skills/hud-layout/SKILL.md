---
name: hud-layout
description: Open the Codex HUD keyboard layout editor in a terminal to reorder or hide native status line fields and change their styles.
---

Resolve the installed plugin root two directories above this skill. For requests
to open the keyboard layout editor, launch a dedicated interactive terminal.
Keep the current Codex chat running. The Codex tool stream does not relay the
user's keyboard. Do not send keys to a running pane or start another Codex.

Use PowerShell with the resolved absolute plugin root in `$pluginRoot`:

```powershell
$entry = Join-Path $pluginRoot 'bin/hud.mjs'
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
$arguments = @(('"'+ $entry + '"'), 'layout', '--terminal')
if ($env:MZ_HUD_CONFIG_FILE) {
    $arguments += @('--config', ('"' + $env:MZ_HUD_CONFIG_FILE + '"'))
}
Start-Process -FilePath $node -ArgumentList $arguments -WindowStyle Normal
```

The new terminal is for the user's interactive input. Report the launch and
keys. Do not wait for the user to save or claim a change was saved. Arrow
keys select fields and formats, Space toggles visibility, minus and plus
reorder, Tab changes rows, S saves and Q cancels.

For a browser editor or a specific natural-language edit, use
[hud-configure](../hud-configure/SKILL.md). Both editors use the same
`nativeLayout` setting. No mode switch or change to Codex settings is needed.
