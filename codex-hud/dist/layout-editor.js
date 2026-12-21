import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { get, loadConfig, saveConfig, validateConfig } from './config.js';
import { defaultLayout, validateLayout, visibleFields } from './statusline-layout.js';
import { renderStatusline } from './statusline-render.js';
import { displayWidth, truncate } from './terminal-text.js';
import { emptySnapshot } from './types.js';
const sampleItems = ['model-with-reasoning', 'current-dir', 'thread-name', 'permissions', 'used-tokens', 'context-remaining'];
export const fieldLabels = {
    context: ['上下文', '上下文', 'Context'], thread: ['会话 ID', '會話 ID', 'Thread ID'], model: ['模型与推理', '模型與推理', 'Model & effort'],
    status: ['运行状态', '執行狀態', 'Run state'], project: ['目录', '目錄', 'Directory'], git: ['Git 分支', 'Git 分支', 'Git branch'],
    sessionName: ['会话名称', '會話名稱', 'Thread name'], permissions: ['权限', '權限', 'Permissions'], provider: ['模型提供方', '模型提供者', 'Provider'],
    version: ['版本', '版本', 'Version'], limits: ['额度', '額度', 'Rate limits'], resetTime: ['重置时间', '重置時間', 'Reset time'],
    last: ['最近请求', '最近請求', 'Last request'], progress: ['公开进度', '公開進度', 'Progress'], tools: ['工具', '工具', 'Tools'],
    agents: ['子代理', '子代理', 'Agents'], todos: ['待办', '待辦', 'Tasks'], session: ['会话用量', '會話用量', 'Session usage'],
    duration: ['时长', '時長', 'Duration'], started: ['开始时间', '開始時間', 'Start time'], response: ['最后响应', '最後回應', 'Last response'],
    compactions: ['压缩次数', '壓縮次數', 'Compactions'], custom: ['自定义文本', '自訂文字', 'Custom text'],
    percent: ['已用百分比', '已用百分比', 'Used'], remaining: ['剩余百分比', '剩餘百分比', 'Remaining'], tokens: ['Token 数', 'Token 數', 'Tokens'],
    bar: ['进度条', '進度條', 'Bar'], barPercent: ['进度条与百分比', '進度條與百分比', 'Bar + %'], both: ['百分比与 Token', '百分比與 Token', '% + tokens'],
    barRemaining: ['进度条与剩余', '進度條與剩餘', 'Bar + left'],
    full: ['完整', '完整', 'Full'], short: ['缩写', '縮寫', 'Short'], icon: ['图标', '圖示', 'Icons'],
    minimal: ['极简', '極簡', 'Minimal'], total: ['汇总', '總計', 'Total'],
};
export function layoutDraft(config) {
    const defaults = defaultLayout(config);
    const saved = config.nativeLayout;
    return { layout: structuredClone({ ...defaults, ...saved }), defaults,
        labels: fieldLabels, visible: visibleFields({ ...config, nativeLayout: undefined }, sampleItems), language: config.language, custom: !!get(config, 'display.customLine') };
}
export function saveLayout(file, original, next) {
    if (!isDeepStrictEqual(loadConfig(file), original))
        return false;
    saveConfig(file, next);
    return true;
}
export function preview(config, working, width) {
    const now = Date.now(), id = 'example-2f441a8e', cwd = 'C:/projects/atlas';
    const state = {
        app: { cli_version: '0.178.0' }, config: { statusline_items: sampleItems },
        thread: { id, name: 'Release notes', agent: { state: working ? 'working' : 'ready' }, workspace: { cwd },
            model: { display_name: 'GPT-6', reasoning_level: 'high', provider: 'OpenAI' }, permissions: { display_name: 'Read Only' },
            usage: { context: { used_percentage: 33, used_tokens: 78000, context_window_size: 212000 },
                total: { total_input_tokens: 1200000, cache_read_input_tokens: 980000, output_tokens: 18200 } } },
        account: { rate_limits: [{ limit_id: 'codex', primary_limit: { window_minutes: 300, used_percent: 28, resets_at: Math.floor(now / 1000) + 7200 }, secondary_limit: { window_minutes: 10080, used_percent: 63, resets_at: Math.floor(now / 1000) + 406800 } }] }
    };
    const snapshot = emptySnapshot(id);
    snapshot.cwd = cwd;
    snapshot.startedAt = new Date(now - 3600000).toISOString();
    snapshot.lastResponseAt = new Date(now - 120000).toISOString();
    snapshot.latest = { input: 77200, cached: 68100, output: 800, total: 78000, reasoning: 0 };
    if (working) {
        snapshot.status = 'working';
        snapshot.progress = { message: config.language === 'en' ? 'Checking release notes' : config.language === 'zh-Hant' ? '正在核對發行說明' : '正在核对发布说明' };
        snapshot.tools = [{ name: 'exec_command', id: 'sample', status: 'running', action: { kind: 'check' } }];
        snapshot.agents = [{ name: 'review', id: 'child', status: 'running' }];
        snapshot.todos = [{ step: 'Read', status: 'completed' }, { step: 'Check', status: 'in_progress' }];
    }
    const git = { branch: 'main', dirty: true, ahead: 1, behind: 0, modified: 1, added: 0, untracked: 0 };
    const tree = renderStatusline(state, now, true, { snapshot, git }, config);
    if (!tree || typeof tree === 'string')
        return [];
    // Simulate terminal clipping after rendering. A small viewport must not change
    // the user's compact/expanded preference or configured bar length.
    return tree.children.map(row => {
        let left = width;
        return row.children.flatMap(part => {
            const value = typeof part === 'string' ? part : part.children[0];
            if (left <= 0)
                return [];
            const shown = truncate(value, left);
            left = shown === value ? left - displayWidth(shown) : 0;
            return [{ text: shown, color: typeof part === 'string' ? undefined : part.props.color }];
        });
    });
}
export async function openLayoutEditor(file, open = true) {
    let config = loadConfig(file);
    const token = randomUUID();
    const assets = new Map([['/', 'index.html'], ['/editor.js', 'editor.js'], ['/editor.css', 'editor.css'], ['/icon.svg', 'icon.svg']]);
    let origin = '', timer;
    const server = createServer(async (req, res) => {
        const send = (status, value) => {
            res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(value));
        };
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        res.setHeader('Referrer-Policy', 'no-referrer');
        if ('http://' + req.headers.host !== origin)
            return send(403, null);
        const url = req.url ?? '', asset = assets.get(url);
        if (req.method === 'GET' && asset) {
            try {
                const bytes = readFileSync(new URL('../editor/' + asset, import.meta.url));
                res.writeHead(200, { 'Content-Type': (url === '/' ? 'text/html' : url.endsWith('svg') ? 'image/svg+xml' : url.endsWith('css') ? 'text/css' : 'text/javascript') + '; charset=utf-8' });
                res.end(bytes);
            }
            catch {
                send(500, 'Missing editor assets');
            }
            return;
        }
        if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-hud-editor'] !== token)
            return send(403, null);
        clearTimeout(timer);
        timer = setTimeout(close, url === '/close' ? 2500 : 120000);
        if (url === '/close' || url === '/ping')
            return send(200, true);
        if (url === '/init')
            return send(200, layoutDraft(config));
        if (url !== '/preview' && url !== '/save')
            return send(404, null);
        try {
            let body = '';
            req.setEncoding('utf8');
            for await (const chunk of req) {
                body += chunk;
                if (body.length > 8192)
                    return send(413, null);
            }
            const { layout, working, width } = JSON.parse(body);
            validateLayout(layout);
            const next = validateConfig({ ...config, nativeLayout: layout });
            if (url === '/preview') {
                if (!Number.isInteger(width) || width < 20 || width > 300)
                    return send(400, null);
                return send(200, preview(next, working === true, width));
            }
            if (!saveLayout(file, config, next))
                return send(409, null);
            config = next;
            send(200, true);
        }
        catch {
            send(400, null);
        }
    });
    function close() { clearTimeout(timer); server.close(); }
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
        close();
        throw Error('Cannot open HUD layout editor');
    }
    origin = 'http://127.0.0.1:' + address.port;
    const url = origin + '/#' + token;
    timer = setTimeout(close, 120000);
    if (!open || process.platform !== 'win32')
        console.log(url);
    else {
        console.log('Opening Codex HUD layout editor. Close the tab to stop the local server.');
        execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, error => { if (error)
            console.log(url); });
    }
}
