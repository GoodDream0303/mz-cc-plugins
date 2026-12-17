---
name: hud-setup
description: Initialize Codex HUD, switch between native and pane modes, or open, reopen or restore the HUD in the current conversation.
---

# Set up or reopen Codex HUD

Resolve the installed plugin root two directories above this skill. Use its
packaged CLI. First-time onboarding and the marketplace Set up action follow
the setup instructions below. For `$codex-hud:hud-setup start` or a request
to open or restore the current display, follow **Reopen the current HUD**.
Do not reinitialize a profile or change the user's preferences when reopening.

## Reopen the current HUD

For the native footer in a local unhosted chat, have the user reselect
**Codex HUD** under `/statusline` → **Choose a status line provider**.
If it is unavailable, use [hud-doctor](../hud-doctor/SKILL.md).

For an existing pane host, run these commands inside the intended Codex
conversation using the existing Node 20+ runtime.

```text
node "<plugin-root>/bin/hud.mjs" doctor
node "<plugin-root>/bin/hud.mjs" start
```

Doctor checks prerequisites. The CLI verifies host ancestry, process birth
times, source and HUD panes and the current thread before attachment.

- Reuse a verified live HUD. Delayed telemetry alone cannot prove it exited.
  When the previous viewer and pane are confirmed gone, open the replacement
  in the same source host. Check the returned state and advancing heartbeat.
- `start --session ID` is restricted to the current proven thread. Never use
  the most recent log, a window title, a guessed PID or fabricated ancestry.
  Accept remote TUI metadata only for a verified host with source=vscode,
  originator=codex-tui and thread_source=user. Exclude IDE and subagent logs.
- Without a registered host, explain the prerequisite. Offer pane setup for
  future sessions. Never send keys to another pane, restart live chats or
  change daemon, security, trust, sizing, clipboard or selection settings.
- Q closes only the pane HUD. Ctrl+C does not close it. Manual attachment
  needs no hook trust. Automatic binding uses the SessionStart hook.

## Initialization and mode switching

For native mode on local Codex CLI 0.178.0, use Node 20+ on PATH and run
`node "<plugin-root>/bin/hud.mjs" mode native` when the user requests this
mode. In a new local chat have the user select Codex HUD under `/statusline`.
No hook approval or profile setup is needed. Do not overwrite Codex settings.
For a switch back to an initialized pane, select Default status line and run
`node "<plugin-root>/bin/hud.mjs" mode pane` for future chats. Preserve the
existing choice on upgrade. If first-time setup is ambiguous, explain the
native summary and the detailed paged pane before choosing a path.

## Pane setup

Use the installed copy for one-time environment/profile setup. Do not use a
global npm link or rebuild the installed package.

1. Check for an existing Node20+ runtime. If missing, explain the prerequisite and
   obtain the user's choice before installing anything or selecting a portable
   runtime. Do not change PATH automatically. The package supplies dist, vendor
   dependencies, licenses and its checksum-pinned psmux backend; no compiler or
   user npm install is needed.
2. Run `node "<plugin-root>/bin/hud.mjs" doctor`. Runtime prerequisites, native
   hook trust and actual interactive acceptance are separate results.
3. In each PowerShell 5/7 host the user uses, resolve that host's actual profile.
   Preview `bin/setup.ps1 -Enable`, or `setup --profile <absolute-profile-path>
   --initialize --enable` through the installed Node CLI. Show concrete loader,
   profile and settings changes before writing a real user profile. Existing
   explicit display/runtime preferences remain authoritative. For a fresh setup,
   recommend dynamic content height in the preview, applying it only if chosen.
4. Apply the concrete authorized setup, then direct native hook review to Codex
   `/hooks`. Never modify trust hashes, bypass approval, enable a shared daemon
   or test by starting another real Codex/model request implicitly.
5. A live ordinary Codex cannot be moved into psmux retroactively. After the user
   finishes it normally, use the unchanged `codex` or explicit `codex resume ID`
   from the initialized shell. Verify the actual host, source pane, thread and
   independent HUD; do not use MRU, focus or a window title.

Keep legacy `startup.enabled=false` when old unsafe 0.3.4 sessions may coexist;
explicit `host.autoStart=enabled` controls exact-host opening. PS5/PS7 profiles
are separate. Dedicated MCP display and connection queries have been removed;
legacy `host.runtime` settings are ignored and ordinary Codex startup is retained.
Normal upgrades of the stable loader do not need repeated setup.
Older version-bound/0.5.1 bootstrap installations need the previously documented
one-time loader refresh, not a second initialization on every upgrade.
