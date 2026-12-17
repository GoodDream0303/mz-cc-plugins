import { defaultConfig, get } from './config.js';
import { displayWidth, sanitize, truncate } from './terminal-text.js';
import { toolCategory } from './tool-details.js';
import { commandOperation } from './command-details.js';
function label(value, width) {
    if (typeof value !== 'string')
        return '';
    const clean = sanitize(value).replace(/[\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '').trim();
    // Bound bytes as well as terminal cells, including pathological combining sequences.
    return truncate(Array.from(clean).slice(0, 128).join(''), width);
}
function valid(n) { return typeof n === 'number' && Number.isFinite(n) && n >= 0; }
function count(n) {
    if (!valid(n))
        return '—';
    return n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);
}
function translate(config) {
    const lang = get(config, 'language');
    return (en, zh, tw = zh) => lang === 'en' ? en : lang === 'zh-Hant' ? tw : zh;
}
// Native UI supports theme/ANSI names and RGB, but no indexed colors.
function nativeColor(color) {
    if (typeof color === 'string') {
        if (color === 'dim')
            return 'status-metadata';
        if (color === 'brightBlue')
            return '#599fff';
        if (color === 'brightMagenta')
            return '#ff55ff';
        return color;
    }
    if (color < 16)
        return '#' + ['000000', '800000', '008000', '808000', '000080', '800080', '008080', 'c0c0c0', '808080', 'ff0000', '00ff00', 'ffff00', '0000ff', 'ff00ff', '00ffff', 'ffffff'][color];
    const ramp = [0, 95, 135, 175, 215, 255], index = color - 16;
    const rgb = color >= 232 ? Array(3).fill(8 + (color - 232) * 10) : [ramp[Math.floor(index / 36)], ramp[Math.floor(index / 6) % 6], ramp[index % 6]];
    return '#' + rgb.map(n => n.toString(16).padStart(2, '0')).join('');
}
function bar(config, value, compact) {
    const glyph = (key, fallback) => {
        const v = label(get(config, 'colors.' + key), 2);
        return v.length <= 4 && displayWidth(v) === 1 ? v : fallback;
    };
    const size = compact ? 4 : 8, n = Math.round(Math.max(0, Math.min(100, value)) * size / 100);
    return glyph('barFilled', '█').repeat(n) + glyph('barEmpty', '░').repeat(size - n);
}
function quota(window, now, config, compact, t) {
    const minutes = window.window_minutes, used = window.used_percent;
    if (!valid(minutes) || !minutes || !valid(used))
        return;
    const pref = (key) => get(config, 'display.' + key);
    if (minutes === 300 && !pref('showFiveHourUsage') || minutes === 10080 && !pref('showSevenDayUsage'))
        return;
    if (used < pref(minutes >= 10080 ? 'sevenDayThreshold' : 'usageThreshold'))
        return;
    const period = minutes % 1440 === 0 ? minutes / 1440 + 'd' : minutes % 60 === 0 ? minutes / 60 + 'h' : minutes + 'm';
    const left = pref('usageValue') === 'remaining', value = left ? Math.max(0, 100 - used) : used;
    const graph = pref('usageBarEnabled') && !pref('usageCompact') ? ' ' + bar(config, value, compact) : '';
    const usage = period + ' ' + Number(value.toFixed(1)) + '%' + (left ? t(' left', '剩余', '剩餘') : '') + graph;
    const at = window.resets_at;
    const reset = valid(at) ? at * 1000 <= now ? t('pending', '待刷新') : formatTime(at * 1000, now, config) : '';
    return { usage, reset: reset ? period + ' ' + reset : '', tone: used >= 90 ? 'critical' : used >= 70 ? 'usageWarning' : 'usage' };
}
function formatTime(at, now, config) {
    const t = translate(config), delta = Math.round(Math.abs(at - now) / 60000);
    const relative = (delta >= 1440 ? Math.floor(delta / 1440) + 'd ' + Math.floor(delta % 1440 / 60) + 'h' :
        (delta >= 60 ? Math.floor(delta / 60) + 'h ' : '') + delta % 60 + 'm') + (at < now ? t(' ago', '前') : '');
    const format = get(config, 'display.timeFormat');
    if (format === 'relative' || format === 'elapsed')
        return relative;
    if (!Number.isFinite(new Date(at).getTime()))
        return '—';
    const cycle = get(config, 'display.hourCycle');
    const absolute = new Date(at).toLocaleString(get(config, 'language'), { hourCycle: cycle === 'auto' ? undefined : cycle,
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: get(config, 'display.showClockSeconds') ? '2-digit' : undefined });
    return format === 'absolute' ? absolute : relative + ' / ' + absolute;
}
export function isActive(thread) {
    return ['working', 'thinking', 'waiting'].includes(thread?.agent?.state ?? '');
}
function toolLabel(tool, t) {
    if (/(^|\.)mcp__/.test(tool.name))
        return 'MCP';
    if (tool.action) {
        const op = commandOperation(tool.action);
        if (op !== 'other') {
            const names = { read: t('read', '读取', '讀取'), search: t('search', '搜索', '搜尋'), list: t('list', '列举', '列舉'), write: t('write', '修改'),
                copy: t('copy', '复制', '複製'), move: t('move', '移动', '移動'), delete: t('delete', '删除', '刪除'), archive: t('archive', '归档', '歸檔'),
                build: t('build', '构建', '建置'), test: t('test', '测试', '測試'), check: t('check', '校验', '校驗'), benchmark: t('benchmark', '性能测试', '效能測試'),
                install: t('install', '安装', '安裝'), environment: t('environment', '环境', '環境'), process: t('process', '进程', '程序'), network: t('network', '网络', '網路'), wait: t('wait', '等待'), git: 'Git' };
            return names[op];
        }
    }
    if (tool.name.split('.').at(-1) === 'update_plan')
        return t('plan', '计划', '計畫');
    const category = toolCategory(tool.name);
    return category === 'command' ? t('command', '命令') : category === 'script' ? t('script', '脚本', '腳本') : t('tool', '工具');
}
function activity(snapshot, active, now, config, compact) {
    const { agents, todos, turnStartedAt } = snapshot;
    const t = translate(config), on = (key) => get(config, 'display.' + key);
    const fields = [];
    const tools = snapshot.tools.filter(tool => {
        if (turnStartedAt !== undefined && tool.startedAt !== undefined && tool.startedAt < turnStartedAt)
            return false;
        return tool.status === 'running' ? active : tool.finishedAt !== undefined && now - tool.finishedAt >= 0 && now - tool.finishedAt <= 60000;
    });
    const progress = active && on('showProgress') ? label(snapshot.progress?.message || snapshot.progress?.step, compact ? 20 : 36) : '';
    if (progress)
        fields.push({ value: progress, tone: 'progress' });
    if (on('showTools') && tools.length) {
        const running = tools.filter(x => x.status === 'running');
        const failed = tools.filter(x => x.status === 'failed');
        const current = running.at(-1) ?? failed.at(-1) ?? tools.at(-1);
        const status = { running: '◐', failed: '✗', cancelled: '⊘', done: '✓' }[current.status];
        const value = t('Tools', '工具') + ' ' + running.length + '/' + tools.length + ' ' + status + ' ' + toolLabel(current, t) + (failed.length ? ' !' + failed.length : '');
        fields.push({ value, tone: failed.length ? 'critical' : running.length ? 'active' : 'inactive' });
    }
    if (on('showAgents') && agents.length) {
        const live = agents.filter(a => a.status === 'running' || a.status === 'starting').length;
        const failed = agents.filter(a => a.status === 'failed').length;
        fields.push({ value: t('Agents', '子代理') + ' ' + live + '/' + agents.length + (failed ? ' !' + failed : ''), tone: failed ? 'critical' : live ? 'active' : 'inactive' });
    }
    if (on('showTodos') && todos.length)
        fields.push({ value: t('Tasks', '待办', '待辦') + ' ' + todos.filter(x => x.status === 'completed').length + '/' + todos.length, tone: 'heading' });
    return fields;
}
function line(fields, config, color, compact) {
    const children = [];
    let remaining = get(config, 'maxWidth') || Infinity;
    const separator = compact ? ' · ' : ' │ ';
    for (const { value, tone } of fields) {
        if (!value)
            continue;
        const available = remaining - (children.length ? 3 : 0);
        if (available <= 0)
            break;
        const shown = Number.isFinite(available) ? truncate(value, available) : value;
        if (children.length)
            children.push(separator);
        const props = color ? { color: nativeColor(get(config, 'colors.' + tone)) } : {};
        children.push({ type: 'text', props, children: [shown] });
        remaining = available - displayWidth(shown);
        if (shown !== value)
            break;
    }
    return { type: 'text', props: { maxLines: 1 }, children };
}
export function renderStatusline(state, now = Date.now(), color = !process.env.NO_COLOR, extras = {}, config = defaultConfig()) {
    const thread = state?.thread, t = translate(config);
    const id = label(thread?.id, 80);
    if (!thread || !id)
        return t('HUD · waiting for thread', 'HUD · 等待会话', 'HUD · 等待會話');
    const pref = (key) => get(config, 'display.' + key);
    const items = state?.config?.statusline_items;
    const selected = (name) => Array.isArray(items) && items.includes(name);
    const compact = get(config, 'lineLayout') === 'compact' || (get(config, 'maxWidth') || Infinity) < 80;
    const identity = [], usage = [], activityRow = [];
    const snapshot = extras.snapshot?.sessionId === thread.id ? extras.snapshot : undefined;
    const context = thread.usage?.context, total = thread.usage?.total;
    const used = context?.used_percentage;
    const counts = count(context?.used_tokens) + ' / ' + count(context?.context_window_size);
    const showBar = pref('showContextBar'), mode = pref('contextValue');
    const hasPct = valid(used) && used <= 100;
    if (showBar || selected('context-used') || selected('context-remaining')) {
        const left = showBar ? mode === 'remaining' : selected('context-remaining');
        const value = hasPct ? (left ? 100 - used : used) : undefined;
        const pct = value === undefined ? '—' : value + '%' + (left ? t(' left', '剩余', '剩餘') : '');
        const amount = mode === 'tokens' && showBar ? counts : mode === 'both' && showBar ? pct + ' (' + counts + ')' : pct;
        const tone = hasPct && used >= pref('contextCriticalThreshold') ? 'critical' : hasPct && used >= pref('contextWarningThreshold') ? 'warning' : 'context';
        identity.push({ value: t('CTX', '上下文') + ' ' + amount, tone });
        if (showBar && value !== undefined)
            identity.push({ value: bar(config, value, compact), tone });
    }
    const status = label(thread.agent?.state, 12);
    const states = new Map([['working', t('working', '处理中', '處理中')], ['ready', t('ready', '就绪', '就緒')], ['starting', t('starting', '启动中', '啟動中')],
        ['waiting', t('waiting', '等待中')], ['thinking', t('thinking', '思考中')]]);
    identity.splice(showBar && hasPct ? 1 : identity.length, 0, { value: states.get(status) ?? (status || '—'), tone: 'active' }, { value: '#' + id.slice(-8), tone: 'heading' });
    const project = new Map();
    if (pref('showModel') || selected('model') || selected('model-with-reasoning')) {
        const raw = label(pref('modelOverride') || thread.model?.display_name, 32) || 'Codex';
        const model = pref('modelFormat') === 'full' ? raw : raw.replace(/\s*\([^)]*context[^)]*\)/gi, '').trim();
        const effort = label(thread.model?.reasoning_level, 10);
        const symbol = new Map([['low', '◔'], ['medium', '◑'], ['high', '◕'], ['xhigh', '●']]).get(effort) ?? '◑';
        const suffix = !effort || !pref('showEffortLevel') && !selected('model-with-reasoning') ? '' : pref('effortFormat') === 'symbol' ? symbol :
            pref('showEffortLevel') && pref('effortFormat') === 'full' ? symbol + ' ' + effort : effort;
        project.set('model', { value: model + (suffix ? ' ' + suffix : ''), tone: 'model' });
    }
    const cwd = thread.workspace?.cwd;
    if (typeof cwd === 'string' && (pref('showProject') || selected('current-dir') || selected('project-name'))) {
        const levels = get(config, 'pathLevels');
        const folder = levels === 'full' ? cwd : cwd.replaceAll('\\', '/').split('/').filter(Boolean).slice(-levels).join('/') || cwd;
        project.set('project', { value: label(folder, levels === 'full' ? 64 : 24), tone: 'project' });
    }
    const git = snapshot && snapshot.cwd === cwd ? extras.git : undefined;
    if (git && get(config, 'gitStatus.enabled')) {
        const branch = label(git.branch.replace(/^No commits yet on /, ''), 18) + (get(config, 'gitStatus.showDirty') && git.dirty ? '*' : '');
        const ahead = get(config, 'gitStatus.showAheadBehind') ? (git.ahead ? ' ↑' + git.ahead : '') + (git.behind ? ' ↓' + git.behind : '') : '';
        const stats = get(config, 'gitStatus.showFileStats') ? ' !' + git.modified + ' +' + git.added + ' ?' + git.untracked : '';
        const warn = get(config, 'gitStatus.pushWarningThreshold'), critical = get(config, 'gitStatus.pushCriticalThreshold');
        project.set('git', { value: branch + ahead + stats, tone: critical && git.ahead >= critical ? 'critical' : warn && git.ahead >= warn ? 'warning' : 'gitBranch' });
    }
    if (pref('showSessionName') || selected('thread-name') || selected('thread-title'))
        project.set('sessionName', { value: label(thread.name, 26), tone: 'heading' });
    if (selected('permissions'))
        project.set('permissions', { value: label(thread.permissions?.display_name, 20), tone: 'label' });
    if (pref('showProvider'))
        project.set('provider', { value: label(pref('providerName') || thread.model?.provider, 20), tone: 'label' });
    if (pref('showCodexVersion'))
        project.set('version', { value: label(state?.app?.cli_version, 16), tone: 'label' });
    for (const key of new Set([...get(config, 'projectLineOrder'), ...project.keys()])) {
        const field = project.get(key);
        if (field?.value)
            identity.push(field);
    }
    const limits = state?.account?.rate_limits;
    const limit = Array.isArray(limits) ? limits.find(item => item?.limit_id === 'codex') : undefined;
    if (pref('showUsage')) {
        const quotas = [limit?.primary_limit, limit?.secondary_limit].map(w => w ? quota(w, now, config, compact, t) : undefined).filter(q => q !== undefined);
        for (const [i, q] of quotas.entries())
            usage.push({ value: (!i && !compact ? t('Limits ', '额度 ', '額度 ') : '') + q.usage, tone: q.tone });
        if (!limit && (pref('showFiveHourUsage') || pref('showSevenDayUsage')))
            usage.push({ value: t('Limits —', '额度 —', '額度 —'), tone: 'label' });
        if (pref('showResetLabel')) {
            const resets = quotas.map(q => q.reset).filter(Boolean);
            if (resets.length)
                usage.push({ value: t('Reset ', '重置 ') + resets.join(' · '), tone: 'label' });
        }
    }
    if ((showBar && mode !== 'both' && mode !== 'tokens' && !compact) || selected('used-tokens') || selected('context-window-size'))
        usage.push({ value: t('Window ', '窗口 ', '視窗 ') + counts, tone: 'context' });
    const last = snapshot?.latest;
    const tokens = (input, cached, output) => t('in ', '输入 ', '輸入 ') + count(input) + t(' cache ', ' 缓存 ', ' 快取 ') + count(cached) + t(' out ', ' 输出 ', ' 輸出 ') + count(output);
    if (last && pref('showTokenBreakdown'))
        usage.push({ value: t('Last ', '最近 ') + tokens(last.input, last.cached, last.output), tone: 'label' });
    if (snapshot)
        activityRow.push(...activity(snapshot, snapshot.status === 'working' && isActive(thread), now, config, compact));
    if (pref('showSessionTokens'))
        activityRow.push({ value: t('Session ', '会话 ', '會話 ') + tokens(total?.total_input_tokens, total?.cache_read_input_tokens, total?.output_tokens), tone: 'label' });
    if (snapshot) {
        const start = Date.parse(snapshot.startedAt ?? ''), response = Date.parse(snapshot.lastResponseAt ?? '');
        if (pref('showDuration') && Number.isFinite(start))
            activityRow.push({ value: t('Duration ', '时长 ', '時長 ') + Math.max(0, Math.floor((now - start) / 60000)) + 'm', tone: 'label' });
        if (pref('showSessionStartDate') && Number.isFinite(start))
            activityRow.push({ value: t('Started ', '开始 ', '開始 ') + formatTime(start, now, config), tone: 'label' });
        if (pref('showLastResponseAt') && Number.isFinite(response))
            activityRow.push({ value: t('Last response ', '最后响应 ', '最後回應 ') + formatTime(response, now, config), tone: 'label' });
        if (pref('showCompactions'))
            activityRow.push({ value: t('Compactions ', '压缩 ', '壓縮 ') + snapshot.compactions, tone: 'label' });
    }
    const custom = label(pref('customLine'), 64);
    if (custom) {
        const field = { value: custom, tone: 'custom' };
        if (pref('customLinePosition') === 'first')
            identity.unshift(field);
        else
            activityRow.push(field);
    }
    return { type: 'col', props: { gap: 0 }, children: [identity, usage, activityRow].filter(row => row.length).map(row => line(row, config, color, compact)) };
}
