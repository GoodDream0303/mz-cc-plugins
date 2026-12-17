# Configuration compatibility

The native footer is selected through `/statusline`. Its Context field defaults to a bar with the used percentage. Reasoning effort defaults on. The pane's model, project and session-name fields default off. Exact-host automatic opening requires the one-time PowerShell entry and a configured portable psmux backend. The source bootstrap opens a waiting HUD; native SessionStart binds main-conversation data. Existing intentional false startup settings are preserved.

The HUD stays bound to the main conversation while using `/side`. Persistent TUI
side chats (`thread_source=tui_side_chat`) are excluded from both SessionStart
binding and manual `start`, even though they share the main conversation's CLI host.

`display.showProgress` adds progress for the bound main conversation. While working
it prefers explicit public `commentary`, then this turn's plan step or safe tool
activity, with an elapsed-turn clock. Old progress is cleared at lifecycle and
history boundaries; terminal states show Idle/Interrupted. The reader retains
only normalized public text of at most 4096 terminal cells in memory. Long text
wraps to terminal width and participates in paging and dynamic-height fitting.
Reasoning,
user text and final answers are excluded. `colors.progress` controls its active
foreground. Existing explicit false settings and ordering remain respected.

The 0.8.0 process-observation update ships a checksum-verified win32-x64 C
helper alongside the existing native backend. It needs Windows system libraries,
not .NET, a compiler, an installed service or a PowerShell daemon. Each viewer owns
its observer; exact process handles detect source exit and fresh native snapshots
serve actual resize checks. Initial full ancestry/source proof still uses the
existing host path. Native and older WMI birth times compare at microsecond
precision; existing configuration and registration formats are retained.

Native observation failure keeps the HUD and telemetry visible, suspends automatic
height changes and retries after five seconds. It does not fall back to recurring
PowerShell/WMI queries. A confirmed source exit still closes only its own display.
Git, identity and physical-height work are scheduled independently of telemetry
painting; file notifications retain their integrity reconciliation. Fixed sizing,
manual resizing, q and Ctrl+C behavior remain supported. During a verified source's
pending height assessment/growth, paging is deferred until actual capacity is known;
confirmed caps and query failures restore the pager. Fresh complete physical scope
and process facts remain mandatory before any automatic resize.

