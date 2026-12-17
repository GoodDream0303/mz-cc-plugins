import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { packagedBackendPath } from './backend-version.js';
import { defaultLayout, validateLayout } from './statusline-layout.js';
const defs = [];
function def(key, value, section, extra = {}) {
    const english = key.split('.').at(-1).replace(/^show(?=[A-Z])/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    defs.push({ key, value, section, label: english.charAt(0).toUpperCase() + english.slice(1), kind: Array.isArray(value) ? 'array' : typeof value, ...extra });
}
def('language', 'en', 'layout', { choices: ['en', 'zh-Hans', 'zh-Hant'] });
def('lineLayout', 'expanded', 'layout', { choices: ['expanded', 'compact'] });
def('showSeparators', false, 'layout');
def('pathLevels', 1, 'layout', { choices: [1, 2, 3, 'full'] });
def('maxWidth', 0, 'layout', { min: 0, max: 1000 });
def('forceMaxWidth', false, 'layout', { reason: 'Reserved: rendering always respects the actual viewport width' });
def('elementOrder', ['project', 'addedDirs', 'context', 'usage', 'promptCache', 'memory', 'environment', 'progress', 'tools', 'skills', 'agents', 'todos', 'sessionTime'], 'layout');
def('projectLineOrder', [], 'layout');
def('display.mergeGroups', [['context', 'usage']], 'layout');
def('display.rightAlign', [], 'layout');
for (const [key, value] of [
    ['enabled', true], ['showDirty', false], ['showAheadBehind', false],
    ['showFileStats', false], ['branchOverflow', 'truncate'], ['pushWarningThreshold', 0], ['pushCriticalThreshold', 0]
])
    def('gitStatus.' + key, value, 'git', key === 'branchOverflow' ? { choices: ['truncate', 'wrap'] } : typeof value === 'number' ? { min: 0, max: 100000 } : {});
const unavailable = {
    showSkills: 'Codex does not expose reliable active-Skill events', showMemoryUsage: 'Other-process memory inspection is not supported',
    showPromptCache: 'Codex does not expose authoritative cache expiry', showSpeed: 'Reliable generation-only duration is unavailable',
    showCost: 'Authoritative billing data is unavailable', showRoutedCost: 'Authoritative billing data is unavailable', showDailyCost: 'Authoritative billing data is unavailable',
    showAuthUser: 'Authentication credentials are not read', showOutputStyle: 'Claude-specific setting', showAdvisor: 'Claude-specific feature',
    showModelScopedUsage: 'Per-model quota data is unavailable', showAddedDirs: 'Additional work directories are not reported',
    showConfigCounts: 'Loaded configuration counts are not reported'
};
const flags = {
    showModel: false, showProject: false, showAddedDirs: false, showContextBar: true, showConfigCounts: false,
    showCost: false, showRoutedCost: false, showDailyCost: false, showDuration: false, showSpeed: false,
    showTokenBreakdown: false, showUsage: true, showFiveHourUsage: false, showSevenDayUsage: true, usageBarEnabled: true, showResetLabel: true, usageCompact: false,
    showModelScopedUsage: false, showProgress: true, showTools: true, showSkills: false, showAgents: true, showTodos: true,
    showSessionName: false, showAuth: false, showAuthUser: false, showCodexVersion: false,
    showEffortLevel: true, showMemoryUsage: false, showPromptCache: false, showSessionTokens: true,
    showOutputStyle: false, showSessionStartDate: false, showLastResponseAt: false, showCompactions: false,
    showProvider: false, showClockSeconds: false, showAdvisor: false
};
const quotaLabels = { showUsage: 'Quota master switch', showFiveHourUsage: '5-hour quota', showSevenDayUsage: '7-day quota' };
for (const [key, value] of Object.entries(flags))
    def('display.' + key, value, 'display', { reason: unavailable[key], ...(quotaLabels[key] ? { label: quotaLabels[key] } : {}) });
for (const [key, value, choices] of [
    ['contextValue', 'percent', ['percent', 'tokens', 'remaining', 'both']], ['usageValue', 'percent', ['percent', 'remaining']],
    ['effortFormat', 'full', ['full', 'symbol', 'text']], ['modelFormat', 'full', ['full', 'compact', 'short']],
    ['timeFormat', 'relative', ['relative', 'absolute', 'both', 'elapsed', 'elapsedAndAbsolute']],
    ['hourCycle', 'auto', ['auto', 'h11', 'h12', 'h23', 'h24']], ['customLinePosition', 'last', ['first', 'last']],
    ['addedDirsLayout', 'inline', ['inline', 'line']]
])
    def('display.' + key, value, 'display', { choices: [...choices] });
for (const [key, value, max] of [
    ['toolNameMaxLength', 0, 200], ['toolsMaxVisible', 4, 30], ['agentsMaxVisible', 3, 64], ['authUserLength', 8, 100],
    ['contextWarningThreshold', 70, 100], ['contextCriticalThreshold', 85, 100], ['usageThreshold', 0, 100],
    ['sevenDayThreshold', 0, 100], ['environmentThreshold', 0, 100]
])
    def('display.' + key, value, 'display', { min: 0, max });
for (const key of ['modelOverride', 'providerName', 'customLine', 'advisorOverride', 'externalUsagePath', 'externalUsageWritePath'])
    def('display.' + key, '', 'display', { reason: key.startsWith('externalUsage') ? 'Preserved only; external path I/O is disabled' : key === 'advisorOverride' ? unavailable.showAdvisor : undefined });
for (const [key, value] of Object.entries({ context: 'green', usage: 'brightBlue', warning: 'yellow', usageWarning: 'brightMagenta', critical: 'red', model: 'cyan', project: 'yellow', git: 'magenta', gitBranch: 'cyan', label: 'dim', heading: '#bac2ce', progress: '#89e3bd', active: '#f2f2f2', inactive: '#9a9a9a', custom: 208 }))
    def('colors.' + key, value, 'colors', { kind: 'color' });
def('colors.barFilled', '█', 'colors');
def('colors.barEmpty', '░', 'colors');
def('terminal.paneSize', 0.3, 'terminal', { min: 0.1, max: 0.75 });
def('terminal.initialRows', 6, 'terminal', { min: 0, max: 1000 });
def('terminal.autoHeight', false, 'terminal');
def('terminal.dynamicHeight', true, 'terminal');
def('terminal.refreshMs', 1000, 'terminal', { min: 250, max: 60000 });
def('terminal.margin', 6, 'terminal', { min: 0, max: 20 });
def('startup.enabled', false, 'startup', { label: 'Legacy startup', reason: 'Preserved for compatibility; use exact-host Auto start and keep this false while 0.3.4 sessions exist' });
def('startup.window', 'last', 'startup', { pattern: /^[a-zA-Z0-9_.-]{1,100}$/, reason: 'Legacy value preserved; attachment uses the verified source pane' });
def('host.psmuxPath', packagedBackendPath(), 'startup');
def('host.autoStart', 'disabled', 'startup', { choices: ['inherit', 'enabled', 'disabled'] });
export const definitions = defs;
export const unsupported = unavailable;
const unsafe = new Set(['__proto__', 'prototype', 'constructor']);
function inspect(value, depth = 0) {
    if (depth > 12)
        throw new Error('Configuration nesting is too deep');
    if (value !== null && typeof value === 'object')
        for (const [key, item] of Object.entries(value)) {
            if (unsafe.has(key))
                throw new Error('Unsafe configuration key: ' + key);
            inspect(item, depth + 1);
        }
}
export function get(config, key) {
    let value = config;
    for (const part of key.split('.')) {
        if (unsafe.has(part))
            throw new Error('Unsafe configuration key');
        value = value?.[part];
    }
    return value;
}
function put(config, key, value) {
    const parts = key.split('.');
    let at = config;
    for (const part of parts.slice(0, -1)) {
        if (unsafe.has(part))
            throw new Error('Unsafe configuration key');
        if (!at[part] || typeof at[part] !== 'object' || Array.isArray(at[part]))
            at[part] = {};
        at = at[part];
    }
    const last = parts.at(-1);
    if (unsafe.has(last))
        throw new Error('Unsafe configuration key');
    at[last] = structuredClone(value);
}
export function defaultConfig() { const config = {}; for (const d of defs)
    put(config, d.key, d.value); return config; }
export function startupEnabled(config) { const mode = get(config, 'host.autoStart') ?? 'inherit'; return mode === 'enabled' || mode === 'inherit' && !!get(config, 'startup.enabled'); }
function merge(target, source) {
    for (const [key, value] of Object.entries(source)) {
        if (value && typeof value === 'object' && !Array.isArray(value) && target[key] && typeof target[key] === 'object' && !Array.isArray(target[key]))
            merge(target[key], value);
        else
            target[key] = structuredClone(value);
    }
    return target;
}
export function validateConfig(value) {
    inspect(value);
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Configuration must be a JSON object');
    if (Buffer.byteLength(JSON.stringify(value)) > 65536)
        throw new Error('Configuration exceeds 64 KiB');
    const config = merge(defaultConfig(), value);
    // Older profiles can explicitly enable pane startup with only the legacy flag.
    if (get(value, 'startup.enabled') === true && get(value, 'host.autoStart') === undefined)
        put(config, 'host.autoStart', 'inherit');
    if (config.nativeLayout !== undefined)
        validateLayout(config.nativeLayout);
    for (const group of ['display', 'gitStatus', 'colors', 'terminal'])
        if (!config[group] || typeof config[group] !== 'object' || Array.isArray(config[group]))
            throw new Error('Invalid configuration group: ' + group);
    for (const d of defs) {
        const v = get(config, d.key);
        if (d.choices) {
            if (!d.choices.includes(v))
                throw new Error('Invalid option: ' + d.key);
            continue;
        }
        if (d.kind === 'color') {
            if (!(typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 255) && !(typeof v === 'string' && (/^(dim|red|green|yellow|magenta|cyan|brightBlue|brightMagenta)$/.test(v) || /^#[0-9a-f]{6}$/i.test(v))))
                throw new Error('Invalid color: ' + d.key);
            continue;
        }
        if (d.kind === 'array') {
            if (!Array.isArray(v))
                throw new Error('Expected array: ' + d.key);
            if (d.key === 'display.mergeGroups' ? !v.every(g => Array.isArray(g) && g.every(x => typeof x === 'string')) : !v.every(x => typeof x === 'string'))
                throw new Error('Invalid ordering array: ' + d.key);
        }
        else if (typeof v !== d.kind)
            throw new Error('Invalid type: ' + d.key);
        if (typeof v === 'number' && (!Number.isFinite(v) || v < (d.min ?? -Infinity) || v > (d.max ?? Infinity)))
            throw new Error('Out of range: ' + d.key);
        if (d.key === 'terminal.initialRows' && !Number.isInteger(v))
            throw new Error('Expected whole rows: ' + d.key);
        if (typeof v === 'string' && v.length > 1000)
            throw new Error('Text is too long: ' + d.key);
        if (typeof v === 'string' && d.pattern && !d.pattern.test(v))
            throw new Error('Invalid value: ' + d.key);
    }
    return config;
}
const fieldKeys = new Map(Object.entries({
    'display.showModel': 'model', 'display.showProject': 'project', 'gitStatus.enabled': 'git', 'display.showSessionName': 'sessionName',
    'display.showProvider': 'provider', 'display.showCodexVersion': 'version', 'display.showContextBar': 'context',
    'display.showUsage': 'limits', 'display.showResetLabel': 'reset', 'display.showTokenBreakdown': 'last',
    'display.showProgress': 'progress', 'display.showTools': 'tools', 'display.showAgents': 'agents', 'display.showTodos': 'todos',
    'display.showSessionTokens': 'session', 'display.showDuration': 'duration', 'display.showSessionStartDate': 'started',
    'display.showLastResponseAt': 'response', 'display.showCompactions': 'compactions'
}));
const fieldColors = new Map(Object.entries({
    'colors.model': 'model', 'colors.context': 'context', 'colors.usage': 'limits', 'colors.project': 'project',
    'colors.progress': 'progress', 'colors.gitBranch': 'git', 'colors.custom': 'custom'
}));
export function preferenceValue(config, key) {
    const field = fieldKeys.get(key), color = fieldColors.get(key);
    const layout = config.nativeLayout;
    if (field)
        return layout?.visibility[field] ?? get(config, key);
    if (color)
        return layout?.colors[color] ?? get(config, key);
    return get(config, key);
}
// Resolve explicit edits at write time. Loading an older file must not rewrite
// its layout or discard unrelated field overrides.
export function set(config, key, value) {
    const copy = structuredClone(config);
    const field = fieldKeys.get(key);
    if ((field || key === 'display.contextValue' || key.startsWith('nativeLayout.')) && !copy.nativeLayout)
        copy.nativeLayout = defaultLayout(config);
    put(copy, key, value);
    const layout = copy.nativeLayout;
    if (layout) {
        if (field)
            layout.visibility[field] = value;
        if (key === 'display.showUsage')
            layout.visibility.reset = !!value && get(copy, 'display.showResetLabel');
        if (key === 'display.showResetLabel' && !layout.visibility.limits && !get(copy, 'display.showUsage'))
            layout.visibility.reset = false;
        if (key === 'display.contextValue')
            layout.context = value;
        if (['display.usageValue', 'display.usageBarEnabled', 'display.usageCompact'].includes(key))
            layout.limits = defaultLayout(copy).limits;
        const color = fieldColors.get(key);
        if (color)
            delete layout.colors[color];
    }
    return validateConfig(copy);
}
export function resetAppearance(base) {
    const copy = structuredClone(base);
    for (const d of defs)
        if (d.key !== 'language' && d.section !== 'startup' && !d.reason)
            put(copy, d.key, d.value);
    delete copy.nativeLayout;
    return validateConfig(copy);
}
export function configPath(environment = process.env) {
    const selected = environment.MZ_HUD_CONFIG_FILE;
    if (selected) {
        if (!path.isAbsolute(selected))
            throw new Error('HUD configuration override must be an absolute path');
        return selected;
    }
    return path.join(environment.LOCALAPPDATA ?? path.join(os.homedir(), '.local', 'share'), 'mz-codex-hud', 'config.json');
}
export function loadConfig(file = configPath()) {
    try {
        const stat = fs.statSync(file);
        if (stat.size > 65536)
            throw new Error('Configuration exceeds 64 KiB');
        return validateConfig(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
    }
    catch (e) {
        if (e.code === 'ENOENT')
            return defaultConfig();
        throw e;
    }
}
export function saveConfig(file, config) {
    const valid = validateConfig(config);
    let serialized = JSON.stringify(valid, null, 2) + '\n';
    if (Buffer.byteLength(serialized) > 65536)
        serialized = JSON.stringify(valid) + '\n';
    if (Buffer.byteLength(serialized) > 65536)
        throw new Error('Configuration exceeds 64 KiB after normalization');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && !fs.existsSync(file + '.bak'))
        fs.copyFileSync(file, file + '.bak', fs.constants.COPYFILE_EXCL);
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
        fs.writeFileSync(temp, serialized, { mode: 0o600, flag: 'wx' });
        fs.renameSync(temp, file);
    }
    finally {
        try {
            fs.unlinkSync(temp);
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
        }
    }
}
export function preset(name, base = defaultConfig()) {
    if (!['full', 'essential', 'minimal'].includes(name))
        throw new Error('Unknown preset: ' + name);
    const config = structuredClone(base);
    for (const d of defs.filter(d => d.key.startsWith('display.show') && d.kind === 'boolean'))
        put(config, d.key, !d.reason && (name === 'full' || ['display.showContextBar', ...(name === 'essential' ? ['display.showUsage', 'display.showFiveHourUsage', 'display.showSevenDayUsage', 'display.showSessionTokens'] : [])].includes(d.key)));
    const layout = config.nativeLayout ?? defaultLayout(config);
    for (const row of layout.rows)
        for (const field of row)
            layout.visibility[field] = name === 'full';
    for (const [key, field] of fieldKeys)
        if (key.startsWith('display.'))
            layout.visibility[field] = get(config, key);
    config.nativeLayout = layout;
    return validateConfig(config);
}
export function importClaude(value) {
    inspect(value);
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Expected claude-hud config.json');
    const source = structuredClone(value);
    if ('env' in source || 'statusLine' in source)
        throw new Error('This is Claude settings.json; choose claude-hud/config.json instead');
    if (get(source, 'display.showClaudeCodeVersion') !== undefined)
        put(source, 'display.showCodexVersion', get(source, 'display.showClaudeCodeVersion'));
    if (source.maxWidth === null)
        source.maxWidth = 0;
    const report = [];
    function walk(obj, prefix = '') { for (const [key, v] of Object.entries(obj)) {
        const full = prefix ? prefix + '.' + key : key;
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            walk(v, full);
            continue;
        }
        const d = defs.find(d => d.key === full);
        report.push({ key: full, status: d ? (d.reason ? 'unavailable' : 'mapped') : 'unknown', reason: d?.reason });
    } }
    walk(source);
    return { config: validateConfig(source), report };
}
