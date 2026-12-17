# Codex HUD

Choose a native Codex footer or a detailed companion pane for each Windows
Terminal tab or PowerShell window. Both modes use the official CLI. Menus
support English, Simplified Chinese and Traditional Chinese. Task names keep
their original language.

## Version 0.13.0

The native footer hides **Last** by default and shows **Session** on the
second row, leaving the third row for progress and activity. Session uses
`Session ↓47M ↺46.7M ↑83.6k`. Choose full, short, icon, minimal or total
independently for each field in the [layout editor](docs/statusline-preview.md#token-formats).
Previously saved visibility settings are respected.

The native footer now starts with model, run state, **Context** and thread
ID when those fields are available. Context uses an eight-cell bar with
the used percentage. Weekly limits, reasoning effort, tools, agents, tasks
and session totals are enabled by default. The five-hour limit and Git dirty
marker are opt-in. Saved layout choices are preserved.

Fresh settings keep pane startup off. Choose Codex HUD in `/statusline`
for a native footer. Pane mode uses dynamic height, a 30% size setting and
a six-column margin. Appearance reset keeps the current language and startup mode.

## Version 0.12.0

Codex HUD exposes three skills.

| Skill | Purpose |
|---|---|
| `$codex-hud:hud-setup` | Initialize, switch modes or reopen the current HUD with `start` |
| `$codex-hud:hud-configure` | Open the configuration center, edit settings or launch an editor with `layout` or `browser` |
| `$codex-hud:hud-doctor` | Diagnose the native footer, pane, binding and configuration |

In a terminal, run `node bin/hud.mjs configure` from the installed plugin
root. The center combines layout, display, colors, Git, limits, language,
startup, browser editing and appearance reset.
See [configuration center](docs/statusline-preview.md#configuration-center).

## Version 0.11.0

The keyboard layout editor is available in a dedicated terminal through
`$codex-hud:hud-configure layout`. To edit directly in an interactive PowerShell,
run `node bin/hud.mjs layout --terminal` from the plugin root.
Use arrows to select a field or format, Space to show or hide, minus/plus
to reorder and Tab to move to the next row. S saves and Q cancels.
The browser editor remains available through `node bin/hud.mjs layout`.

## Version 0.10.0

Run `node bin/hud.mjs layout` from the plugin root for the local browser
editor. Drag native fields within or between rows, change visibility and
colors, and preview a working or idle chat at different widths. Context now
occupies one field. The editor offers the used percentage, with optional
bar, remaining, token and combined formats. See the
[layout guide](docs/statusline-preview.md#edit-the-native-layout).

## Version 0.9.0

The plugin provides **Codex HUD** in the local Codex CLI 0.178.0
`/statusline` picker. From the installed plugin root run
`node bin/hud.mjs mode native`, then choose that provider in a new chat.
This disables future pane startup and uses up to three native rows. Node 20+
on PATH is required. The native footer needs no PowerShell setup or hook trust.

To switch back, choose **Default status line** and run
`node bin/hud.mjs mode pane` before starting another chat in an initialized
PowerShell. Updates preserve existing preferences and do not switch modes.
See [mode switching, settings and measurements](docs/statusline-preview.md).

## Version 0.8.8

The HUD skips oversized file-change completion records silently. The file
diffs in those records are unused by the HUD. Oversized tool results still
follow the existing record-size and inline-image handling.

## Version 0.8.7

The bundled psmux client and server wake less often in idle sessions, including
after you close the HUD with `q`. On a local Windows console, input and screen
updates wake the client as they arrive. The server also wakes for commands
and session changes.

## Version 0.8.6

The HUD combines heartbeat and session checks to reduce idle file reads.
On supported Windows systems, the bundled psmux server uses coarser timers
while the client keeps its keyboard timing. The viewer also uses less memory
when replaying long sessions and reading inline images.

## Version 0.8.5

Context percentages now follow the Codex CLI status line. With 40,739 tokens
in a 475,000-token window, the HUD shows 6% used or 94% remaining.

## Version 0.8.4: clearer tool call summaries

Calls without a recognized operation appear as counts under Run command or
Run script. Mixed calls show the operations HUD can identify. Counts still
reflect individual calls, with separate counts for each status.

## Version 0.8.3: wrapped progress

Long public progress wraps to the terminal width instead of being truncated to
one row. The reader retains up to 4096 terminal cells, including the ending of
ordinary multi-sentence updates. Wrapped rows participate in the existing
pagination and dynamic-height fitting; elapsed time appears once at the end.

## Version 0.8.2: public progress and side-chat isolation

`Progress` shows the bound main conversation's latest public commentary, then
the active turn's plan step or safe tool activity. It stays on one terminal row,
with a turn timer while working and Idle/Interrupted after the turn ends. New
turns, compaction, log replacement and session rebind clear old progress text.

`display.showProgress` defaults to true; `colors.progress` defaults to `#89e3bd`.
Both are available in the configuration menu. Existing order arrays place the
new row before tools unless they explicitly position `progress` elsewhere.
Only a bounded public excerpt is held in memory; reasoning, user messages and
final answers are excluded. No model request or transcript-text file is added.
See [validation](docs/validation.md) for the synthetic verification scope.

Persistent `/side` chats cannot rebind the main conversation's HUD, whether
started through SessionStart or manual `start`.

## Version 0.8.1: bounded child discovery

Unrelated session-directory changes use bounded changed-file metadata hints
instead of repeating a full discovery scan. New child bindings still require
fresh full-scan uniqueness and exact parent matching; the five-second fallback
and ordinary child updates remain. ID-only viewers also retain their parent
lookup interval and moved-log recovery.

The final Windows / Node 24 suite passed 424/424. Four-source synthetic pressure
measurements reduced viewer CPU from 28.09% to 2.56% with pinned logs and from
46.95% to 3.49% with ID-only bindings. These are workload-specific results, not
ordinary-idle or visual/long-term acceptance. See [validation](docs/validation.md).

## Version 0.8.0: responsive process observation

Source liveness uses exact Windows process handles instead of recurring
PowerShell/WMI queries. Telemetry remains responsive while identity, Git or height
checks are pending. Initial source proof and fresh full scope before resizing are
preserved, including existing legacy source registrations; q and Ctrl+C retain
their behavior. Pending height assessment no longer flashes the pager, and native
narrow-to-wide height recovery is covered.

The final source suite passed 408/408; the real psmux/ConPTY fixture passed 16 checks
with synthetic CLI/data. Four shipped native observers measured about 31 MiB
private committed memory; requested facts returned in 18.5 ms median. These are
helper-only short measurements, not whole-HUD CPU or visual/long-term acceptance.
Node 20 execution and fresh-machine acceptance remain unverified. See
[validation](docs/validation.md) for scope and retained failure evidence.

## Version 0.7.17: large image tool results

Large inline image results retain tool completion and executor metadata without
buffering image bodies or leaving a permanent oversized-record warning. The
existing record-text limit remains in place; other oversized records still warn.
Partial reads, malformed image strings, session identity and recovery after a
discarded record are covered by regressions. The final source suite passed 378
tests and read-only replay of the affected transcript preserved token/context
telemetry while removing its warning and stuck tool. Installed visual acceptance
and Node 20 runtime coverage remain separate.

## Version 0.7.16: in-place row updates

Content changes replace only changed visible rows instead of clearing the whole
HUD pane. Shortened or removed rows erase stale text, full-width ASCII/CJK rows
retain their final glyph, and resize events invalidate the display even when
coalesced events return to the same dimensions. Existing event wakeups, integrity
checks, source ownership and height controls remain in place.

The native fixed-height fixture passed nine checks. A separate narrow-to-wide
dynamic-height recovery check failed on both this candidate and unchanged
0.7.15; it remains unresolved. Real installed visual acceptance, Node 20 and
Codex 0.167.1 compatibility are not claimed verified by these checks.

## Version 0.7.15: event-driven refresh

Log, configuration, geometry and page changes wake a serialized refresh worker.
Dense events are coalesced, unchanged frames are not repainted, and clock-only
updates do not reread telemetry. Growth uses a 50ms coalescing deadline; shrink
waits two stable seconds. Native identity/backend queries still add latency and
run asynchronously with fresh process and complete pane proof before resizing.

Necessary integrity/control reconciliation keeps the configured refresh cadence;
owner identity, displayed Git and stable physical geometry retain five-second
checks. Directory replacement and lost notifications recover through validated
fallbacks. No runtime dependency, Codex/source/profile rewrite or extra model
request is added. Node 24 validation passed 357 tests and 15 native synthetic
backend checks; Node 20 and long-term installed use remain unverified. Short
synthetic measurements show faster updates and fewer idle paints, without
establishing a stable reduction in total CPU. The separate initialization-exit
issue is not claimed fixed.

## Version 0.7.14: tool operation categories

Command and script activity is grouped into Run command / Run script, with minor
labels such as Read, Search, List, Edit, Test, Build and Environment. Known
PowerShell/bash/cmd wrappers are inspected for their actual operation rather than
displaying only the shell name. Structured native command actions take priority;
literal command calls in orchestration scripts can also supply operation labels.
Arbitrary code, dynamic expressions and referenced script files are not executed
or inspected to infer a label; unrecognized activity keeps a generic major label.
No commands, arguments, file paths, script bodies or output are displayed.

Equal minor operations aggregate by lifecycle status and distinct call ID. A call
containing multiple operations uses one combined label such as Read+Search and is
counted once. Success, failure and cancellation remain separate; polling a call
does not count it again. Individual calls retain available timing; aggregated
counts do not invent a combined duration.

Current and Recent pack complete major groups together when they fit. A group
that does not fit the remaining space moves whole to the next row, keeping its
minor labels together. Categories are not folded by `display.toolsMaxVisible`;
that setting still limits unrelated tool activity. If a group exceeds a whole
terminal row, shorter major labels are repeated on continuation rows so no minor
loses its owner. Extremely narrow rows retain the terminal cell-width limit.
Reported completions still expire after 60 seconds; paging, automatic height,
three languages, NO_COLOR and generic MCP activity remain supported.

## Version 0.7.13: less refresh work and clearer headings

The viewer avoids duplicate renders and unused timestamp/Git work. Idle session
readers reuse hash work only within each validation phase and defer increment
buffers until data arrives. Session discovery reads verified metadata with at
most eight workers while preserving duplicate-ID and equal-time ordering.
Unused viewport helpers and ineffective configuration labels have been removed.

Current, Recent, Agents and Todo headings have compact monochrome icons and a
separate `colors.heading` foreground. Activity colors, provenance checks and the
foreground-first startup behavior remain intact. Component measurements support
reduced work; real launch duration and long-term stability remain acceptance items.

## Version 0.7.12: foreground-first startup

The host publishes its exact HUD intent and starts the official frontend before
waiting for the viewer acknowledgement. HUD process/pane verification continues
in parallel; acknowledgement still requires fresh process facts. If the frontend
exits or cannot start, the acknowledgement wait is cancelled and only that host's
HUD is asked to stop. Ordinary arguments, exit status and runtime choice are kept.

A proven SessionStart hook can bind the published intent while the owner is still
opening its HUD, without creating another pane. Regression tests prove startup
ordering and binding, not an end-to-end improvement in real UI launch time.

## Dedicated MCP features removed in 0.7.12

MCP connection summaries, dedicated scheduling/call rows and their settings have
been removed. Tool calls, including MCP calls, use the normal Current/Recent
activity display. HUD no longer reads MCP configuration or queries live MCP
connections. The WebSocket/TOML dependencies and vendored runtimes are removed.
Old `display.showMcp`, `colors.mcpConnected`, `mcp`/`mcpCalls` order entries and
`host.runtime` settings may remain in saved files, but do not enable these features.

The foreground-first startup improvement above is retained. Existing legacy
remote sessions keep their exact source/ancestry compatibility checks solely for
HUD attachment; HUD does not start, stop or switch their App Server.

## Startup proof reuse

New host startup reuses its just-read owner snapshot for the immediate display
check, saving one repeated process query. Reuse is limited to the same bootstrap,
caller and known PIDs within 100 ms; a delay beyond that bound or a new PID triggers a fresh
query, and viewer acknowledgement always obtains fresh facts. Birth times,
ancestry and physical pane checks remain required; no background service is added.

## Compatibility repair after 0.7.9

The automatic local App Server experiment is retired. HUD preserves the user's
ordinary Codex invocation; it does not add `--remote`, create an App Server or
change session metadata to obtain a Connected label. Old `host.runtime` values
remain parseable for migration, but cannot enable that automatic startup path.
Already running 0.7.9 remote sessions need normal user-controlled exit/resume;
they cannot hot-migrate. Existing proven legacy hosts can still be displayed.

New remote TUI metadata can be tagged `source=vscode` with exact
`originator=codex-tui` and `thread_source=user`. HUD accepts that shape only after
its existing physical host/ancestry checks, so affected existing conversations
can reopen their HUD. IDE clients, subagents and unproven hosts stay excluded.
No other plugin's files or configuration are modified.

Version 0.7.8 refines tool labels: only agent operations display a task target.
Ordinary tools show their action and recorded duration without file names,
directories or other object summaries. Git subcommands remain part of the action
label.

> Version 0.7.6 reduces periodic process-query overhead, rechecks stable automatic
> height at most once per five seconds, and reads session metadata in small chunks.
> Content or terminal geometry changes trigger fresh height checks; every resize
> still requires the original process and pane proof. Packaged backend digests
> are reused only while file identity, size, change and modification times, and
> the checksum pin remain unchanged. Running viewers keep their existing code
> until the updated package is installed and opened.
>
> Version 0.7.5 emphasizes current tools and starting/running agents with bright
> foreground text, while recent tools and inactive agents use gray. The Agents
> heading has its own line and all agent rows share the same indentation.
> Backgrounds and font weight remain unchanged.
>
> Version 0.7.4 separates a missing Windows Terminal from a timed-out or failed
> lookup. Demo dry-run only prepares isolated launch metadata and needs no
> Terminal lookup; actual demos still check Terminal. Explicit configurations
> keep their demo/doctor/stop runtime records together. Ordinary psmux hosting
> does not require Windows Terminal. Packaged runtime errors direct users to
> repair the formal installation.
>
> Version 0.7.3 displays common tool actions as readable names such as Run command,
> Run script, Follow up on task, Ask user and Wait. Labels follow the configured
> English, Simplified Chinese or Traditional Chinese language. Unknown tools keep
> their original names; counts still group by the original tool name and status.
>
> Version 0.7.2 restores native terminal selection and copy behavior. The HUD no
> longer takes mouse ownership, freezes a selected frame or writes the clipboard.
> Tool activity still separates current calls from recent history. Reported
> terminal calls expire after 60 seconds; unknown ages remain bounded without a
> guessed completion time.
>
> Version 0.7.0 displays one task row per agent with structured action, actual
> model, elapsed task time and child cumulative tokens (Σ). Active work has
> priority; reported completions disappear after 60 seconds, with at most two
> recent terminal rows. Three agent rows are shown by default; set
> `display.agentsMaxVisible=0` for all retained active rows. Hidden work has a +N
> summary. Unknown end times stay bounded without inventing an age.
> Tool counts group the retained recent calls by full name and status, keeping
> success, failure and cancellation separate. Counts are not lifetime totals.
>
> Version 0.6.3 also recovers missing model metadata for completed agents from
> their verified child logs, without changing a completed or closed state.
>
> Version 0.6.2 keeps Ctrl+C from closing the HUD, suppresses the pager during
> pending automatic growth, and fills missing parent agent completion events
> from exact child-session lifecycle metadata after checking parent and timing.
> Ordinary messages do not start a new agent turn; q still closes the viewer.
>
> Version 0.6.1 also lets new clients reopen an existing verified host after its
> old package cache has been removed. Package-managed backend paths follow the
> current checksum-verified bundle; explicit portable paths stay explicit, and
> server/process/pane ownership checks remain required.
>
> Version 0.6.0 adds guided first-use setup, optional continuous content height,
> correlated agent lifecycle and actual model labels, and live tool status.
> Existing fixed/manual sizing is preserved; enable `terminal.dynamicHeight`
> in Configuration → Terminal to fit content continuously. Existing PowerShell
> loaders select the new installed runtime on the next ordinary Codex launch;
> running viewers keep their loaded code until reopened.
>
> Version 0.5.2 limits startup metadata lookup to this plugin's configured
> marketplace, avoiding delays from unrelated markets. Fallback notices include
> a safe failure stage/code without logging invocation arguments or credentials.
> For an existing 0.5.1 setup, refresh the copied bootstrap once with the installed
> 0.5.2 setup and reload the profile. A marketplace package upgrade alone cannot
> replace bootstrap files outside its cache; daily launch commands stay unchanged.
>
> Version 0.5.1 adds stable PowerShell startup across plugin upgrades and safe
> fallback to official Codex when HUD preflight fails. Existing version-bound
> profiles need one setup migration and shell reload; ordinary later upgrades
> keep the normal `codex` and `codex resume` commands without repeated setup.
>
> Version 0.5.0 includes a checksum-pinned compact terminal backend, six-row initial
> sizing, separate quota-window controls and prerequisite-gated first-run setup.
> See [validation](docs/validation.md) for tested scope and remaining real-session
> checks. Existing running processes keep their loaded backend until a new host
> starts. Older 0.3.4 runtimes retain the WT MRU placement defect.

## How automatic pairing works

After one-time setup, keep typing `codex` normally. A PowerShell function opens a
unique psmux host inside that same tab/window and executes the verified official
npm JavaScript entry or native executable once, preserving the original argv.
Help, maintenance commands and non-TTY pipelines run without the terminal host.

Each source bootstrap publishes its own waiting HUD intent, then starts the
official frontend while its HUD finishes opening.
Native SessionStart later binds that source's main CLI metadata. The hook verifies
the actual launched entry process incarnation, Codex ancestry, server/session,
source pane and viewer pane; thread ID or `%1` alone never establishes ownership.
Two frontends resuming the same conversation still have separate physical HUDs.

The backend does not use WT last/MRU, active tabs, titles, focus or newest logs.
Unproven/ambiguous shared-daemon origins are refused. Default shared-service
per-client propagation remains a real-acceptance gate; the plugin never adds
`--no-daemon` or security/trust bypasses to make a test pass. Administrator
Windows launches use the official CLI's own embedded behavior.

Closing a HUD keeps its Codex running. A later valid main start/resume can reopen
it. Source exit requests only its owned HUD to stop. Uncertain split outcomes
block duplicate creation until their exact process/pane can be established.

Existing ordinary PowerShell Codex processes cannot be moved retroactively into
psmux. Apply setup to future launches, then verify the actual multi-session flow.

## Installation and one-time PowerShell setup

The following setup is specific to **pane mode**.

The target environment already has official Codex and Node 20+. Keep using
`codex` and `codex resume <ID>`; no replacement launch command is introduced.
After marketplace installation, ask the installed `hud-setup` skill to guide the
one-time initialization for the PowerShell hosts you use. Existing ordinary
Codex processes keep running; initialization applies to subsequent launches.

Requires native Windows x64 and Node 20+. Packages with the compact backend include
`backend/psmux.exe`, its pinned checksum manifest and upstream license. Fresh
configuration selects that verified bundled backend automatically. Existing
explicit backend paths are preserved. The compact backend removes the dedicated
horizontal separator row; **Alt + drag** on the source pane's underlined last row
resizes it, while ordinary selection keeps working.

The original portable psmux **3.4.0 build 20aa1d7** remains supported as an explicit
alternative, with its original separator row and drag behavior. Its fixed ZIP
SHA256 is
`a66b6be7c13c6fa0dc3660a267b9e34eaa91a4eb7f07fbd55a0468018bd0f721`.
See [the fixed release](https://github.com/psmux/psmux/releases/tag/v3.4.0).
No global PATH changes or automatic dependency installation are performed.

The marketplace's **Set up** action opens the packaged `hud-setup` onboarding
skill. It checks prerequisites, previews the one-time changes, guides native hook
review and keeps the normal `codex` / `codex resume` commands. An existing plain
Codex process must be resumed from a newly initialized shell to gain its HUD host.

Native Codex does not require a separately callable Node runtime. This HUD does:
use an existing Node 20+ executable, or choose an official Node LTS installation
or portable runtime during onboarding. No compiler, Rust toolchain or manual
package build is required. Missing Node is reported before Node-based diagnostics.

Installing the package alone does not change PowerShell profiles. Initialization
uses the existing Node runtime; an explicit portable executable can also be
selected. The bundled backend and shipped runtime need no Rust, npm install or build.
Run the PowerShell-first setup entry separately from each PS5/PS7 host you use:

```powershell
# Preview the concrete profile block, settings changes and runtime prerequisites.
& "<plugin-root>/bin/setup.ps1" -Enable
# After reviewing that preview, apply the same setup.
& "<plugin-root>/bin/setup.ps1" -Enable -Apply
```

Use `-NodePath "C:/tools/node/node.exe"` if Node is not on PATH. Setup checks its
version before invoking JavaScript; the generated entry makes that pinned runtime
available to its child hooks and restores the parent shell PATH after Codex exits.
`-ProfilePath` and `-ConfigPath` can explicitly select destinations. Default setup
is a dry run. Applying initialization refuses missing/unsupported prerequisites
before writing either file; `-Enable` opts into exact-host startup and pauses the
legacy startup flag. Setup does not launch Codex or submit a model prompt.
For a source checkout without the bundled binary, or to retain the original
backend explicitly, supply `-PsmuxPath "C:/tools/psmux/psmux.exe"` after verifying
the upstream archive. A compact replacement must also match the package's pinned
artifact checksum.

Doctor now reports `setup.prerequisites`, missing actions and their next steps.
Its `setup.ready` means runtime prerequisites passed, not that a profile was loaded
or a native hook was trusted. Review the installed hook through `/hooks`, open a
new PowerShell session and verify real interaction after setup. Legacy direct
`setup --profile ...` is profile-only; use `--initialize` for prerequisite-gated
initialization, with optional `--psmux` and `--enable`.

Use the formal marketplace:

```powershell
codex plugin marketplace add GoodDream0303/mz-cc-plugins
codex plugin marketplace upgrade mz-cc-plugins
codex plugin add codex-hud@mz-cc-plugins
```

Use the installed plugin's direct `node <plugin-root>/bin/hud.mjs` entry for the
following operations; the optional global npm link can target older source.
Do not silently replace the formal marketplace with a local installation.

1. Keep the verified bundled `host.psmuxPath`, or explicitly select a supported
   portable executable's absolute path.
2. From each PowerShell 5/7 shell, resolve `$PROFILE.CurrentUserCurrentHost`.
3. Preview `setup --profile <absolute-profile-path>`. Review the concrete block,
   then explicitly apply with the same command plus `--apply`.
4. Review/trust the current plugin SessionStart definition through native Codex
   `/hooks`. Do not edit trust hashes. The binding stage is synchronous and bounded.
5. Keep legacy `startup.enabled=false` while older sessions may still exist.
   Enable only the 0.4 override `host.autoStart=enabled` when setup is ready; older
   0.3.4 runtimes ignore it and remain paused. Its default `inherit` preserves
   existing preferences; `disabled` explicitly pauses the exact-host path.
6. Open new PowerShell tabs/windows and type `codex`; verify each real source.

Setup preserves existing profile content/encoding and refuses modified managed
blocks or conflicting functions/aliases. `setup --profile ... --remove --apply`
removes only its own verified block. Initialization deploys a small PowerShell
loader and a standalone resolver beside the selected configuration, outside the
versioned cache. A cached installation's profile stores its plugin identity,
rather than its current version path. Each invocation discovers the official
command again and queries its bounded `plugin list --json` output to select the
actual installed, enabled package. Residual cache directories are not authority.

When migrating from a version-bound profile, apply initialization once and open
a new PowerShell or reload its profile once. Other already-open shells cannot
have their old in-memory functions replaced remotely. After this migration, a
plugin upgrade or deletion of its old cache needs no repeated setup or profile
reload. Existing Codex/HUD processes still keep their loaded runtime.
This applies to selection of the versioned runtime. A fix to the copied bootstrap
itself, including 0.5.1 to 0.5.2, needs a one-time setup refresh; reload its profile
to adopt changes to the PowerShell function as well.

Disabled/uninstalled plugins, unavailable metadata, corrupt runtime imports,
invalid settings and backend preflight failures print a short notice and start
official Codex without the HUD. Literal arguments, input and exit status are
preserved through the existing Node runtime. Even a missing/corrupt resolver has
an independent official-launch fallback; if Node itself is unavailable, the
external official command is invoked using PowerShell's normal semantics. A
deleted loader leaves the original external `codex` command visible on profile
load. Official errors and nonzero exits are never retried. If a started backend
may already have executed Codex, its result is propagated rather than risking a
duplicate session. An OS spawn failure proves the backend did not execute and
can fall back safely.

Saved backend paths inside this plugin's versioned `backend/psmux.exe` directory
are package-managed and follow the current verified bundled artifact at runtime;
the saved configuration need not be rewritten. Explicit portable backend paths
outside that directory are retained. The active backend remains checksum-checked.

No prompts, invocation arguments, command output, credentials or environment dumps
are persisted in HUD state. Bindings contain only allowlisted identity/lifecycle
metadata. Official Codex shims, approval/sandbox/daemon settings and WT settings
are unchanged. No automatic model request is made for setup or self-test.

## Manual opening and initialization

In the intended Codex conversation, invoke `$codex-hud:hud-setup start` to manually open
or reopen its HUD. This does not initialize profiles or start another Codex.
Use `$codex-hud:hud-setup` for first-time setup; the marketplace Set up action
routes there. Existing CLI `start` remains manual attachment and `setup` remains
initialization. A plain PowerShell outside a registered host cannot guess which
open conversation to control.

Transient source-identity queries keep the viewer visible with a warning, stop
unverified resizing until the source is revalidated.
Launch metadata records a safe `exitReason`/exit code, and a safe error code for
fatal errors; it never stores raw error messages or command/transcript content.
Earlier 0.7.9 exit records lack a reason and cannot establish the cause of a past
closure merely from exitCode=0.

## Commands and diagnostics

The configuration center follows `language`. Open **6 Language** and use the
left and right arrows to switch between English, Simplified Chinese and
Traditional Chinese. Esc returns with the draft. S saves all pending changes
and Q cancels the session. The same language setting controls HUD labels.
Task names and custom text stay exactly as written.

For the original text menu and advanced pane options use `configure --plain`.

Each option includes an input example and an explanation of its effect. Selecting
an option shows its allowed values or range before editing. Enter keeps a text or
numeric value unchanged; `""` explicitly clears a text value. Long sections show
eight options per page: enter **n** for the next page or **p** for the previous
page, then press Enter. First/last-page boundaries show a message. Editing keeps
the current page open; an empty response returns to the main menu. **v** previews
from either menu; **s** saves and **q** cancels from either menu. Option numbers
remain stable across pages. Unavailable and inactive compatibility fields are
hidden; their existing saved values remain untouched.

Quota display has a master switch and separate **5-hour quota** / **7-day quota**
switches. The weekly window is enabled by default, with zero display thresholds.
Each label comes from the recorded window duration, not primary/secondary order.
Only windows actually supplied by Codex telemetry are shown; absent windows
have no placeholder. Explicit existing switches/thresholds remain in
effect; the weekly default change does not overwrite saved preferences.

```powershell
node "<plugin-root>/bin/hud.mjs" doctor
node "<plugin-root>/bin/hud.mjs" start
node "<plugin-root>/bin/hud.mjs" setup --profile "<absolute-profile-path>"
node "<plugin-root>/bin/hud.mjs" config set host.psmuxPath '"C:/portable/psmux.exe"'
```

`start` reopens/reuses the HUD only from the current proven Codex host, with main
CLI provenance. `--session` must name that current conversation. A WT window name
cannot identify a pane, so `--window` and legacy `startup.window` no longer route
real attachments. The latter is preserved only for configuration compatibility.

`doctor` reports backend configuration, presence of origin metadata and the need
for live proof separately. `origin: present` is not a verified ownership claim.
`once --session <ID>` can inspect explicit telemetry, but is not a placed HUD.
`watch` remains available for manual rendering; `demo` uses an isolated preview.

The default initial HUD height is six visible rows (`terminal.initialRows = 6`).
Small terminals reduce that target to preserve room for Codex. Enable
`terminal.autoHeight` to fit content instead, or use `initialRows = 0` with
auto-height disabled to use the percentage limit. Initial sizing runs at creation.
For continuous fitting, enable `terminal.dynamicHeight` in Configuration →
Terminal. Three content rows then occupy three HUD rows, six occupy six, including
wrapped lines and warnings. The pane ratio limits growth and ten source rows are
reserved; overflow stays paged. Growth coalesces changes for 50 ms and shrinking
waits two stable seconds to avoid flicker. These deadlines do not wait for the
next telemetry refresh; native identity/backend queries add their own latency. With this option off (the compatibility
default), later wrapping/paging preserves manual sizing; with it on, content
fitting resumes after a manual drag. Additional internal panes or changed host
identity stop automatic resizing and leave the existing size in place.
While a verified growth is pending, the HUD clips to its current viewport without
showing a temporary pager. Genuine overflow at the size cap still shows paging.
Press `q` in the HUD pane or run `stop --launch <launch-id>` to close the viewer
and its process observer. The HUD pane closes and Codex gets the space back.
The psmux client, server and launch wrappers exit when the hosted Codex session ends.
Ctrl+C does not close the HUD; terminal selection/copy shortcuts remain available.

## Event-driven refresh

File changes, terminal resize and paging keys wake a serialized refresh worker.
Dense notifications are coalesced; configuration is parsed only when it changes,
and unchanged frames are not repainted. Recent entries expire and elapsed fields
advance using display deadlines without making those clock ticks read telemetry.
Heartbeat-only notifications do not wake another refresh.

Notifications are hints, not ownership proof. `terminal.refreshMs` still controls
heartbeat, time-field cadence and integrity/control reconciliation; notifications
can update sooner. Reader fingerprint checks remain in that fallback, including
when no change was reported. Owner identity and displayed Git status retain their
five-second checks; geometry has a five-second fallback. Short startup retries
and lock waits remain bounded at their existing rates. Polling is retained where
needed for correctness and experience, rather than reduced indiscriminately.
Recurring native queries run asynchronously; each resize still validates current
process incarnations, registration and exact physical panes. No daemon or runtime
dependency is added. Already running viewers keep their loaded code until reopened in their own
verified host; installing a package does not migrate other running sessions.

## Source development

Run `npm ci --ignore-scripts`, `npm run build`, and `npm test` in `codex-hud/`.
Published packages include dist and the pinned TOML parser/license, without a
runtime build or node_modules requirement. Commit regenerated dist with source.
Daily changes are not automatically published or applied to user profiles.

## Configuration

```powershell
mz-codex-hud.cmd configure
mz-codex-hud.cmd config show
mz-codex-hud.cmd config set display.showModel true
mz-codex-hud.cmd import-claude
mz-codex-hud.cmd import-claude --yes
```

Layout, presets, individual fields, Git, colors, ordering and pane size are
configurable. Minimal and Essential avoid repeating native identity fields.
Full explicitly enables all available fields. Import preserves explicit Claude
values and can therefore re-enable identity fields.

Config: `%LOCALAPPDATA%/mz-codex-hud/config.json`; `--config FILE` selects another
explicit file. Saves are validated, backed up and atomic. Valid edits hot-reload.
Use Left/Right or p/n for overflow pages; drag the pane divider to resize.

Context uses latest telemetry; cumulative/cache token counts remain distinct.
Quota labels use actual window durations. Unavailable cost, speed, cache expiry
and Skills data is never invented.
Agent entries correlate spawn calls with actual thread IDs or task paths and
follow reported start, run, interrupt, complete, fail, close and resume events.
The Agents heading occupies its own line; entries and wrapped continuations share
the same indentation. Starting/running agents and current tools use bright text,
while inactive agents and recent tools use gray text. Customize these foregrounds
with `colors.active` and `colors.inactive`; tool failures retain the critical color.
Current, Recent, Agents and Todo headings use compact monochrome icons and a
separate soft gray-blue foreground, configurable with `colors.heading`.
Backgrounds and font weight stay unchanged, and color-disabled output stays plain.
Completed spawn/wait tools alone do not mean an agent finished. Missing lifecycle
metadata is shown as `status not reported`; prompt and result bodies are discarded.
Each agent also shows its reported actual model. The requested or parent model
does not override resolved spawn/activity metadata; absent data is displayed as
`model not reported`. Later completion updates keep the last reported model.
If the parent misses a completion notification, active agents can be reconciled
with their exact child session logs. The recorded parent must match, and an old
child completion cannot undo a newer task request. This reads lifecycle/model
metadata, not message bodies or agent-service APIs. Sending an ordinary message
does not imply that an idle agent started working again.
Tool activity refreshes from the same incremental log reader (every second by
default). Running calls stay visible ahead of recent completions; yielded command
sessions remain running until a final process/poll result. Symbols distinguish
running `◐`, completed `✓`, failed `✗` and cancelled `⊘`. Reported events determine
status; unavailable runtime events are not invented from command output text.
See [configuration compatibility](docs/compatibility.md).

## Preview and checks

```powershell
node bin/hud.mjs demo
npm test
node scripts/smoke-host.mjs --psmux "C:/portable/psmux.exe"
node scripts/smoke-entry-gui.mjs --psmux "C:/portable/psmux.exe"
```

Both smoke scripts explicitly use synthetic CLI/telemetry fixtures. The desktop
script opens uniquely named temporary test windows and runs the real PowerShell
entry and production backend. Neither starts official Codex or requests a model.
See [validation](docs/validation.md) for actual evidence and remaining gates.

Remove the plugin with `codex plugin remove codex-hud@mz-cc-plugins` after removing
the authorized PowerShell loader blocks. Remove an explicitly installed global
npm link separately. User display configuration is retained.
