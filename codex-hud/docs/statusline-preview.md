# Native status line in Codex HUD 1.0.1

Local Codex CLI 0.178.0 can display the HUD in its own footer. Node 20+
must be on PATH. The plugin registers the stdio MCP server `mz-codex-hud`
through `.mcp.json`. No separate `codex mcp add` is needed. If you previously
registered the standalone development provider, select the installed entry.

## Select the provider

Open `/statusline` in a local chat, choose **Choose a status line provider**
and select **Codex HUD**. Select **Default status line** to return to the
built-in footer. Codex may start the MCP process even when another provider
is selected. See the [installation guide](../README.md) for upgrade steps.

## Configuration center

Invoke `$codex-hud:hud-configure` from a Codex chat to open a separate
terminal, or run `node bin/hud.mjs configure` in an interactive shell.
Choose a section with Up/Down and Enter, or press its number.

| Section | Controls |
|---|---|
| 1 Layout editor | Native field order, visibility, formats, field colors, bars and separators |
| 2 Display & presets | Width, directory depth, model, effort, time, custom text and presets |
| 3 Colors & theme | Theme colors and bar glyphs |
| 4 Git settings | Branch indicators, file statistics and thresholds |
| 5 Limits & alerts | Quota windows, visibility thresholds and context warnings |
| 6 Language | English, Simplified Chinese or Traditional Chinese |
| 7 Browser editor | Open the same layout in a browser |
| 8 Reset appearance | Y resets the appearance draft, keeping the language |

Use Left/Right to change choices and Space to toggle switches. Enter edits
text, numbers and colors. Enter again applies the value to the draft. Leave
an input empty to keep the old value or type `""` to clear text. Esc backs out
of the input or returns from a section with its draft. V switches between
working and idle examples. S saves the entire draft. Q or Ctrl+C cancels it
outside text input. At the top level Esc also cancels.

Opening the browser hands editing over to it. If the draft has changed, S
saves before opening and Esc returns without writing. Editors reject a save if
another process changed the file. The native field editor controls visibility
and formats. Explicit edits via `config set` to corresponding display switches
or formats update existing overrides. Editing the theme color for an individual
field such as context clears that field's custom color.

Setting `nativeLayout.context`, `nativeLayout.limits`, `nativeLayout.last`
or `nativeLayout.session` selects a format and shows that field, just as
in the editors. Use `nativeLayout.visibility.<field>` to hide it again.
An explicit `display.customLinePosition` edit moves the custom text to the
start of row one or the end of row three. `projectLineOrder` accepts unique
project fields and moves the named fields to the first row. Other manual
layout edits stay in place. Turning off `display.showEffortLevel` hides
reasoning effort even if Codex requested the model with reasoning.

## Edit the native layout

### Keyboard editor

In a Codex chat run `$codex-hud:hud-configure layout` to open a separate interactive
terminal for the keyboard editor. Codex keeps its own input and
`/statusline` picker. In an interactive PowerShell, use
`node bin/hud.mjs layout --terminal` from the plugin root to edit in place.
Piped input is rejected. The browser and keyboard editors share the same
draft format, preview and save checks. Only S writes the keyboard draft.

| Keys | Action |
|---|---|
| Up / Down | Select a field, scrolling as needed |
| Left / Right | Cycle formats for Context, limits, Last or Session and show the field |
| Space | Toggle visibility |
| Minus / Plus | Move earlier or later in the row |
| Tab / Shift+Tab | Move to the end of the next or previous row |
| C | Cycle the field color through a palette and back to the default |
| [ / ] | Shorten or lengthen bars |
| Comma | Cycle separators |
| V | Toggle idle and working previews |
| U / R | Undo or reset the draft |
| S | Save and exit |
| Q / Ctrl+C | Discard and exit |
| Escape | Return with draft in the center, cancel in the standalone editor |

### Browser editor

![Layout editor with a synthetic weekly quota and one context field](native-layout.png)

Run `node bin/hud.mjs layout` from the plugin root. The editor opens in
the default Windows browser. Use `--no-open` to print the local URL or
`--config FILE` to work with an isolated HUD configuration. The service
listens only on loopback. Closing the tab ends it after a short delay.

