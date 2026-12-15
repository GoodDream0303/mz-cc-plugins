# -*- coding: utf-8 -*-
"""
AI Chat Scope (tkinter 轻量版)
多会话状态悬浮监视器:
  红=需要你(等待授权/回答)
  蓝=Claude 后台会话
  绿=思考/执行中(自己busy)
  黄=待机(idle)
无边框 / 置顶 / 半透明(滚轮或滑块调) / 可拖动 / 可缩放(右下角缩放整体,右边缘单独调宽)。
数据源:~/.claude/sessions/<PID>.json 的 status / name 字段
       (status: waiting=等授权/回答 -> 红, idle -> 黄, busy/shell 等其余 -> 绿);
       ~/.claude/jobs/<id>/state.json 检测后台任务。
状态优先级:红 > 蓝 > 绿 > 黄。
窗口配置与日志放 %LOCALAPPDATA%\\ai-chat-scope\\(与 CLI、插件版本目录均无关,升级不丢)。

**安全约束:只读 Claude/Codex 会话、本地实时状态和已登记的终端标签位置；不枚举或打开其他进程。**
(早期版本用 OpenProcess/Toolhelp 查后台 shell,疑似被 EDR 拦截并连带影响 MCP/Dashboard,已彻底移除)。
用户右键某行「关闭」并确认后,一次性启动外部命令结束该会话:后台会话 `claude stop <jobId>`;
交互会话起子进程核对身份后往其控制台注入 Ctrl+C 正常退出,未退出时再经用户确认
`taskkill /F /PID <pid> /FI "IMAGENAME eq claude.exe"`。本程序(浮窗进程)仍不持有任何进程句柄。
Codex 使用独立短命 helper 查询所选会话锁的唯一进程持有者,核对身份并经确认后结束该 CLI 进程;
不归档或删除会话,不关闭共享 app-server。经授权的 SessionStart 短命 hook 另核对本次 CLI 身份;
浮窗监视不持有其他进程句柄。
设计为极低占用:after() 每秒轮询一次,无忙循环;数据无变化不重绘;无任何持续动画。
"""
import os, re, sys, json, time, ctypes, shutil, subprocess, threading, argparse
import queue
from pathlib import Path
sys.dont_write_bytecode = True
import tkinter as tk
import tkinter.font as tkfont
from tkinter import messagebox
from runtime_paths import runtime_root, claude_home, load_window_config, save_window_config
from monitor import Monitor, create_sources, row_signature, row_action, gui_rows
from win32_support import claim_single_instance, ensure_topmost
from claude_source import registry_matches

HOME = os.path.expanduser("~")
SESSIONS_DIR = str(claude_home() / "sessions")
PROJECTS_DIR = str(claude_home() / "projects")
JOBS_DIR = str(claude_home() / "jobs")
# 配置/日志放与 CLI 无关的固定目录:插件目录带版本号(升级即重置),~/.claude 又专属 Claude
RUNTIME_DIR = str(runtime_root())
CONFIG_PATH = os.path.join(RUNTIME_DIR, "config.json")
LEGACY_CONFIG_PATH = os.path.join(os.environ.get("LOCALAPPDATA") or HOME, "claude-scope", "config.json")

POLL_MS = 1000


