# Native status line in Codex HUD 0.13.0

Local Codex CLI 0.178.0 can display the HUD in its own footer. Node 20+
must be on PATH. The plugin registers the stdio MCP server `mz-codex-hud`
through `.mcp.json`. No separate `codex mcp add` is needed. If you previously
registered the standalone development provider, select the installed entry.

## Switch modes

Run the following commands from the installed plugin root.

1. For native use, run `node bin/hud.mjs mode native`. In a new local chat
   open `/statusline`, choose **Choose a status line provider**, then **Codex HUD**.
   This replaces the built-in footer. You can decline hook trust for this mode.
   Native use needs no PowerShell initialization or separate App Server.
2. For the full pane, select **Default status line** in `/statusline`, then run
   `node bin/hud.mjs mode pane`. Use an initialized PowerShell for the next chat.
   First-time pane setup and hook review are described in the
   [installation guide](../README.md#installation-and-one-time-powershell-setup).

These commands set only the pane startup preference `host.autoStart` to
`disabled` or `enabled`, respectively. Use `config set host.autoStart inherit`
to restore inherited startup if needed. The provider selection belongs to Codex.
No command rewrites `config.toml`, removes an existing PowerShell loader,
moves a live chat or changes hook trust. If a hosted chat inherits the custom
provider, it shows a short reminder to switch to Default instead of displaying
a second HUD. The MCP process may still be started by Codex when not selected.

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
| 7 Mode & pane | Future pane startup, backend and terminal geometry |
| 8 Browser editor | Open the same layout in a browser |
| 9 Reset appearance | Y resets the appearance draft, keeping language, startup and backend path |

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
field such as context clears that field's custom color. The text menu
`configure --plain` retains advanced pane settings and the pane preview.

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
identity settings, sample Git state and a weekly limit. It never reads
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

Use `configure` or `config set` with the same settings file as the pane.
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
  Paging, per-item lists, merged or right-aligned
  groups, geometry and pane keyboard shortcuts remain pane features.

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

The following measurements cover the earlier standalone provider. They
exclude the 0.9.0 plugin registration, settings reload and any installed
PowerShell loader.

## Performance comparison on Windows, 2026-12-17

The native preview cut the number of resident processes from 44 to 16 in
four local chats. It also reduced private memory and time to the first
input prompt. The pane still supports more detail, resizing and paging.
Keep the preview opt-in while testing those differences in daily use.

### Scope and method

- Windows 11 Pro build 26100, Core Ultra 5 125H, 18 logical processors,
  Node 24.15.0, npm Codex 0.178.0. A local HTTP fixture returned the same
  synthetic commentary, final reply, usage and quota headers in each turn.
  Python 3.13, pywinpty 3.1.2, pyte 0.8.2 and psutil 7.2.2 drove 134 × 30
  ConPTY terminals in an isolated small Git workspace. Each group used a
  fresh test home shared by its four chats. No production transcripts or
  account data were used.
- CLI and native ran the official npm JavaScript launcher. Pane used the
  installed 0.8.8 `codex-entry` with that npm installation and bundled
  `3.4.0-hud-compact-v2`. Timing excludes PowerShell profile resolution,
  plugin inventory and hook review. After the first reply the pane was
  bound from the synthetic CLI via `doctor` and `start`. Every pane had
  a unique thread ID matching its log header and a live viewer. The native
  preview displayed the logged request usage. These checks exclude a
  silent fallback to plain CLI.
- Each pass started chats sequentially, retaining earlier chats. The first
  prompt and first key therefore mix one fresh start with three additional
  starts. We measured time from process launch to receipt of the terminal
  update containing the input prompt. This excludes subsequent manual pane
  attachment. For the first key we sent `Z` about 650 ms after prompt
  detection, timed receipt of its echo and verified it in the input line.
  This measures terminal output, not the physical screen.
- Pass 1 ran pane, CLI, native. After setup and a two-second pause, each
  group was sampled for 18 seconds. We then measured 20 single-key echoes,
  clearing the input between keys. At four chats we rotated through the
  windows (five keys each). P95 uses the nearest rank. Pass 2 ran native,
  CLI, pane. Sampling started 25 seconds after the latest synthetic final
  reply and lasted 15 seconds, removing the unequal setup delay.
- Resource totals cover the npm or HUD entry and its persistent descendants,
  including child console hosts. They exclude the outer terminal, harness,
  HTTP fixture and processes that start and exit inside the sample, such
  as short Git queries. USS means private resident memory. Commit means
  private committed memory. CPU is user plus kernel time divided by elapsed
  time, with 100% equal to one logical processor. The machine column divides
  this figure by 18. Context switch counters sometimes decreased across
  samples and are omitted.

### Startup and echo

Times in milliseconds. Prompt and first key use all eight launches per mode.
Each repeat column summarizes 20 measurements from pass 1.

| Mode | Prompt median (range) | First key median (range) | Single repeat median / P95 | Four repeat median / P95 |
|---|---:|---:|---:|---:|
| CLI | 1389.7 (1356.6–1460.7) | 26.8 (20.0–143.4) | 25.18 / 31.77 | 23.46 / 29.31 |
| Pane 0.8.8 | 9485.6 (8732.4–11498.3) | 59.7 (31.2–126.6) | 43.87 / 51.11 | 45.23 / 54.17 |
| Native preview | 1563.5 (1303.4–1970.8) | 24.1 (18.9–78.5) | 25.01 / 31.99 | 26.35 / 31.44 |

### Resources after the same waiting period

Pass 2, summed across all chats. Each cell is one short observation.

| Chats | Mode | Processes | USS MiB | Commit MiB | CPU single core | CPU machine |
|---:|---|---:|---:|---:|---:|---:|
| 1 | CLI | 2 | 49.3 | 68.8 | 1.04% | 0.06% |
| 1 | Pane 0.8.8 | 11 | 148.9 | 273.2 | 4.69% | 0.26% |
| 1 | Native preview | 4 | 74.8 | 139.6 | 1.67% | 0.09% |
| 4 | CLI | 8 | 193.0 | 280.6 | 20.00% | 1.11% |
| 4 | Pane 0.8.8 | 44 | 501.9 | 1062.9 | 29.06% | 1.61% |
| 4 | Native preview | 16 | 284.2 | 549.2 | 7.92% | 0.44% |

### CPU variability

Both passes in percent of one logical processor. The other processes include
the npm launcher and any HUD, psmux and console helpers.

| Chats | Mode | Pass 1 total | Pass 1 other | Pass 2 total | Pass 2 other |
|---:|---|---:|---:|---:|---:|
| 1 | CLI | 27.26% | 0.00% | 1.04% | 0.00% |
| 1 | Pane 0.8.8 | 2.95% | 2.08% | 4.69% | 3.54% |
| 1 | Native preview | 31.42% | 0.61% | 1.67% | 0.21% |
| 4 | CLI | 3.12% | 0.09% | 20.00% | 0.00% |
| 4 | Pane 0.8.8 | 28.38% | 21.96% | 29.06% | 21.77% |
| 4 | Native preview | 7.73% | 2.26% | 7.92% | 1.46% |

The single-chat CLI and native samples in pass 1 included elevated
`codex.exe` activity. One of the four plain CLI processes used 15.83% of
one core in pass 2. The cause is unknown. These observations support a
reduction in helper overhead compared with the pane. They do not establish
a CPU advantage over plain CLI. The short runs also leave long sessions,
large repositories, real accounts, Windows Terminal paint latency and
production hook startup unmeasured.

[Timing samples and resource totals](evidence/2026-12-17-statusline.json)
