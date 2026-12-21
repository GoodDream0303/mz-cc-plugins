# mz-cc-plugins

mzzhu2 的 Claude Code / Codex 插件仓库，两个宿主使用各自的市场清单。

```
/plugin marketplace add GoodDream0303/mz-cc-plugins
```

## 插件

| 插件 | 安装 | 说明 |
|------|------|------|
| **ai-chat-scope** | `/plugin install ai-chat-scope@mz-cc-plugins` | Windows 轻量浮窗，支持 Claude Code / Codex CLI。Codex 完整授权提示需实时服务。详见 [`ai-chat-scope/`](./ai-chat-scope)。 |
| **task-handoff** | `/plugin install task-handoff@mz-cc-plugins` | 跨会话开发任务接力：落盘交接文档、新会话恢复、任务管理。把会话状态外置成 markdown，长任务可多会话接力。详见 [`task-handoff/`](./task-handoff)。 |

## 结构

```
.claude-plugin/marketplace.json   Claude 市场清单
.agents/plugins/marketplace.json  Codex 市场清单
ai-chat-scope/                    插件：双 CLI 会话状态悬浮窗
task-handoff/                     插件：跨会话任务接力
```

## Codex HUD

[Codex HUD](codex-hud/README.md) provides a configurable native status line for
Codex CLI. Its Codex marketplace is `.agents/plugins/marketplace.json`;
it is independent of AI Chat Scope and can be used alongside it.

```powershell
codex plugin marketplace add GoodDream0303/mz-cc-plugins
codex plugin marketplace upgrade mz-cc-plugins
codex plugin add codex-hud@mz-cc-plugins
```

HUD 1.0.1 includes its compiled runtime and requires Node.js 20+ on PATH.
In a new local chat, select **Codex HUD** under `/statusline`.
See the [upgrade notes](codex-hud/README.md#upgrading-from-0x) for older PowerShell installations.
The Codex catalog also exposes task-handoff
under its existing `task-handoff@mz-cc-plugins` identity.

## AI Chat Scope 的 Codex 安装

```powershell
codex plugin add ai-chat-scope@mz-cc-plugins
```

安装后调用 `$ai-chat-scope:scope-show`；旧插件退出与改名配置兼容步骤见插件 README。
