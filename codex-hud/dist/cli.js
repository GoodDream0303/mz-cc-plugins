import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createInterface } from 'node:readline/promises';
import { configPath, importClaude, loadConfig, saveConfig, set } from './config.js';
import { parseArgs } from 'node:util';
const help = `mz-codex-hud
  layout [--terminal | --no-open]
  configure
  config show
  config set KEY VALUE
  import-claude [--path CONFIG] [--yes]
  doctor
Choose Codex HUD in /statusline. Use --config FILE to select a HUD configuration.`;
export async function main(args = process.argv.slice(2)) {
    const [command = 'help', ...rest] = args;
    if (['help', '--help', '-h'].includes(command)) {
        if (rest.length)
            throw Error('Unexpected help arguments');
        console.log(help);
        return;
    }
    if (!['layout', 'configure', 'config', 'import-claude', 'doctor'].includes(command))
        throw Error('Unknown command: ' + command);
    const { values, positionals, tokens } = parseArgs({ args: rest, allowPositionals: command === 'config', tokens: true, options: {
            config: { type: 'string' },
            ...(command === 'layout' ? { terminal: { type: 'boolean' }, 'no-open': { type: 'boolean' } } : {}),
            ...(command === 'import-claude' ? { path: { type: 'string' }, yes: { type: 'boolean' } } : {})
        } });
    const seen = new Set();
    for (const token of tokens) {
        if (token.kind !== 'option')
            continue;
        if (seen.has(token.name))
            throw Error('Duplicate option: --' + token.name);
        seen.add(token.name);
        if (token.value !== undefined && !token.value.trim())
            throw Error('Expected a path for --' + token.name);
    }
    const file = values.config ?? configPath();
    switch (command) {
        case 'layout': {
            if (values.terminal) {
                if (values['no-open'])
                    throw Error('Choose --terminal or --no-open');
                const { editTerminalLayout } = await import('./terminal-layout.js');
                await editTerminalLayout(file);
                return;
            }
            const { openLayoutEditor } = await import('./layout-editor.js');
            await openLayoutEditor(file, !values['no-open']);
            return;
        }
        case 'configure': {
            const { openConfigCenter } = await import('./config-center.js');
            await openConfigCenter(file);
            return;
        }
        case 'config': {
            const [action, key, raw] = positionals;
            if (action === 'show' && positionals.length === 1) {
                console.log(JSON.stringify(loadConfig(file), null, 2));
                return;
            }
            if (action !== 'set' || !key || positionals.length !== 3)
                throw Error('Use config show or config set KEY VALUE');
            let value = raw;
            try {
                value = JSON.parse(raw);
            }
            catch { /* Plain text is also accepted. */ }
            saveConfig(file, set(loadConfig(file), key, value));
            console.log('Saved ' + key);
            return;
        }
        case 'import-claude': {
            const source = typeof values.path === 'string' ? values.path : path.join(os.homedir(), '.claude', 'plugins', 'claude-hud', 'config.json');
            const { config, report } = importClaude(JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, '')));
            console.log(JSON.stringify(report, null, 2));
            let yes = values.yes === true;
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
            const { doctor } = await import('./doctor.js');
            console.log(JSON.stringify(await doctor(file), null, 2));
            return;
        }
    }
}
