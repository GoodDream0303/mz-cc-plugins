# Compact terminal backend

This directory contains the Windows x64 terminal multiplexer used by the HUD.
It changes psmux, not the official Codex executable or model service.

- Base: psmux 3.4.0, commit `20aa1d7254ee93f64dafa059ef89341d9767470a`.
- Layout feature: `hud-compact`.
- Build identity: `psmux 3.4.0-hud-compact-v2`.
- Top/bottom panes have zero dedicated separator rows. The upper pane's last row
  keeps its text and colors, with an underline indicating the resize boundary.
- Alt+drag resizes that boundary. Ordinary selection stays separate. Existing
  left/right separator columns remain unchanged.
- Client drawing, mouse coordinates and reported viewport dimensions use the
  same status-bar reservation. Changed compact drag dimensions reach the PTY
  while dragging, rather than waiting for mouse release.

The v2 patch ports the upstream [client deadline wait](https://github.com/psmux/psmux/commit/215a7eed4c661932285fe6948ef8e73721e7357d)
and [persistent connection wakeups](https://github.com/psmux/psmux/commit/f8c39504ed610173dfdcf2ce53e8bd074fc87bdd)
to the pinned 3.4.0 source. Local console input, incoming frames and disconnects
wake the idle client. Routes without frame notifications retain short polling.
The server wakes its writer for queued directives as well as frames and replies.
Idle state checks no longer reset the server's activity timer.

`psmux-compact.json` pins the exact executable checksum and source patch. The
plugin accepts this custom build only when the checksum matches. The executable
has only Windows system-DLL imports; no compiler runtime needs to be installed.
Fresh configurations select this bundled backend. Explicit existing backend
paths remain unchanged and can be migrated through the setup preview.

`LICENSE.psmux.txt` retains the upstream MIT license. The patch in `patches/`
applies to the pinned source commit; `build-recipe.json` records the tested
compiler, locked dependency inputs, source hashes and build commands.

Apply the single patch named by `psmux-compact.json` to the base commit in a
clean source tree. Use `git -c core.autocrlf=false apply` for the LF-based source
hashes in the recipe. Set `PSMUX_GIT_SHA` to the base commit when building an
exported source archive without Git metadata.

Run the focused checks and build the backend from the patched source directory.

```text
cargo test --locked --features hud-compact --bin psmux -- idle_wait_deadline idle_attached_wakeups hud_compact keystroke_echo_window frame_wake_escape idle_dump_floor client_read_timeout issue275 --test-threads=1
cargo build --release --locked --features hud-compact --bin psmux
```

The recorded portable GNU build additionally uses the resource compiler and
native import alias described in the recipe. Those are build inputs, not
runtime dependencies. Do not attach this compact client to an existing upstream
server; the HUD launcher creates an independent namespace and uses the same
verified binary for its server, client and control commands.

Validation scope and current limitations are recorded in
[`../docs/validation.md`](../docs/validation.md). Real Codex hook trust and the
first real session after installation remain user acceptance steps; synthetic
desktop fixtures are not a claim of model-session acceptance.
