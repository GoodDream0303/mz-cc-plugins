import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { runText } from './subprocess.js';
const market = 'mz-cc-plugins';
const pluginId = 'codex-hud@' + market;
const provider = 'mz-codex-hud';
// Resolve the native executable or the official npm entry without invoking
// PowerShell aliases, command wrappers or an interactive shell.
function onPath(names) {
    for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
        if (!path.isAbsolute(directory))
            continue;
        for (const name of names) {
            const candidate = path.join(directory, name);
            if (fs.existsSync(candidate))
                return candidate;
        }
    }
}
async function installation() {
    const unknown = { installed: null, enabled: null, installedVersion: null };
    const exe = onPath(process.platform === 'win32' ? ['codex.exe', 'codex.cmd'] : ['codex']);
    if (!exe)
        return { ...unknown, registrationError: 'Codex CLI not found' };
    try {
        const args = ['plugin', 'list', '--marketplace', market, '--json'];
        const npm = exe.toLowerCase().endsWith('.cmd');
        if (npm)
            args.unshift(path.join(path.dirname(exe), 'node_modules', '@openai', 'codex', 'bin', 'codex.js'));
        const result = await runText(npm ? process.execPath : exe, args, { timeout: 8000, maxBuffer: 4 * 1024 * 1024 });
        const records = JSON.parse(result.replace(/^\uFEFF/, '')).installed.filter((item) => item.pluginId === pluginId);
        if (!records.length)
            return { installed: false, enabled: false, installedVersion: null };
        const [item] = records;
        if (records.length !== 1 || typeof item.installed !== 'boolean' || typeof item.enabled !== 'boolean')
            return { ...unknown, registrationError: 'Ambiguous plugin registration' };
        return { installed: item.installed, enabled: item.enabled, installedVersion: item.version ?? null };
    }
    catch {
        return { ...unknown, registrationError: 'Could not read Codex plugin list' };
    }
}
async function hostState() {
    const unknown = { selected: null, runningVersions: null };
    const python = onPath(process.platform === 'win32' ? ['python.exe'] : ['python3']);
    if (!python || path.basename(path.dirname(python)).toLowerCase() === 'windowsapps')
        return { ...unknown, inspectionError: 'Python unavailable' };
    try {
        const script = fileURLToPath(new URL('../bin/inspect-provider.py', import.meta.url));
        const result = await runText(python, ['-I', '-B', script], { timeout: 4000, maxBuffer: 16384 });
        return JSON.parse(result);
    }
    catch {
        return { ...unknown, inspectionError: 'Could not inspect Codex host' };
    }
}
export async function doctor(file) {
    loadConfig(file);
    const manifest = JSON.parse(fs.readFileSync(new URL('../.codex-plugin/plugin.json', import.meta.url), 'utf8'));
    const mcp = JSON.parse(fs.readFileSync(new URL('../.mcp.json', import.meta.url), 'utf8')).mcpServers[provider];
    if (manifest.mcpServers !== './.mcp.json' || mcp?.command !== 'node' || mcp.args?.[0] !== './dist/statusline-server.js' || mcp.cwd !== '.')
        throw Error('Invalid status line registration');
    fs.accessSync(new URL('./statusline-server.js', import.meta.url));
    const [registration, host] = await Promise.all([installation(), hostState()]);
    return { version: manifest.version, node: process.version, config: fs.existsSync(file) ? 'valid' : 'defaults',
        provider, entry: 'present', ...registration, ...host };
}
