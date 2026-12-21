"""Optional read-only checks for doctor. Never print profile or process contents."""
import json
import os
from pathlib import Path

home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")


def selection():
    try:
        import tomllib
    except ImportError:
        return {"selected": None, "selectionError": "Python 3.11+ required for TOML"}
    try:
        settings = tomllib.loads((home / "config.toml").read_text(encoding="utf-8-sig"))
        provider = settings.get("tui", {}).get("status_line_provider", {})
        return {"selected": provider.get("server") == "mz-codex-hud" and provider.get("tool") == "statusline"}
    except FileNotFoundError:
        return {"selected": False}
    except (OSError, ValueError, AttributeError):
        return {"selected": None, "selectionError": "Could not read saved status line selection"}


def runtime():
    try:
        import psutil
    except ImportError:
        return {"runningVersions": None, "runtimeError": "psutil unavailable"}
    try:
        host = next((p for p in psutil.Process().parents() if p.name().lower() in ("codex.exe", "codex")), None)
        if not host:
            return {"runningVersions": None, "runtimeError": "No parent Codex process"}
        root = (home / "plugins/cache/mz-cc-plugins/codex-hud").resolve()
        versions = []
        for child in host.children():
            if child.name().lower() not in ("node.exe", "node") or child.create_time() < host.create_time():
                continue
            args = child.cmdline()
            if len(args) < 2 or Path(args[1]).name != "statusline-server.js":
                continue
            entry = (Path(child.cwd()) / args[1]).resolve()
            package = entry.parent.parent
            if package.parent != root or entry != package / "dist/statusline-server.js":
                continue
            if child.is_running() and child.ppid() == host.pid:
                versions.append(package.name)
        return {"runningVersions": sorted(versions)}
    except (psutil.Error, OSError, ValueError):
        return {"runningVersions": None, "runtimeError": "Could not verify provider processes"}


print(json.dumps({**selection(), **runtime()}))