Drag fields across three rows or select a field and use the row selector
and move buttons. Select **Show** to override its automatic visibility.
Adjust the color, separator and bar length, then **Save layout**. Undo and
Reset affect the draft. Settings are stored under `nativeLayout` in the HUD
configuration. Unsaved edits do not change the live HUD. If another program
has saved changes, reload the page before editing again.

Context appears once even when Codex selects several context items. Choose
used percentage, remaining percentage, token counts, a bar, a bar with the
percentage, or percentage with counts. The separate Last and Session fields
measure request and cumulative usage. Rate limits have their own display
formats. With only a weekly window the HUD shows its period once.

The preview uses the native renderer, a synthetic thread, example Codex
identity settings, sample Git state and synthetic five-hour and weekly limits. It never reads
conversation logs. The language selector changes the editor interface.
The HUD language and terminal palette still control the actual footer.
Explicit field colors override threshold colors. `NO_COLOR` disables styling.
Fields with no data can disappear. Empty rows collapse.

## Token formats

Last is the latest logged request and is hidden by default. Session uses
the official cumulative counts. Choose a field in either layout editor
to set its format. Space toggles visibility in the terminal. Selecting a
format also shows that field. Existing layouts without format keys use icons.

| Format | Example |
|---|---|
| `full` | Session in 3.0k cache 512 out 40 |
| `short` | Session I:3k C:512 O:40 |
| `icon` | Session ↓3k ↺512 ↑40 |
| `minimal` | Session 3k/512/40 |
| `total` | Session 3.04k |

The values are input, cache hits and output, in order. Total adds input and
output before rounding. Cache hits are already included in input. A missing
count is shown as a dash. Compact formats use three significant digits.

## Display settings

Use `configure` or `config set` from the plugin directory.
Changes appear on subsequent reads. Invalid edits retain the last valid
settings. Use `MZ_HUD_CONFIG_FILE` for a custom absolute path. Ensure the
CLI and server share `CODEX_HOME`.

- `language` supports English, Simplified Chinese and Traditional Chinese.
  Task names, commentary, model names and host permission labels are preserved.
- By default row one starts with model, run state, Context and the last eight
  characters of the thread ID. Context combines an eight-cell bar and used
  percentage. Model, directory, thread name and permissions can follow the
  corresponding Codex status items. Enabling the HUD identity fields adds
  them even if omitted from the built-in selection. Hide a shared field in
  the editor to suppress both sources. Git uses the branch display flags, dirty mark, ahead/behind,
  file statistics and thresholds. Project fields follow `projectLineOrder`.
- Row two displays weekly quota, reset time and Session totals by default. Last is optional.
  Context and quota bars respect configured colors, glyphs,
  percentage/remaining modes and thresholds. `NO_COLOR` suppresses explicit
  styling. `lineLayout=compact` uses shorter bars and progress snippets.
  `maxWidth` caps each row. Codex supplies the final width and may hide
  later rows when space is limited. The provider receives no viewport size.
- Row three gives public commentary priority over the active plan step.
  Tools count running calls against running plus recent calls in the turn
  (60 seconds, up to 64 retained calls). One operation is shown with its
  status. MCP calls use a generic label. Agents count active versus tracked,
  tasks count completed versus planned and `!N` counts failures. Expanded
  progress can use up to 128 cells when alone. On a shared row it reserves
  room for visible fields using the configured width or a 100-column estimate.
  Compact progress keeps its 20-cell cap. Empty activity rows collapse.

## Data and verification

Official percentages, rate limits and cumulative usage come directly from the
[Codex snapshot](https://github.com/openai/codex/blob/rust-v0.178.0/codex-rs/skills/src/assets/samples/create-statusline/references/statusline.d.ts).
The provider keeps optional log and Git details in memory. It looks for a single
`*-<full-thread-id>.jsonl` under `sessions` with matching header ID. Thread
or directory changes discard the previous binding. Git requires a matching
local working directory. With Git and log-backed fields disabled the provider
skips discovery. Missing values appear as `—` or are omitted. A resumed chat
can have totals before quotas arrive.

For synthetic checks run
`node --test --test-concurrency=1 test/statusline.test.mjs test/layout-editor.test.mjs test/terminal-layout.test.mjs`. For integration
use an isolated CLI home and a synthetic model. Check separate thread suffixes
in the same directory, resume by full ID, change language while active, then
narrow to 42 columns and restore the window.
