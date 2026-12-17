const project = ['model', 'project', 'git', 'sessionName', 'permissions', 'provider', 'version'];
const rows = [
    ['context', 'status', 'thread', ...project],
    ['limits', 'reset', 'last'],
    ['progress', 'tools', 'agents', 'todos', 'session', 'duration', 'started', 'response', 'compactions', 'custom']
];
const keys = new Set(rows.flat());
export const formats = ['percent', 'remaining', 'tokens', 'bar', 'barPercent', 'both'];
export const quotaFormats = ['percent', 'remaining', 'bar', 'barPercent', 'barRemaining'];
export function validateLayout(value) {
    const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const invalid = () => { throw new Error('Invalid native status line layout'); };
    if (!record(value))
        return invalid();
    const { rows, visibility, colors, context, limits, barLength, separator } = value;
    if (Object.keys(value).some(k => !['rows', 'visibility', 'colors', 'context', 'limits', 'barLength', 'separator'].includes(k)))
        invalid();
    if (!Array.isArray(rows) || rows.length !== 3 || !rows.every(Array.isArray))
        return invalid();
    const fields = rows.flat();
    if (fields.length !== keys.size || new Set(fields).size !== keys.size || fields.some(key => !keys.has(key)))
        invalid();
    if (!record(visibility) || Object.entries(visibility).some(([k, v]) => !keys.has(k) || typeof v !== 'boolean'))
        invalid();
    if (!record(colors) || Object.entries(colors).some(([k, v]) => !keys.has(k) || typeof v !== 'string' || !/^#[\da-f]{6}$/i.test(v)))
        invalid();
    if (!formats.some(f => f === context) || !quotaFormats.some(f => f === limits))
        invalid();
    if (typeof barLength !== 'number' || !Number.isInteger(barLength) || barLength < 2 || barLength > 20)
        invalid();
    if (typeof separator !== 'string' || separator.length > 4 || /[\p{C}\p{Zl}\p{Zp}]/u.test(separator))
        invalid();
}
export function defaultLayout(config) {
    const display = config.display;
    const ordered = new Set([...config.projectLineOrder.filter(k => project.includes(k)), ...project]);
    const layout = rows.map(row => row.slice());
    layout[0] = ['context', 'status', 'thread', ...ordered];
    if (display.customLinePosition === 'first') {
        layout[2].pop();
        layout[0].unshift('custom');
    }
    const compact = config.lineLayout === 'compact' || Number(config.maxWidth) > 0 && Number(config.maxWidth) < 80;
    const graph = display.usageBarEnabled && !display.usageCompact;
    const limits = display.usageValue === 'remaining' ? (graph ? 'barRemaining' : 'remaining') : (graph ? 'barPercent' : 'percent');
    return { rows: layout, visibility: {}, colors: {}, context: display.contextValue, limits, barLength: compact ? 4 : 8, separator: compact ? '·' : '│' };
}
export function visibleFields(config, items = []) {
    const d = config.display;
    const selected = (...names) => Array.isArray(items) && names.some(name => items.includes(name));
    const usage = d.showUsage && (d.showFiveHourUsage || d.showSevenDayUsage);
    return {
        context: d.showContextBar || selected('context-used', 'context-remaining', 'used-tokens', 'context-window-size'),
        status: true, thread: true, model: d.showModel || selected('model', 'model-with-reasoning'),
        project: d.showProject || selected('current-dir', 'project-name'), git: config.gitStatus.enabled,
        sessionName: d.showSessionName || selected('thread-name', 'thread-title'), permissions: selected('permissions'),
        provider: d.showProvider, version: d.showCodexVersion, limits: usage, reset: usage && d.showResetLabel,
        last: d.showTokenBreakdown, progress: d.showProgress, tools: d.showTools, agents: d.showAgents, todos: d.showTodos,
        session: d.showSessionTokens, duration: d.showDuration, started: d.showSessionStartDate, response: d.showLastResponseAt,
        compactions: d.showCompactions, custom: !!d.customLine, ...config.nativeLayout?.visibility
    };
}
