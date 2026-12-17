import { createInterface } from 'node:readline';
import { stat, readFile } from 'node:fs/promises';
import { configPath, defaultConfig, get, loadConfig, validateConfig } from './config.js';
import { renderStatusline, isActive } from './statusline-render.js';
import { StatuslineData } from './statusline-data.js';
// This process only observes the repository. Avoid optional index refresh writes.
process.env.GIT_OPTIONAL_LOCKS = '0';
const data = new StatuslineData();
const settings = configPath();
let config = defaultConfig(), stamp = '', checking = false;
try {
    config = loadConfig(settings);
}
catch {
    console.error('Codex HUD: invalid configuration, using defaults.');
}
// The current request never waits for settings I/O. Keep the last valid
// preferences through an incomplete edit and retry on the next file change.
async function refreshConfig() {
    if (checking)
        return;
    checking = true;
    try {
        const info = await stat(settings);
        const next = [info.ino, info.mtimeMs, info.size].join(':');
        if (next === stamp)
            return;
        if (info.size > 65536)
            throw Error('Configuration too large');
        const raw = await readFile(settings, 'utf8');
        stamp = next;
        config = validateConfig(JSON.parse(raw.replace(/^\uFEFF/, '')));
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            console.error('Codex HUD: could not reload configuration, keeping previous settings.');
    }
    finally {
        checking = false;
    }
}
const uri = 'ui://mz-codex-hud/footer';
const tool = {
    name: 'statusline', title: 'Codex HUD', description: 'Display the current Codex thread in the terminal footer.',
    inputSchema: { type: 'object', properties: {} },
    _meta: { 'openai/ui': { entrypoints: [{ type: 'statusline', resourceUri: uri }] } }
};
const resource = { name: 'footer', uri, mimeType: 'application/json' };
const error = (code, message) => ({ error: { code, message } });
function respond(method, params) {
    switch (method) {
        case 'initialize': return { result: {
                protocolVersion: '2025-06-18', capabilities: { tools: {}, resources: {} }, serverInfo: { name: 'mz-codex-hud', version: '0.9.0' }
            } };
        case 'ping': return { result: {} };
        case 'tools/list': return { result: { tools: [tool] } };
        case 'tools/call':
            if (params.name !== tool.name)
                return error(-32602, 'Unknown tool');
            return { result: { content: [{ type: 'text', text: 'Footer resource: ' + uri }] } };
        case 'resources/list': return { result: { resources: [resource] } };
        case 'resources/templates/list': return { result: { resourceTemplates: [] } };
        case 'resources/read': {
            if (params.uri !== uri)
                return error(-32602, 'Unknown resource');
            const state = params._meta?.['com.openai/codex-statusline-state'] ?? null;
            void refreshConfig();
            const pane = !!process.env.MZ_HUD_ORIGIN;
            const git = get(config, 'gitStatus.enabled'), agents = get(config, 'display.showAgents');
            const needLog = git || agents || ['showTools', 'showTodos', 'showProgress', 'showTokenBreakdown', 'showDuration', 'showSessionStartDate', 'showLastResponseAt', 'showCompactions'].some(key => get(config, 'display.' + key));
            if (pane || !needLog)
                data.close();
            const extras = pane || !needLog ? {} : data.read(state?.thread?.id, state?.thread?.workspace?.cwd, isActive(state?.thread), git, agents);
            const lang = get(config, 'language');
            const tree = pane ? (lang === 'en' ? 'HUD pane active · /statusline → Default status line' : lang === 'zh-Hant' ? '已使用窗格 · /statusline → 預設狀態列' : '已使用窗格 · /statusline → 默认状态栏') :
                renderStatusline(state, Date.now(), !process.env.NO_COLOR, extras, config);
            return { result: { contents: [{ uri, mimeType: resource.mimeType, text: JSON.stringify(tree) }] } };
        }
        default: return error(-32601, 'Method not found');
    }
}
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let request;
    try {
        request = JSON.parse(line);
    }
    catch {
        console.log(JSON.stringify({ jsonrpc: '2.0', id: null, ...error(-32700, 'Parse error') }));
        continue;
    }
    if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') {
        console.log(JSON.stringify({ jsonrpc: '2.0', id: null, ...error(-32600, 'Invalid request') }));
        continue;
    }
    if (!('id' in request))
        continue;
    const reply = respond(request.method, request.params ?? {});
    console.log(JSON.stringify({ jsonrpc: '2.0', id: request.id, ...reply }));
}
data.close();
