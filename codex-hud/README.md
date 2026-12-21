# Codex HUD 1.0.1

Codex HUD displays up to three rows in the native Codex CLI footer.
See context usage, weekly quota and session totals at a glance. While you
work, the activity row shows public progress, tools, agents and tasks.
Empty rows collapse. The layout, colors and labels are configurable.

![Native layout editor with sample data](docs/native-layout.png)

## Install

Use Node.js 20+ on PATH and a local Codex CLI with status line provider
support. The reference CLI for this integration is 0.178.0 on Windows.
The package includes compiled JavaScript. No separate build, PowerShell
setup, hook approval or manual MCP registration is required.

```powershell
codex plugin marketplace add GoodDream0303/mz-cc-plugins
codex plugin add codex-hud@mz-cc-plugins
```

Skip the marketplace add step if the source is already registered. Start a
new local chat and use `/statusline` → **Choose a status line provider** →
**Codex HUD**. To switch back, select **Default status line** in the same menu.

## Upgrading from 0.x

Version 1.x supports only the native footer. It removes the separate
window, automatic launcher and SessionStart hook. Existing native preferences
continue to work. Reading settings does not write them back. The next explicit
save drops retired controls. See [configuration compatibility](docs/compatibility.md).

If you previously installed the PowerShell wrapper, remove its managed block
in each affected shell. Before upgrading, you can use the **0.13.0** plugin
directory and preview the change with
`node bin/hud.mjs setup --profile "$PROFILE" --remove`. Review the target and
add `--apply` to that command only if the proposed change is correct.

After upgrading, if an old wrapper still intercepts `codex`, back up the
affected profile and remove only the block from `# >>> mz-codex-hud >>>`
through `# <<< mz-codex-hud <<<`. Review any customized block first.
PowerShell 7 and Windows PowerShell have separate profiles. Open a fresh
shell to use the official CLI. The plugin never edits your shell or Codex
profile on upgrade. Existing sessions can continue with their loaded version.

## Configure and diagnose

| Skill | Action |
|---|---|
| `$codex-hud:hud-setup` | Check prerequisites and select the native footer |
| `$codex-hud:hud-configure` | Open the configuration center |
| `$codex-hud:hud-configure layout` | Open the keyboard editor |
| `$codex-hud:hud-configure browser` | Edit the layout in a local browser |
| `$codex-hud:hud-doctor` | Check configuration, provider registration and selection |

The [display guide](docs/statusline-preview.md) covers all controls, keyboard
shortcuts, data sources and privacy. English, Simplified Chinese and Traditional
Chinese are available. Editors use synthetic data and share one configuration.

Run these commands from the plugin directory.

```powershell
node bin/hud.mjs doctor
node bin/hud.mjs configure
node bin/hud.mjs layout --terminal
node bin/hud.mjs layout
node bin/hud.mjs config set nativeLayout.session total
```

`config show` prints normalized settings, including the saved layout overrides.
`config set` accepts one supported key and a JSON value or plain text.
Use `--config FILE` for an alternate HUD file. Unknown options, duplicate
options, missing paths and invalid edits fail before saving. Old files
retain unrecognized preferences. Use `configure` for the interactive menu.
The native provider receives the thread ID from Codex automatically.

## Reading doctor results

| Output | Source |
|---|---|
| `version`, `entry`, `config` | Package and settings checked by this command |
| `installed`, `enabled`, `installedVersion` | Codex plugin list for `mz-cc-plugins` |
| `selected` | Saved HUD provider in the user's Codex configuration |
| `runningVersions` | Version directories of verified providers under the calling Codex process |

`null` means a check was unavailable. An empty version list means no matching
child process was found. A running server alone does not confirm the rendered
footer. Check `/statusline` for the live selection. A chat started before an
upgrade can still use an older version.

Only `doctor` uses the optional Python helper. Reading the saved selection
uses Python 3.11+ with `tomllib`. Process inspection uses `psutil` in that
interpreter. Without them, the HUD, editors and local checks still work.
No dependencies are installed by this command.

## Development

From this directory run `npm ci` and `npm test`. The test script rebuilds
`dist` and runs the synthetic suites serially, including an offline package
test. Commit the compiled output with its sources.
