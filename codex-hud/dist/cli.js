import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createInterface } from 'node:readline/promises';
import { configPath, importClaude, loadConfig, saveConfig, set } from './config.js';
import { listSessions, codexHome } from './sessions.js';
import { sanitize } from './terminal-text.js';
function option(args, key) { const i = args.indexOf(key); return i >= 0 ? args[i + 1] : args.find(v => v.startsWith(key + '='))?.slice(key.length + 1); }
function configFile(args) { return option(args, '--config') ?? configPath(); }
export async function main(args = process.argv.slice(2)) {
    const command = args[0] ?? 'help', rest = args.slice(1);
    switch (command) {
        case 'list': {
            const sessions = await listSessions(option(rest, '--sessions-root') ?? path.join(codexHome(), 'sessions'));
            for (const s of sessions)
                if (!s.parentId)
                    console.log(s.id + '  ' + sanitize(s.cwd));
            return;
        }
        case 'layout': {
            if (rest.includes('--terminal')) {
                if (rest.includes('--no-open'))
                    throw Error('Choose --terminal or --no-open');
                const { editTerminalLayout } = await import('./terminal-layout.js');
                await editTerminalLayout(configFile(rest));
                return;
            }
            const { openLayoutEditor } = await import('./layout-editor.js');
            await openLayoutEditor(configFile(rest), !rest.includes('--no-open'));
            return;
        }
        case 'configure': {
            if (rest.includes('--plain')) {
                const { configure } = await import('./config-menu.js');
                await configure(configFile(rest));
                return;
            }
            const { openConfigCenter } = await import('./config-center.js');
            await openConfigCenter(configFile(rest));
            return;
        }
        case 'config': {
            const file = configFile(rest);
            if (rest[0] === 'set') {
                if (!rest[1] || rest[2] === undefined)
                    throw new Error('config set <key> <JSON value>');
                let value = rest[2];
                try {
                    value = JSON.parse(rest[2]);
                }
                catch { }
                saveConfig(file, set(loadConfig(file), rest[1], value));
                console.log('Saved ' + rest[1]);
            }
            else
                console.log(JSON.stringify(loadConfig(file), null, 2));
            return;
        }
        case 'import-claude': {
            const file = configFile(rest);
            const source = option(rest, '--path') ?? path.join(os.homedir(), '.claude', 'plugins', 'claude-hud', 'config.json');
            const { config, report } = importClaude(JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, '')));
            console.log(JSON.stringify(report, null, 2));
            let yes = rest.includes('--yes');
            if (!yes && process.stdin.isTTY) {
                const rl = createInterface({ input: process.stdin, output: process.stdout });
                try {
                    yes = (await rl.question('Save imported configuration? [y/N] ')).toLowerCase() === 'y';
                }
                finally {
                    rl.close();
                }
            }
            if (yes) {
                saveConfig(file, config);
                console.log('Imported ' + file);
            }
            else
                console.log('Preview only; use --yes to save the import');
            return;
        }
        case 'doctor': {
            const file = configFile(rest);
            loadConfig(file);
            const manifest = JSON.parse(fs.readFileSync(new URL('../.codex-plugin/plugin.json', import.meta.url), 'utf8'));
            const mcp = JSON.parse(fs.readFileSync(new URL('../.mcp.json', import.meta.url), 'utf8')).mcpServers['mz-codex-hud'];
            if (mcp?.command !== 'node' || mcp.args?.[0] !== './dist/statusline-server.js' || mcp.cwd !== '.')
                throw Error('Invalid status line registration');
            fs.accessSync(new URL('./statusline-server.js', import.meta.url));
            console.log(JSON.stringify({ version: manifest.version, node: process.version, config: fs.existsSync(file) ? 'valid' : 'defaults',
                provider: 'mz-codex-hud', entry: 'present', selection: 'Check Codex HUD in /statusline' }, null, 2));
            return;
        }
        case 'help':
        case '--help':
        case '-h':
            console.log('mz-codex-hud\n  layout [--terminal | --no-open]\n  configure [--plain]\n  config show | config set KEY VALUE\n  import-claude [--path CONFIG] [--yes]\n  list [--sessions-root DIRECTORY]\n  doctor\nChoose Codex HUD in /statusline. Use --config FILE to select a HUD configuration.');
            return;
        default: throw new Error('Unknown command: ' + command);
    }
}