def plugin_version():
    plugin_root = Path(__file__).resolve().parents[1]
    for host in (".codex-plugin", ".claude-plugin"):
        try:
            manifest = json.loads((plugin_root / host / "plugin.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        version = manifest.get("version") if isinstance(manifest, dict) else None
        if isinstance(version, str) and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?", version):
            return version
    return ""


VERSION = plugin_version()
WINDOW_TITLE = ("AI CHAT SCOPE " + VERSION).rstrip()
COMPACT_TITLE = ("AI·SCOPE " + VERSION).rstrip()

# 调色板(磷光)
C_KEY   = "#ff00fe"   # 透明色键(圆角与外缘透明)
C_VOID  = "#08160e"
C_BORDER= "#1f5a3c"
C_RUN   = "#45f0a0"   # 绿
C_STBY  = "#ffb347"   # 黄
C_ATTN  = "#ff5a52"   # 红
C_BG    = "#4a9eff"   # 蓝(后台任务)
C_DIM   = "#5f9c80"
C_NAME  = "#cfeede"
C_GRID  = "#10301e"

STATE_WORD = {"run": "RUN", "stby": "STBY", "attn": "ATTN", "bg": "BG"}
STATE_COLOR = {"run": C_RUN, "stby": C_STBY, "attn": C_ATTN, "bg": C_BG}

# 未缩放的基准尺寸(实际尺寸 = 基准 * scale)
HEADER_H, ROW_H, PAD = 24, 22, 8
F_BRAND, F_CH, F_STATE, F_NAME, F_BTN = 9, 7, 7, 9, 7

ERROR_LOG = os.path.join(RUNTIME_DIR, "error.log")

def log_error(prefix=""):
    import traceback
    try:
        os.makedirs(RUNTIME_DIR, exist_ok=True)
        with open(ERROR_LOG, "a", encoding="utf-8") as f:
            f.write("%s [%s]\n%s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), prefix, traceback.format_exc()))
    except Exception:
        pass


# ---------------- 鼠标坐标(自有窗口缩放用,不触碰其它进程) ----------------
class _POINT(ctypes.Structure):
    _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]

def cursor_pos():
    # 用 Win32 取绝对屏幕坐标:Tk 的 e.x_root 在无边框窗缩放时会漂移,不可靠
    p = _POINT()
    ctypes.windll.user32.GetCursorPos(ctypes.byref(p))
    return p.x, p.y


# Provider adapters keep file state out of the Tk window.
from session_types import to_gui_row


# ---------------- GUI ----------------
class Scope:
    def __init__(self, root, monitor, claude_source, config=None):
        self.root = root
        self.monitor = monitor
        self.claude_source = claude_source
        self.codex_home = next((str(source.home) for source in monitor.sources
                                if getattr(source, 'provider', None) == 'Codex'), None)
        self.cfg = config if config is not None else self.load_cfg()
        self.diagnostics = ("正在读取会话状态",)
        self.W = max(160, int(self.cfg.get("width", self.cfg.get("base_w", 340))))  # 宽度独立(像素)
        self.s = min(3.0, max(0.6, float(self.cfg.get("scale", 1.0))))              # 大小独立(字号/行高)
        self.X = int(self.cfg.get("x", 80))
        self.Y = int(self.cfg.get("y", 80))
        self.opacity = float(self.cfg.get("opacity", 0.92))
        self.pinned = bool(self.cfg.get("pinned", True))
        self.hdr = round(HEADER_H * self.s)
        self.H = round((HEADER_H + ROW_H + 8) * self.s)
        self.sessions = []
        self._sig = None
        self._clamp_pos()

        root.overrideredirect(True)
        root.config(bg=C_KEY)
        root.attributes("-topmost", self.pinned)
        root.attributes("-alpha", self.opacity)
        try:
            root.attributes("-transparentcolor", C_KEY)
        except tk.TclError:
            pass
        root.geometry("%dx%d+%d+%d" % (self.W, self.H, self.X, self.Y))

        self.cv = tk.Canvas(root, bg=C_KEY, highlightthickness=0, bd=0)
        self.cv.pack(fill="both", expand=True)

        self.f_brand = tkfont.Font(family="Consolas", weight="bold")
        self.f_ch    = tkfont.Font(family="Consolas")
        self.f_state = tkfont.Font(family="Consolas", weight="bold")
        self.f_name  = tkfont.Font(family="Microsoft YaHei UI")
        self.f_btn   = tkfont.Font(family="Consolas", weight="bold")
        self.apply_scale()

        self.pin_bbox = self.x_bbox = self.grip_bbox = (0, 0, 0, 0)
        self.op_track = None
        self._drag = None
        self.tooltip = None
        self.tooltip_label = None

        self.cv.bind("<ButtonPress-1>", self.on_press)
        self.cv.bind("<B1-Motion>", self.on_drag)
        self.cv.bind("<ButtonRelease-1>", self.on_release)
        self.cv.bind("<Motion>", self.on_motion)
        self.cv.bind("<Leave>", self.on_leave)
        self.cv.bind("<Button-3>", self.show_menu)   # 右键菜单
        root.bind("<MouseWheel>", self.on_wheel)

        self.menu = tk.Menu(root, tearoff=0, bd=0, relief="flat",
                            bg="#0c1c12", fg="#cfeede",
                            activebackground="#1f5a3c", activeforeground="#eafff5",
                            font=("Microsoft YaHei UI", 9))
        self.menu.add_command(label="置顶", command=self.toggle_pin)
        self.menu.add_command(label="重启", command=self.restart)
        self.menu.add_command(label="重置大小/位置", command=self.reset_geom)
        self.menu.add_command(label="状态说明", command=self.show_status_info)
        self.menu.add_separator()
        self.menu.add_command(label="退出", command=self.quit_app)
        self._menu_count = 0        # 行操作项及分隔线的数量
        self._kill_done = []        # 关闭线程的结果,由 poll 在主线程处理
        self._codex_done = queue.Queue()
        self._codex_pending = set()

        self.poll()

    # ---- 右键菜单 / 窗口控制 ----
    def show_menu(self, e):
        if self._menu_count:
            self.menu.delete(0, self._menu_count - 1)
            self._menu_count = 0
        i = self._get_row_at(e.x, e.y)
        if i is not None and i < len(self.sessions):
            ss = self.sessions[i]
            action = row_action(ss)
            label = ss["label"] or "(无标题)"
            if len(label) > 20:
                label = label[:20] + "…"
            if action == "close":
                self.menu.insert_command(0, label="关闭 CC%d「%s」" % (i + 1, label),
                                         command=lambda: self.kill_session(i + 1, ss))
                self._menu_count = 1
            elif action == "copy_id":
                self.menu.insert_command(0, label="关闭 Codex 会话…", command=lambda: self.close_codex_session(ss))
                self.menu.insert_command(1, label="复制 Codex 会话 ID", command=lambda: self.copy_session_id(ss))
                self._menu_count = 2
            if action is not None:
                self.menu.insert_separator(self._menu_count)
                self._menu_count += 1
        self.menu.entryconfigure(self._menu_count, label=("取消置顶" if self.pinned else "置顶"))
        try:
            self.menu.tk_popup(int(e.x_root), int(e.y_root))
        finally:
            self.menu.grab_release()

    def show_status_info(self):
        text = (
            "CC：Claude Code；CX：Codex CLI。\n"
            "红灯：需要授权或回答；绿灯：执行中；黄灯：待机；蓝灯：Claude 后台会话。\n\n"
            "SYNC：正在同步会话记录；STALE：状态暂未更新。\n\n"
            "Codex 的完整授权和同步问答提示需要连接已配置的本地实时服务。\n"
            "未配置时，仍可显示执行、待机及已识别的异步待输入状态。\n\n"
            "已信任的会话启动 hook 可识别 /clear 切换；新聊天首轮消息后更新。\n"
            "其他独立 CLI、仍执行和待输入的行继续显示。\n\n"
            "终端关闭后 Codex 进程可能仍然运行；写锁占用表示记录写入者仍在，不能证明终端仍开着。\n"
            "可右键 Codex 行选择关闭会话，核对进程后由你确认结束该 CLI；会话记录保留。\n"
            "同一 CLI 仍持有多个会话时取消关闭，避免影响其他聊天。"
        )
        if self.diagnostics:
            text += "\n\n当前提示：\n" + "\n".join(self.diagnostics)
        messagebox.showinfo("AI Chat Scope · 状态说明", text, parent=self.root)

    def kill_session(self, ch, ss):
        if row_action(ss) != "close":
            return
        if ss.get("kind") == "bg" and ss.get("job_id"):
            mode, how = "stop", "claude stop %s" % ss["job_id"]
        else:
            mode, how = "quit", "发送 Ctrl+C 正常退出(失败可选强制结束)"
        if messagebox.askyesno("AI Chat Scope", "关闭 CC%d「%s」?\n\nPID:%d\n方式:%s"
                               % (ch, ss["label"] or "(无标题)", ss["pid"], how), parent=self.root):
            threading.Thread(target=self._run_kill, args=(ss, mode), daemon=True).start()

    def _run_kill(self, ss, mode):
        """mode: stop=后台会话 claude stop;quit=交互会话注入 Ctrl+C;kill=taskkill 强杀"""
        if row_action(ss) != "close" or mode not in ("stop", "quit", "kill"):
            return
        started = ss.get("started", 0)
        job_id = ss.get("job_id") if mode == "stop" else None
        if ((mode == "stop" and not job_id)
                or not registry_matches(self.claude_source.sessions_dir, ss["pid"], ss["id"],
                                        started=started, job_id=job_id)):
            self._kill_done.append((ss, "identity", [], False,
                "会话已变化、退出或暂时无法核对，请刷新后重试。"))
            return
        pid = str(ss["pid"])
        if mode == "stop":
            cmd = [shutil.which("claude") or "claude", "stop", ss["job_id"]]
        elif mode == "quit":
            cmd = [sys.executable, os.path.abspath(__file__), "--quit-session", pid, ss["id"], str(started)]
        else:
            cmd = ["taskkill", "/F", "/PID", pid, "/FI", "IMAGENAME eq claude.exe"]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, errors="replace",
                               timeout=30, creationflags=0x08000000)   # CREATE_NO_WINDOW
            out = (r.stdout + r.stderr).strip()
            if mode == "quit":
                # 正常退出时 CLI 会删自己的会话文件;不查进程,只看文件 5 秒内是否消失
                f = os.path.join(self.claude_source.sessions_dir, pid + ".json")
                for _ in range(10):
                    if not os.path.exists(f):
                        break
                    time.sleep(0.5)
                ok = not os.path.exists(f)
                out = out or "5 秒内未退出(可能停在对话框或权限确认上)"
            else:
                # taskkill 的镜像名过滤不匹配时也返回 0,须输出里含该 PID 才算杀掉
                ok = r.returncode == 0 and (mode != "kill" or pid in out)
        except Exception as ex:
            ok, out = False, repr(ex)
        self._kill_done.append((ss, mode, cmd, ok, out))

    def _handle_kills(self):
        while self._kill_done:
            ss, mode, cmd, ok, out = self._kill_done.pop(0)
            if ok:
                self.claude_source.mark_closed(ss["pid"], ss["id"])
                self._sig = None
                continue
            if mode == "quit":
                if messagebox.askyesno("AI Chat Scope", "「%s」未能正常退出(%s)。\n\n是否强制结束?终端可能残留鼠标乱码,需关闭该终端标签。"
                                       % (ss["label"] or ss["pid"], out), parent=self.root):
                    threading.Thread(target=self._run_kill, args=(ss, "kill"), daemon=True).start()
                continue
            try:
                os.makedirs(RUNTIME_DIR, exist_ok=True)
                with open(ERROR_LOG, "a", encoding="utf-8") as f:
                    f.write("%s [kill] %s\n%s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), " ".join(cmd), out))
            except OSError:
                pass
            messagebox.showerror("AI Chat Scope", "关闭「%s」失败:\n%s" % (ss["label"] or ss["pid"], out or "(无输出)"),
                                 parent=self.root)

    def toggle_pin(self):
        self.pinned = not self.pinned
        self.root.attributes("-topmost", self.pinned)
        self.save_cfg(); self.draw()

    def copy_session_id(self, session):
        self.root.clipboard_clear()
        self.root.clipboard_append(session["id"])

    def close_codex_session(self, session):
        if row_action(session) != 'copy_id' or session['id'] in self._codex_pending:
            return
        self._codex_pending.add(session['id'])
        self._start_codex_action(dict(session), 'inspect')

    def _start_codex_action(self, session, action, identity=None):
        threading.Thread(target=self._run_codex_action, args=(session, action, identity), daemon=True).start()

    def _run_codex_action(self, session, action, identity=None):
        try:
            if action not in ('inspect', 'close') or not self.codex_home:
                raise ValueError('Codex 来源无法核对。')
            # Isolate project module lookup; import only from this installed plugin.
            program = ("import runpy,sys;sys.path.insert(0,sys.argv.pop(1));"
                       "runpy.run_module('codex_close',run_name='__main__')")
            command = [sys.executable, '-I', '-B', '-c', program, os.path.dirname(os.path.abspath(__file__)),
                       action, '--home', self.codex_home, '--session-id', session['id']]
            if action == 'close':
                command += ['--pid', str(identity['pid']), '--started', str(identity['started'])]
            result = subprocess.run(command, capture_output=True, text=True, encoding='utf-8',
                                    timeout=30, creationflags=0x08000000)
            data = json.loads(result.stdout)
            if not isinstance(data, dict) or (result.returncode != 0 and data.get('ok')):
                raise ValueError('关闭助手返回无效结果。')
        except Exception:
            data = {'ok': False, 'error': '无法完成进程核对或关闭，请刷新后重试。'}
        self._codex_done.put((session, action, data))

    def _handle_codex_actions(self):
        while True:
            try:
                session, action, data = self._codex_done.get_nowait()
            except queue.Empty:
                return
            if not data.get('ok'):
                self._codex_pending.discard(session['id'])
                messagebox.showerror('AI Chat Scope', '关闭「%s」未完成：\n%s' % (
                    session.get('label') or session['id'], data.get('error') or '身份无法核对。'), parent=self.root)
            elif action == 'inspect':
                identity = data.get('identity') or {}
                if (set(identity) != {'pid', 'started'}
                        or any(type(identity[key]) is not int or identity[key] <= 0 for key in identity)):
                    self._codex_pending.discard(session['id'])
                    messagebox.showerror('AI Chat Scope', '无法核对进程身份，已取消关闭。', parent=self.root)
                    continue
                text = ('结束「%s」所属的 Codex CLI 进程？\n\n会话 ID：%s\nPID：%d\n\n'
                        '这会强制结束该 CLI 及其中的任务，未完成工作会被中断。\n'
                        '保留会话记录，不归档、不删除；其他 CLI 和共享服务不会被关闭。'
                        % (session.get('label') or '(无标题)', session['id'], identity['pid']))
                if messagebox.askyesno('AI Chat Scope · 关闭 Codex 会话', text, parent=self.root, default='no'):
                    self._start_codex_action(session, 'close', identity)
                else:
                    self._codex_pending.discard(session['id'])
            else:
                self._codex_pending.discard(session['id'])
                # Do not hide rows: the monitor must observe actual lock release.
                self._sig = None

    def quit_app(self):
        self.save_cfg(); self.root.destroy()

    def reset_geom(self):
        self.W, self.s = 340, 1.0
        self.apply_scale()
        self.X, self.Y = 80, 80
        self._clamp_pos()
        self.root.geometry("+%d+%d" % (self.X, self.Y))
        self._sig = None; self.draw(); self.save_cfg()

    def restart(self):
        self.save_cfg()
        try:
            arguments = [value for value in sys.argv[1:] if value != "--wait-for-instance"]
            subprocess.Popen([sys.executable, "-B", os.path.abspath(__file__)] + arguments + ["--wait-for-instance"],
                             close_fds=True, creationflags=0x00000008)
        except Exception:
            log_error("restart")
            messagebox.showerror("AI Chat Scope", "无法启动新窗口，当前窗口将继续运行。", parent=self.root)
            return
        self.root.after(150, self.root.destroy)

    def apply_scale(self):
        s = self.s
        self.f_brand.configure(size=max(7, round(F_BRAND * s)))
        self.f_ch.configure(size=max(6, round(F_CH * s)))
        self.f_state.configure(size=max(6, round(F_STATE * s)))
        self.f_name.configure(size=max(7, round(F_NAME * s)))
        self.f_btn.configure(size=max(6, round(F_BTN * s)))

    def _clamp_pos(self):
        try:
            gsm = ctypes.windll.user32.GetSystemMetrics
            vx, vy, vw, vh = gsm(76), gsm(77), gsm(78), gsm(79)  # 虚拟桌面 X/Y/CX/CY
            self.X = min(max(self.X, vx), vx + vw - 80)
            self.Y = min(max(self.Y, vy), vy + vh - 40)
        except Exception:
            pass

    # ---- 配置 ----
    def load_cfg(self):
        return load_window_config(CONFIG_PATH, LEGACY_CONFIG_PATH)

    def save_cfg(self):
        try:
            config = dict(self.cfg)
            config.update({"x": self.X, "y": self.Y, "width": self.W,
                           "scale": round(self.s, 3), "opacity": round(self.opacity, 3),
                           "pinned": self.pinned})
            save_window_config(CONFIG_PATH, config)
            self.cfg.pop("codex", None)
        except (OSError, ValueError, RecursionError):
            log_error("save config")

    # ---- 轮询 ----
    def poll(self):
        try:
            self._handle_kills()
            self._handle_codex_actions()
            packet = self.monitor.latest()
            if packet is not None:
                snapshots, diagnostics = packet
                self.sessions = gui_rows(snapshots)
                self.diagnostics = diagnostics
            sessions = self.sessions
            sig = (row_signature(sessions, self.diagnostics), self.W, round(self.s, 2))
            if sig != self._sig:
                self.hide_tooltip()
                self.draw()
                self._sig = sig
            if self.pinned:
                ensure_topmost(self.root.winfo_id())
        except Exception:
            log_error("poll")   # 记录但不中断:下一轮继续
        finally:
            self.root.after(POLL_MS, self.poll)

    # ---- 绘制 ----
    def round_rect(self, x1, y1, x2, y2, r, **kw):
        pts = [x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r, x2, y2 - r, x2, y2,
               x2 - r, y2, x1 + r, y2, x1, y2, x1, y2 - r, x1, y1 + r, x1, y1]
        return self.cv.create_polygon(pts, smooth=True, **kw)

    def draw_led(self, cx, cy, color, s):
        r1, r2 = max(5, round(7 * s)), max(3, round(4 * s))
        self.cv.create_oval(cx - r1, cy - r1, cx + r1, cy + r1, fill=color, outline="", stipple="gray25")
        self.cv.create_oval(cx - r2, cy - r2, cx + r2, cy + r2, fill=color, outline="")

    def fit_text(self, text, maxpx):
        if maxpx <= 0:
            return ""
        if self.f_name.measure(text) <= maxpx:
            return text
        if self.f_name.measure("…") > maxpx:
            return ""
        low, high = 0, len(text)
        while low < high:
            middle = (low + high + 1) // 2
            if self.f_name.measure(text[:middle] + "…") <= maxpx:
                low = middle
            else:
                high = middle - 1
        return text[:low] + "…"

    def draw(self):
        s = self.s
        hdr = self.hdr = max(16, round(HEADER_H * s))
        row = max(14, round(ROW_H * s))
        pad = max(4, round(PAD * s))
        sp = round(8 * s)
        n = max(1, len(self.sessions))
        self.W = max(160, self.W)        # 宽度独立于缩放
        footer = max(14, round(16 * s)) if self.diagnostics else 0
        self.H = hdr + n * row + sp + footer
        W, H = self.W, self.H
        self.root.geometry("%dx%d" % (W, H))
        cv = self.cv
        cv.delete("all")

        self.round_rect(1, 1, W - 1, H - 1, max(6, round(11 * s)), fill=C_VOID, outline=C_BORDER, width=1)

        step = max(14, round(22 * s))
        for gx in range(step, W, step):
            cv.create_line(gx, hdr, gx, H - 4, fill=C_GRID)
        for gy in range(hdr + step // 2, H - 4, step):
            cv.create_line(6, gy, W - 6, gy, fill=C_GRID)

        cy0 = hdr // 2
        pin_r = W - pad - round(26 * s)
        pl, pr = pin_r - round(24 * s), pin_r + round(6 * s)
        rd = max(2, round(3 * s))
        brand = WINDOW_TITLE if W >= round(270 * s) else COMPACT_TITLE
        brand_right = pad
        for text in (brand, COMPACT_TITLE, VERSION):
            bx = pad + self.f_brand.measure(text) + round(8 * s)
            if text and bx + rd < pl:
                cv.create_text(pad, cy0, anchor="w", text=text, fill=C_RUN, font=self.f_brand)
                cv.create_oval(bx - rd, cy0 - rd, bx + rd, cy0 + rd, fill=C_RUN, outline="")
                brand_right = bx + rd
                break

        # 退出 ✕
        xc = W - pad - round(4 * s)
        self.x_bbox = (xc - round(9 * s), 0, xc + round(9 * s), hdr)
        cv.create_text(xc, cy0, anchor="e", text="✕", fill=C_DIM, font=self.f_btn)
        # PIN
        self.pin_bbox = (pl, 2, pr, hdr - 2)
        if self.pinned:
            self.round_rect(pl, 4, pr, hdr - 4, max(3, round(4 * s)), fill=C_RUN, outline="")
            cv.create_text((pl + pr) // 2, cy0, text="PIN", fill=C_VOID, font=self.f_btn)
        else:
            self.round_rect(pl, 4, pr, hdr - 4, max(3, round(4 * s)), fill="", outline=C_BORDER)
            cv.create_text((pl + pr) // 2, cy0, text="PIN", fill=C_DIM, font=self.f_btn)

        # 透明度滑块
        self.op_track = None
        tx2 = pl - round(12 * s)
        tx1 = tx2 - round(44 * s)
        if W >= round(250 * s) and tx1 >= brand_right + round(8 * s):
            cv.create_line(tx1, cy0, tx2, cy0, fill=C_DIM)
            kx = tx1 + (self.opacity - 0.2) / 0.8 * (tx2 - tx1)
            kr = max(3, round(4 * s))
            cv.create_oval(kx - kr, cy0 - kr, kx + kr, cy0 + kr, fill=C_RUN, outline="")
            self.op_track = (tx1, tx2)

        cv.create_line(6, hdr, W - 6, hdr, fill=C_BORDER)
        self.diag_bbox = None
        if footer:
            self.diag_bbox = (0, H - footer - sp, W, H)
            cv.create_text(pad, H - sp - footer // 2, anchor="w",
                           text=self.fit_text("；".join(self.diagnostics), W - 2 * pad),
                           fill=C_DIM, font=self.f_ch)

        if not self.sessions:
            cv.create_text(W // 2, hdr + row // 2, text="— 无活动会话 —", fill=C_DIM, font=self.f_ch)
            self.grip_bbox = (W - round(16 * s), H - round(16 * s), W, H)
            self._draw_grip(W, H, s)
            self._present()
            return

        name_x = pad + round(38 * s)
        name_max = (W - pad - round(40 * s) - round(6 * s)) - name_x
        led_x = pad + round(26 * s)
        self.row_bboxes = []  # 记录每行的区域,用于悬停检测
        for i, ss in enumerate(self.sessions):
            cy = hdr + row * i + row // 2
            col = STATE_COLOR[ss["state"]]
            badge = "CC" if ss["provider"] == "claude" else "CX"
            badge_color = C_STBY if ss["provider"] == "claude" else C_BG
            cv.create_text(pad, cy, anchor="w", text="%s%d" % (badge, i + 1), fill=badge_color, font=self.f_ch)
            self.draw_led(led_x, cy, col, s)
            label = self.fit_text(ss["label"] or "(无标题)", name_max)
            nm = C_NAME if ss["state"] != "stby" else "#9ec4b3"
            cv.create_text(name_x, cy, anchor="w", text=label, fill=nm, font=self.f_name)
            word = "SYNC" if ss.get("freshness") == "syncing" else "STALE" if ss.get("freshness") == "stale" else STATE_WORD[ss["state"]]
            cv.create_text(W - pad, cy, anchor="e", text=word, fill=col, font=self.f_state)
            # 记录行区域
            y1 = hdr + row * i
            y2 = y1 + row
            self.row_bboxes.append((0, y1, W, y2, i))

        self.grip_bbox = (W - round(16 * s), H - round(16 * s), W, H)
        self._draw_grip(W, H, s)
        self._present()

    def _draw_grip(self, W, H, s):
        gx, gy = W - round(4 * s), H - round(4 * s)
        for off in (0, round(4 * s), round(8 * s)):
            self.cv.create_line(gx - off, gy, gx, gy - off, fill=C_DIM)

    def _present(self):
        # 强制分层窗重新合成:修复 -transparentcolor 窗"内容变了不点不刷新"的毛病
        if getattr(self, "_presenting", False):   # 防重入,避免 update_idletasks 嵌套触发 Tcl panic
            return
        self._presenting = True
        try:
            self.root.update_idletasks()
            u = ctypes.windll.user32
            hwnd = u.GetAncestor(self.root.winfo_id(), 2) or self.root.winfo_id()
            u.RedrawWindow(hwnd, None, None, 0x0185)
        except Exception:
            pass
        finally:
            self._presenting = False

    # ---- 交互 ----
    def _in(self, bbox, x, y):
        return bbox[0] <= x <= bbox[2] and bbox[1] <= y <= bbox[3]

    def _in_track(self, x, y):
        if not self.op_track:
            return False
        tx1, tx2 = self.op_track
        return tx1 - 7 <= x <= tx2 + 7 and 0 <= y <= self.hdr

    def _zone(self, x, y):
        # 右下角=自由缩放(宽+大小);右边缘=只调宽;下边缘=只调大小
        corner = max(16, round(16 * self.s))
        edge = max(8, round(8 * self.s))
        if x >= self.W - corner and y >= self.H - corner:
            return "size"
        if x >= self.W - edge and y > self.hdr:
            return "width"
        if y >= self.H - edge:
            return "vsize"
        return None

    def _get_row_at(self, x, y):
        """返回鼠标下的行索引,无则 None"""
        if not hasattr(self, 'row_bboxes'):
            return None
        for x1, y1, x2, y2, idx in self.row_bboxes:
            if x1 <= x <= x2 and y1 <= y <= y2:
                return idx
        return None

    def show_tooltip(self, x, y, text):
        """在鼠标位置显示 tooltip(内容不变时只移动,不重建窗口)"""
        if not text:
            self.hide_tooltip()
            return
        if not self.tooltip or self.tooltip_label.cget("text") != text:
            self.hide_tooltip()
            self.tooltip = tk.Toplevel(self.root)
            self.tooltip.overrideredirect(True)
            self.tooltip.attributes("-topmost", True)
            try:
                self.tooltip.attributes("-transparentcolor", C_KEY)
            except tk.TclError:
                pass
            self.tooltip_label = tk.Label(self.tooltip, text=text,
                                          bg="#1a2f22", fg="#cfeede",
                                          font=("Microsoft YaHei UI", 8),
                                          bd=1, relief="solid", padx=6, pady=3, wraplength=420, justify="left")
            self.tooltip_label.pack()
        # 定位到鼠标右下方
        cx, cy = cursor_pos()
        self.tooltip.geometry("+%d+%d" % (cx + 12, cy + 12))

    def hide_tooltip(self):
        """隐藏 tooltip"""
        if self.tooltip:
            try:
                self.tooltip.destroy()
            except Exception:
                pass
            self.tooltip = None
            self.tooltip_label = None

    def on_motion(self, e):
        z = self._zone(e.x, e.y)
        if z == "size":
            self.cv.config(cursor="size_nw_se")
        elif z == "width":
            self.cv.config(cursor="size_we")
        elif z == "vsize":
            self.cv.config(cursor="size_ns")
        elif self._in_track(e.x, e.y) or self._in(self.pin_bbox, e.x, e.y) or self._in(self.x_bbox, e.x, e.y):
            self.cv.config(cursor="hand2")
            self.hide_tooltip()
        else:
            self.cv.config(cursor="fleur")
            # 检测是否悬停在某一行上
            row_idx = self._get_row_at(e.x, e.y)
            if row_idx is not None and row_idx < len(self.sessions):
                ss = self.sessions[row_idx]
                tip_text = "%s\n%s\n会话 ID: %s\n状态: %s\n目录: %s" % (
                    "Claude Code" if ss["provider"] == "claude" else "Codex CLI",
                    ss["label"], ss["id"], ss.get("state_detail", ""), ss.get("cwd", "")[:512])
                if ss["state"] == "bg" and ss.get("bg_info"):
                    bg = ss["bg_info"]
                    tip_text += "\n后台任务: %s\n状态: %s" % (bg.get("name", "(无名称)"), bg.get("state", "未知"))
                    if bg.get("tempo"):
                        tip_text += "\n节奏: %s" % bg["tempo"]
                if ss.get("freshness") != "fresh":
                    tip_text += "\n状态正在同步或暂未更新"
                if ss["provider"] == "codex" and "authorization" not in ss.get("capabilities", ()):
                    tip_text += "\n授权提示未启用"
                self.show_tooltip(e.x, e.y, tip_text)
            elif self.diag_bbox and self._in(self.diag_bbox, e.x, e.y):
                self.show_tooltip(e.x, e.y, "\n".join(self.diagnostics))
            else:
                self.hide_tooltip()

    def on_leave(self, e):
        """鼠标离开窗口时隐藏 tooltip"""
        self.hide_tooltip()

    def on_press(self, e):
        if self._in(self.x_bbox, e.x, e.y):
            self.quit_app(); return
        if self._in(self.pin_bbox, e.x, e.y):
            self.toggle_pin(); return
        if self._in_track(e.x, e.y):
            mode = "opacity"
        else:
            mode = self._zone(e.x, e.y) or "move"
        cx, cy = cursor_pos()
        self._drag = {"mode": mode, "cx": cx, "cy": cy,
                      "ox": self.root.winfo_x(), "oy": self.root.winfo_y(),
                      "w": self.W, "s": self.s}
        if mode == "opacity":
            self.set_opacity_from_x(e.x)

    def on_drag(self, e):
        d = self._drag
        if not d:
            return
        m = d["mode"]
        if m == "opacity":
            self.set_opacity_from_x(e.x)
            return
        cx, cy = cursor_pos()
        dx, dy = cx - d["cx"], cy - d["cy"]
        if m == "move":
            self.X, self.Y = d["ox"] + dx, d["oy"] + dy
            self.root.geometry("+%d+%d" % (self.X, self.Y))
        else:
            if m in ("size", "width"):
                self.W = max(160, round(d["w"] + dx))
            if m in ("size", "vsize"):
                self.s = min(3.0, max(0.6, round(d["s"] + dy / 200.0, 3)))
                self.apply_scale()
            self._sig = None; self.draw()

    def on_release(self, e):
        if self._drag:
            self._drag = None
            self.save_cfg()   # 拖动结束后持久化位置/宽度/缩放

    def set_opacity_from_x(self, x):
        if not self.op_track:
            return
        tx1, tx2 = self.op_track
        frac = max(0.0, min(1.0, (x - tx1) / max(1, tx2 - tx1)))
        self.opacity = round(0.2 + frac * 0.8, 2)
        self.root.attributes("-alpha", self.opacity)
        self._sig = None; self.draw()

    def on_wheel(self, e):
        self.opacity = max(0.2, min(1.0, round(self.opacity + (0.04 if e.delta > 0 else -0.04), 2)))
        self.root.attributes("-alpha", self.opacity)
        self._sig = None; self.draw(); self.save_cfg()


def configure_winapi():
    # 仅声明自有窗口/光标相关的 user32 调用类型(不碰任何其它进程)
    from ctypes import wintypes as wt
    u = ctypes.windll.user32
    u.GetCursorPos.argtypes = [ctypes.POINTER(_POINT)]
    u.GetSystemMetrics.argtypes = [ctypes.c_int]
    u.GetSystemMetrics.restype = ctypes.c_int
    u.GetAncestor.restype = wt.HWND
    u.GetAncestor.argtypes = [wt.HWND, wt.UINT]
    u.RedrawWindow.argtypes = [wt.HWND, ctypes.c_void_p, wt.HANDLE, wt.UINT]


def quit_session_main(pid, session_id, started):
    """挂到该交互会话的控制台,最多注入 3 次 Ctrl+C 按键,让 Claude Code
    正常退出并恢复终端(直接发 CTRL_C_EVENT 信号它不理;taskkill 强杀会留下鼠标跟踪等终端模式)。
    独立子进程执行:挂接期间若该控制台被关,不会连带浮窗。"""
    from ctypes import wintypes as wt
    k = ctypes.windll.kernel32
    k.AttachConsole.argtypes = [wt.DWORD]
    k.CreateFileW.restype = wt.HANDLE
    k.CreateFileW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, wt.LPVOID, wt.DWORD, wt.DWORD, wt.HANDLE]
    k.CloseHandle.argtypes = [wt.HANDLE]

    class KEY(ctypes.Structure):
        _fields_ = [("bKeyDown", wt.BOOL), ("wRepeatCount", wt.WORD), ("wVirtualKeyCode", wt.WORD),
                    ("wVirtualScanCode", wt.WORD), ("uChar", wt.WCHAR), ("dwControlKeyState", wt.DWORD)]

    class REC(ctypes.Structure):   # INPUT_RECORD,只用 KEY_EVENT
        _fields_ = [("EventType", wt.WORD), ("_pad", wt.WORD), ("Event", KEY)]

    k.WriteConsoleInputW.argtypes = [wt.HANDLE, ctypes.POINTER(REC), wt.DWORD, ctypes.POINTER(wt.DWORD)]

    k.FreeConsole()
    if not k.AttachConsole(pid):
        return 1
    k.SetConsoleCtrlHandler(None, True)
    h = k.CreateFileW("CONIN$", 0xC0000000, 3, None, 3, 0, None)   # 读写、共享读写、OPEN_EXISTING
    if not h or h == ctypes.c_void_p(-1).value:
        return 1
    recs = (REC * 2)()
    for i, down in enumerate((1, 0)):
        recs[i].EventType = 1                                     # KEY_EVENT
        recs[i].Event = KEY(down, 1, 0x43, 0x2E, "\x03", 0x0008)  # 'C' + LEFT_CTRL_PRESSED
    n = wt.DWORD()
    for _ in range(3):   # 第 1 次清空输入/中断任务,后 2 次连按退出
        if not registry_matches(SESSIONS_DIR, pid, session_id, started=started):
            break
        k.WriteConsoleInputW(h, recs, 2, ctypes.byref(n))
        time.sleep(0.3)
    k.CloseHandle(h)
    k.FreeConsole()
    return 0


def main():
    parser = argparse.ArgumentParser(description="AI Chat Scope")
    parser.add_argument("--wait-for-instance", action="store_true")
    parser.add_argument("--codex-endpoint")
    parser.add_argument("--codex-token-file")
    args = parser.parse_args()
    if bool(args.codex_endpoint) != bool(args.codex_token_file):
        parser.error("--codex-endpoint and --codex-token-file must be supplied together")
    guard = claim_single_instance()
    if guard is None and args.wait_for_instance:
        deadline = time.monotonic() + 4
        while guard is None and time.monotonic() < deadline:
            time.sleep(.05)
            guard = claim_single_instance()
    if guard is None:
        return 0
    os.makedirs(RUNTIME_DIR, exist_ok=True)
    fault_log = None
    try:
        import faulthandler
        fault_log = open(os.path.join(RUNTIME_DIR, "fault.log"), "a", buffering=1)
        faulthandler.enable(file=fault_log)
    except Exception:
        pass
    try:
        configure_winapi()
    except Exception:
        log_error("winapi")
    sys.excepthook = lambda *a: log_error("excepthook")
    config = load_window_config(CONFIG_PATH, LEGACY_CONFIG_PATH)
    if args.codex_endpoint:
        config["codex"] = {"endpoint": args.codex_endpoint, "token_file": args.codex_token_file}
    sources = create_sources(config)
    if not args.codex_endpoint:
        # Geometry changes must preserve any live settings edited since launch.
        config.pop("codex", None)
    monitor = Monitor(sources)
    try:
        root = tk.Tk()
        root.report_callback_exception = lambda *a: log_error("tk-callback")
        root.title(WINDOW_TITLE)
        monitor.start()
        Scope(root, monitor, sources[0], config)
        launch_id = os.environ.pop('AI_CHAT_SCOPE_LAUNCH_ID', '')
        if re.fullmatch(r'\.startup-[a-zA-Z0-9_-]+', launch_id):
            try:
                (Path(RUNTIME_DIR) / launch_id / 'ready').touch(exist_ok=False)
            except OSError:
                log_error('startup acknowledgment')
        root.mainloop()
    finally:
        monitor.stop()
        guard.close()
        if fault_log is not None:
            faulthandler.disable()
            fault_log.close()
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 5 and sys.argv[1] == "--quit-session":
        sys.exit(quit_session_main(int(sys.argv[2]), sys.argv[3], float(sys.argv[4])))
    main()