| Key | Default | Availability |
|---|---|---|
| language | "en" | Supported |
| lineLayout | "expanded" | Supported |
| showSeparators | false | Supported |
| pathLevels | 1 | Supported |
| maxWidth | 0 | Supported |
| forceMaxWidth | false | Reserved: rendering always respects the actual viewport width |
| elementOrder | ["project","addedDirs","context","usage","promptCache","memory","environment","tools","skills","mcp","agents","todos","sessionTime"] | Supported |
| projectLineOrder | [] | Supported |
| display.mergeGroups | [["context","usage"]] | Supported |
| display.rightAlign | [] | Supported |
| gitStatus.enabled | true | Supported |
| gitStatus.showDirty | false | Supported |
| gitStatus.showAheadBehind | false | Supported |
| gitStatus.showFileStats | false | Supported |
| gitStatus.branchOverflow | "truncate" | Supported |
| gitStatus.pushWarningThreshold | 0 | Supported |
| gitStatus.pushCriticalThreshold | 0 | Supported |
| display.showModel | false | Supported |
| display.showProject | false | Supported |
| display.showAddedDirs | false | Additional work directories are not reported |
| display.showContextBar | true | Supported |
| display.showConfigCounts | false | Loaded configuration counts are not reported |
| display.showCost | false | Authoritative billing data is unavailable |
| display.showRoutedCost | false | Authoritative billing data is unavailable |
| display.showDailyCost | false | Authoritative billing data is unavailable |
| display.showDuration | false | Supported |
| display.showSpeed | false | Reliable generation-only duration is unavailable |
| display.showTokenBreakdown | false | Last request usage |
| nativeLayout.last | "icon" | Native request format |
| nativeLayout.session | "icon" | Native cumulative format |
| display.showUsage | true | Supported |
| display.showFiveHourUsage | false | Supported |
| display.showSevenDayUsage | true | Supported |
| display.usageBarEnabled | true | Supported |
| display.showResetLabel | true | Supported |
| display.usageCompact | false | Supported |
| display.showModelScopedUsage | false | Per-model quota data is unavailable |
| display.showTools | true | Supported |
| display.showProgress | true | Public commentary, current-turn plan or safe activity |
| display.showSkills | false | Codex does not expose reliable active-Skill events |
| display.showAgents | true | Supported |
| display.showTodos | true | Supported |
| display.showSessionName | false | Supported |
| display.showAuth | false | Supported |
| display.showAuthUser | false | Authentication credentials are not read |
| display.showCodexVersion | false | Supported |
| display.showEffortLevel | true | Supported |
| display.showMemoryUsage | false | Other-process memory inspection is not supported |
| display.showPromptCache | false | Codex does not expose authoritative cache expiry |
| display.showSessionTokens | true | Supported |
| display.showOutputStyle | false | Claude-specific setting |
| display.showSessionStartDate | false | Supported |
| display.showLastResponseAt | false | Supported |
| display.showCompactions | false | Supported |
| display.showProvider | false | Supported |
| display.showClockSeconds | false | Supported |
| display.showAdvisor | false | Claude-specific feature |
| display.contextValue | "percent" | Supported |
| display.usageValue | "percent" | Supported |
| display.effortFormat | "full" | Supported |
| display.modelFormat | "full" | Supported |
| display.timeFormat | "relative" | Supported |
| display.hourCycle | "auto" | Supported |
| display.customLinePosition | "last" | Supported |
| display.addedDirsLayout | "inline" | Supported |
| display.toolNameMaxLength | 0 | Supported |
| display.toolsMaxVisible | 4 | Supported |
| display.authUserLength | 8 | Supported |
| display.contextWarningThreshold | 70 | Supported |
| display.contextCriticalThreshold | 85 | Supported |
| display.usageThreshold | 0 | Supported |
| display.sevenDayThreshold | 80 | Supported |
| display.environmentThreshold | 0 | Supported |
| display.modelOverride | "" | Supported |
| display.providerName | "" | Supported |
| display.customLine | "" | Supported |
| display.advisorOverride | "" | Claude-specific feature |
| display.externalUsagePath | "" | Preserved only; external path I/O is disabled |
| display.externalUsageWritePath | "" | Preserved only; external path I/O is disabled |
| colors.context | "green" | Supported |
| colors.usage | "brightBlue" | Supported |
| colors.warning | "yellow" | Supported |
| colors.usageWarning | "brightMagenta" | Supported |
| colors.critical | "red" | Supported |
| colors.model | "cyan" | Supported |
| colors.project | "yellow" | Supported |
| colors.git | "magenta" | Supported |
| colors.gitBranch | "cyan" | Supported |
| colors.label | "dim" | Supported |
| colors.heading | "#bac2ce" | Current, Recent, Agents and Todo heading foreground |
| colors.custom | 208 | Supported |
| colors.progress | "#89e3bd" | Active Progress row foreground |
| colors.barFilled | "█" | Supported |
| colors.barEmpty | "░" | Supported |
| terminal.paneSize | 0.3 | Supported |
| terminal.dynamicHeight | true | Supported |
| terminal.refreshMs | 1000 | Supported |
| terminal.margin | 6 | Supported |
| startup.enabled | false | Legacy preference; inherited only when host.autoStart is inherit |
| startup.window | "last" | Legacy value preserved; never used to route a real HUD |
| host.psmuxPath | "" | Absolute path to verified portable psmux 3.4.0 build 20aa1d7 |
| host.autoStart | "disabled" | inherit / enabled / disabled; explicit 0.4 override keeps legacy startup paused |

Unknown imported fields are retained without executing behavior. Legacy showSessionId is ignored. Claude-only billing/cache/Advisor/output-style values remain unavailable. Legacy MCP display/runtime settings are ignored; dedicated MCP presentation and live connection queries have been removed.
