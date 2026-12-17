import { defaultLayout, visibleFields } from './statusline-layout.js';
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
function compactCount(n) {
    if (!valid(n))
        return '—';
    if (n < 1000)
        return String(n);
    const rounded = Number(n.toPrecision(3));
    return rounded >= 1e6 ? rounded / 1e6 + 'M' : rounded / 1000 + 'k';
}
function tokens(t, mode = 'icon', input, cached, output) {
    if (mode === 'full')
        return t('in ', '输入 ', '輸入 ') + count(input) + t(' cache ', ' 缓存 ', ' 快取 ') + count(cached) + t(' out ', ' 输出 ', ' 輸出 ') + count(output);
    // Cached input is a subset of input. Missing counts are not zero.
    if (mode === 'total')
        return valid(input) && valid(output) ? compactCount(input + output) : '—';
    const [i, c, o] = [input, cached, output].map(compactCount);
    if (mode === 'minimal')
        return i + '/' + c + '/' + o;
    if (mode === 'short')
        return 'I:' + i + ' C:' + c + ' O:' + o;
    return '↓' + i + ' ↺' + c + ' ↑' + o;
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
function bar(config, value, size) {
    const glyph = (key, fallback) => {
        const v = label(get(config, 'colors.' + key), 2);
        return v.length <= 4 && displayWidth(v) === 1 ? v : fallback;
    };
    const n = Math.round(Math.max(0, Math.min(100, value)) * size / 100);
    return glyph('barFilled', '█').repeat(n) + glyph('barEmpty', '░').repeat(size - n);
}
function quota(window, now, config, layout, t) {
    const minutes = window.window_minutes, used = window.used_percent;
    if (!valid(minutes) || !minutes || !valid(used))
        return;
    const pref = (key) => get(config, 'display.' + key);
    if (minutes === 300 && !pref('showFiveHourUsage') || minutes === 10080 && !pref('showSevenDayUsage'))
        return;
    if (used < pref(minutes >= 10080 ? 'sevenDayThreshold' : 'usageThreshold'))
        return;
    const period = minutes % 1440 === 0 ? minutes / 1440 + 'd' : minutes % 60 === 0 ? minutes / 60 + 'h' : minutes + 'm';
    const left = layout.limits === 'remaining' || layout.limits === 'barRemaining', value = left ? Math.max(0, 100 - used) : used;
    const graph = layout.limits.startsWith('bar') ? ' ' + bar(config, value, layout.barLength) : '';
    const number = layout.limits === 'bar' ? '' : ' ' + Number(value.toFixed(1)) + '%' + (left ? t(' left', '剩余', '剩餘') : '');
    const usage = period + number + graph;
    const at = window.resets_at;
    const reset = valid(at) ? at * 1000 <= now ? t('pending', '待刷新') : formatTime(at * 1000, now, config) : '';
    return { usage, period, reset, tone: used >= 90 ? 'critical' : used >= 70 ? 'usageWarning' : 'usage' };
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
function activity(snapshot, active, now, config, compact, show, fields) {
    const { agents, todos, turnStartedAt } = snapshot;
    const t = translate(config);
    const tools = snapshot.tools.filter(tool => {
        if (turnStartedAt !== undefined && tool.startedAt !== undefined && tool.startedAt < turnStartedAt)
            return false;
        return tool.status === 'running' ? active : tool.finishedAt !== undefined && now - tool.finishedAt >= 0 && now - tool.finishedAt <= 60000;
    });
    const progress = active && show.progress ? label(snapshot.progress?.message || snapshot.progress?.step, compact ? 20 : 128) : '';
    if (progress)
        fields.set('progress', { value: progress, tone: 'progress' });
    if (show.tools && tools.length) {
        const running = tools.filter(x => x.status === 'running');
        const failed = tools.filter(x => x.status === 'failed');
        const current = running.at(-1) ?? failed.at(-1) ?? tools.at(-1);
        const status = { running: '◐', failed: '✗', cancelled: '⊘', done: '✓' }[current.status];
        const value = t('Tools', '工具') + ' ' + running.length + '/' + tools.length + ' ' + status + ' ' + toolLabel(current, t) + (failed.length ? ' !' + failed.length : '');
        fields.set('tools', { value, tone: failed.length ? 'critical' : running.length ? 'active' : 'inactive' });
    }
    if (show.agents && agents.length) {
        const live = agents.filter(a => a.status === 'running' || a.status === 'starting').length;
        const failed = agents.filter(a => a.status === 'failed').length;
        fields.set('agents', { value: t('Agents', '子代理') + ' ' + live + '/' + agents.length + (failed ? ' !' + failed : ''), tone: failed ? 'critical' : live ? 'active' : 'inactive' });
    }
    if (show.todos && todos.length)
        fields.set('todos', { value: t('Tasks', '待办', '待辦') + ' ' + todos.filter(x => x.status === 'completed').length + '/' + todos.length, tone: 'heading' });
}
function line(fields, config, color, layout) {
    const children = [];
    let remaining = get(config, 'maxWidth') || Infinity;
    const separator = layout.separator ? ' ' + layout.separator + ' ' : ' ';
    const gap = displayWidth(separator);
    const progress = fields.find(field => field.tone === 'progress');
    if (progress && fields.length > 1) {
        // Codex omits viewport width. Estimate shared space only when no cap is set.
        const reserved = fields.reduce((n, field) => n + (field === progress ? 0 : gap + displayWidth(field.value)), 0);
        const free = (get(config, 'maxWidth') || 100) - reserved;
        progress.value = truncate(progress.value, Math.max(20, free));
    }
    for (const { value, tone, override } of fields) {
        if (!value)
            continue;
        const available = remaining - (children.length ? gap : 0);
        if (available <= 0)
            break;
        const shown = Number.isFinite(available) ? truncate(value, available) : value;
        if (children.length)
            children.push(separator);
        const props = color ? { color: override ?? nativeColor(get(config, 'colors.' + tone)) } : {};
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
    const fields = new Map();
    const layout = config.nativeLayout ?? defaultLayout(config);
    const show = visibleFields(config, items);
    const snapshot = extras.snapshot?.sessionId === thread.id ? extras.snapshot : undefined;
    const context = thread.usage?.context, total = thread.usage?.total;
    const used = context?.used_percentage;
    const counts = count(context?.used_tokens) + ' / ' + count(context?.context_window_size);
    if (show.context) {
        // The HUD and Codex can both request context. Resolve one format before
        // producing any fields, even if several built-in context items are selected.
        let mode = layout.context;
        if (!config.nativeLayout && !pref('showContextBar')) {
            mode = selected('context-remaining') ? 'remaining' : selected('context-used') ? 'percent' : 'tokens';
        }
        const left = mode === 'remaining';
        const value = valid(used) && used <= 100 ? (left ? 100 - used : used) : undefined;
        const pct = value === undefined ? '—' : value + '%' + (left ? t(' left', '剩余', '剩餘') : '');
        const graph = value === undefined ? '—' : bar(config, value, layout.barLength);
        const amount = mode === 'tokens' ? counts : mode === 'both' ? pct + ' (' + counts + ')' :
            mode === 'bar' ? graph : mode === 'barPercent' && value !== undefined ? graph + ' ' + pct : pct;
        const tone = valid(used) && used >= pref('contextCriticalThreshold') ? 'critical' : valid(used) && used >= pref('contextWarningThreshold') ? 'warning' : 'context';
        fields.set('context', { value: t('Context', '上下文') + ' ' + amount, tone });
    }
    const status = label(thread.agent?.state, 12);
    const states = new Map([['working', t('working', '处理中', '處理中')], ['ready', t('ready', '就绪', '就緒')], ['starting', t('starting', '启动中', '啟動中')],
        ['waiting', t('waiting', '等待中')], ['thinking', t('thinking', '思考中')]]);
    fields.set('status', { value: states.get(status) ?? (status || '—'), tone: 'active' });
    fields.set('thread', { value: '#' + id.slice(-8), tone: 'heading' });
    if (show.model) {
        const raw = label(pref('modelOverride') || thread.model?.display_name, 32) || 'Codex';
        const model = pref('modelFormat') === 'full' ? raw : raw.replace(/\s*\([^)]*context[^)]*\)/gi, '').trim();
        const effort = label(thread.model?.reasoning_level, 10);
        const symbol = new Map([['low', '◔'], ['medium', '◑'], ['high', '◕'], ['xhigh', '●']]).get(effort) ?? '◑';
        const suffix = !effort || !pref('showEffortLevel') && !selected('model-with-reasoning') ? '' : pref('effortFormat') === 'symbol' ? symbol :
            pref('showEffortLevel') && pref('effortFormat') === 'full' ? symbol + ' ' + effort : effort;
        fields.set('model', { value: model + (suffix ? ' ' + suffix : ''), tone: 'model' });
    }
    const cwd = thread.workspace?.cwd;
    if (typeof cwd === 'string' && show.project) {
        const levels = get(config, 'pathLevels');
        const folder = levels === 'full' ? cwd : cwd.replaceAll('\\', '/').split('/').filter(Boolean).slice(-levels).join('/') || cwd;
        fields.set('project', { value: label(folder, levels === 'full' ? 64 : 24), tone: 'project' });
    }
    const git = snapshot && snapshot.cwd === cwd ? extras.git : undefined;
    if (git && show.git) {
        const branch = label(git.branch.replace(/^No commits yet on /, ''), 18) + (get(config, 'gitStatus.showDirty') && git.dirty ? '*' : '');
        const ahead = get(config, 'gitStatus.showAheadBehind') ? (git.ahead ? ' ↑' + git.ahead : '') + (git.behind ? ' ↓' + git.behind : '') : '';
        const stats = get(config, 'gitStatus.showFileStats') ? ' !' + git.modified + ' +' + git.added + ' ?' + git.untracked : '';
        const warn = get(config, 'gitStatus.pushWarningThreshold'), critical = get(config, 'gitStatus.pushCriticalThreshold');
        fields.set('git', { value: branch + ahead + stats, tone: critical && git.ahead >= critical ? 'critical' : warn && git.ahead >= warn ? 'warning' : 'gitBranch' });
    }
    if (show.sessionName)
        fields.set('sessionName', { value: label(thread.name, 26), tone: 'heading' });
    if (show.permissions)
        fields.set('permissions', { value: label(thread.permissions?.display_name, 20), tone: 'label' });
    if (show.provider)
        fields.set('provider', { value: label(pref('providerName') || thread.model?.provider, 20), tone: 'label' });
    if (show.version)
        fields.set('version', { value: label(state?.app?.cli_version, 16), tone: 'label' });
    const limits = state?.account?.rate_limits;
    const limit = Array.isArray(limits) ? limits.find(item => item?.limit_id === 'codex') : undefined;
    if (show.limits || show.reset) {
        const quotas = [limit?.primary_limit, limit?.secondary_limit].map(w => w ? quota(w, now, config, layout, t) : undefined).filter(q => q !== undefined);
        if (quotas.length) {
            const tone = quotas.some(q => q.tone === 'critical') ? 'critical' : quotas.some(q => q.tone === 'usageWarning') ? 'usageWarning' : 'usage';
            fields.set('limits', { value: (compact ? '' : t('Limits ', '额度 ', '額度 ')) + quotas.map(q => q.usage).join(' · '), tone });
            const resets = quotas.filter(q => q.reset).map(q => quotas.length === 1 && show.limits ? q.reset : q.period + ' ' + q.reset);
            if (resets.length)
                fields.set('reset', { value: t('Reset ', '重置 ') + resets.join(' · '), tone: 'label' });
        }
        else if (!limit)
            fields.set('limits', { value: t('Limits —', '额度 —', '額度 —'), tone: 'label' });
    }
    const last = snapshot?.latest;
    if (last && show.last)
        fields.set('last', { value: t('Last ', '最近 ') + tokens(t, layout.last, last.input, last.cached, last.output), tone: 'label' });
    if (snapshot)
        activity(snapshot, snapshot.status === 'working' && isActive(thread), now, config, compact, show, fields);
    if (show.session)
        fields.set('session', { value: t('Session ', '会话 ', '會話 ') + tokens(t, layout.session, total?.total_input_tokens, total?.cache_read_input_tokens, total?.output_tokens), tone: 'label' });
    if (snapshot) {
        const start = Date.parse(snapshot.startedAt ?? ''), response = Date.parse(snapshot.lastResponseAt ?? '');
        if (show.duration && Number.isFinite(start))
            fields.set('duration', { value: t('Duration ', '时长 ', '時長 ') + Math.max(0, Math.floor((now - start) / 60000)) + 'm', tone: 'label' });
        if (show.started && Number.isFinite(start))
            fields.set('started', { value: t('Started ', '开始 ', '開始 ') + formatTime(start, now, config), tone: 'label' });
        if (show.response && Number.isFinite(response))
            fields.set('response', { value: t('Last response ', '最后响应 ', '最後回應 ') + formatTime(response, now, config), tone: 'label' });
        if (show.compactions)
            fields.set('compactions', { value: t('Compactions ', '压缩 ', '壓縮 ') + snapshot.compactions, tone: 'label' });
    }
    const custom = label(pref('customLine'), 64);
    if (custom)
        fields.set('custom', { value: custom, tone: 'custom' });
    const rows = layout.rows.map(keys => keys.flatMap(key => {
        const field = fields.get(key);
        return show[key] && field?.value ? [{ ...field, override: layout.colors[key] }] : [];
    }));
    const children = rows.filter(row => row.length).map(row => line(row, config, color, layout));
    return children.length ? { type: 'col', props: { gap: 0 }, children } : null;
}
