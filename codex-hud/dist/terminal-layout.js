import { emitKeypressEvents } from 'node:readline';
import { loadConfig } from './config.js';
import { fieldLabels, layoutDraft, preview, saveLayout } from './layout-editor.js';
import { menuLanguage, menuText } from './menu-help.js';
import { formats, quotaFormats, tokenFormats } from './statusline-layout.js';
import { colorize, displayWidth, frameUpdate, truncate, wrapFields } from './terminal-text.js';
const palette = ['', '#64dfb6', '#64b5ff', '#c29fff', '#ff85bd', '#ff7878', '#ffce68', '#e4ecea'];
const separators = ['│', '·', '/', '|', ''];
export function cycle(values, value, direction = 1) {
    const i = values.indexOf(value);
    return values[i < 0 ? 0 : (i + direction + values.length) % values.length];
}
export class TerminalLayout {
    config;
    initial;
    undo = [];
    layout;
    selected = 'context';
    working = false;
    constructor(config) {
        this.config = config;
        this.initial = layoutDraft(config);
        this.layout = this.initial.layout;
    }
    shown(key) { return this.layout.visibility[key] ?? this.initial.visible[key]; }
    get changed() { return this.undo.length > 0; }
    change(edit) {
        this.undo.push(structuredClone(this.layout));
        if (this.undo.length > 50)
            this.undo.shift();
        edit();
    }
    key(input, key) {
        const name = key.name;
        // Node also marks a standalone Escape as a meta key.
        if (name === 'escape')
            return 'cancel';
        if (key.ctrl)
            return name === 'c' ? 'cancel' : undefined;
        if (key.meta)
            return;
        if (name === 'q')
            return 'cancel';
        if (name === 's')
            return 'save';
        const { layout, selected } = this;
        const rows = layout.rows, row = rows.findIndex(list => list.includes(selected)), list = rows[row], index = list.indexOf(selected);
        if (name === 'up' || name === 'down')
            this.selected = cycle(rows.flat(), selected, name === 'up' ? -1 : 1);
        else if (name === 'v')
            this.working = !this.working;
        else if (name === 'u')
            this.layout = this.undo.pop() ?? layout;
        else if (name === 'r')
            this.change(() => { this.layout = structuredClone(this.initial.defaults); });
        else if (name === 'space')
            this.change(() => { layout.visibility[selected] = !this.shown(selected); });
        else if (name === 'tab')
            this.change(() => {
                list.splice(index, 1);
                rows[(row + (key.shift ? 2 : 1)) % 3].push(selected);
            });
        else if (input === '+' || input === '-' || input === '=') {
            const to = index + (input === '-' ? -1 : 1);
            if (to >= 0 && to < list.length)
                this.change(() => { list.splice(index, 1); list.splice(to, 0, selected); });
        }
        else if ((name === 'left' || name === 'right') && (selected === 'context' || selected === 'limits' || selected === 'last' || selected === 'session')) {
            this.change(() => {
                const step = name === 'left' ? -1 : 1;
                if (selected === 'context')
                    layout.context = cycle(formats, layout.context, step);
                else if (selected === 'limits')
                    layout.limits = cycle(quotaFormats, layout.limits, step);
                else
                    layout[selected] = cycle(tokenFormats, layout[selected] ?? 'icon', step);
                layout.visibility[selected] = true;
            });
        }
        else if (name === 'c')
            this.change(() => {
                const next = cycle(palette, layout.colors[selected] ?? '');
                if (next)
                    layout.colors[selected] = next;
                else
                    delete layout.colors[selected];
            });
        else if (input === '[' || input === ']')
            this.change(() => { layout.barLength = Math.min(20, Math.max(2, layout.barLength + (input === '[' ? -1 : 1))); });
        else if (input === ',')
            this.change(() => { layout.separator = cycle(separators, layout.separator); });
    }
    screen(columns, height, color, embedded = false) {
        const width = Math.max(1, columns - 1), language = menuLanguage(this.config.language);
        const lang = language === 'en' ? 2 : language === 'zh-Hant' ? 1 : 0;
        const t = (en, zh, tw = zh) => [zh, tw, en][lang];
        const label = (key) => fieldLabels[key === 'reset' ? 'resetTime' : key][lang];
        const ink = (text, tone) => colorize(text, tone, color);
        const accent = '#64dfb6';
        const { layout, selected } = this;
        const title = 'Codex HUD  /  ' + t('Layout', '布局', '佈局') + (this.undo.length ? ' *' : '') + '   ' + t('Sample', '模拟', '模擬') + ' · ' +
            (this.working ? t('Working', '工作中') : t('Idle', '空闲', '閒置'));
        const help = wrapFields([
            t('↑↓ Select', '↑↓ 选择', '↑↓ 選擇'), t('←→ Format', '←→ 样式', '←→ 樣式'), t('Space Show/hide', '空格 显隐', '空格 顯隱'),
            t('−/+ Move', '−/+ 排序'), t('Tab Row', 'Tab 换行', 'Tab 換行'), t('C Color', 'C 颜色', 'C 色彩'),
            t('[] Bar', '[] 条长', '[] 條長') + ' ' + layout.barLength, t(', Separator', ', 分隔') + ' ' + (layout.separator || '∅'),
            ...(embedded ? [t('Esc Back', 'Esc 返回')] : []), t('V Preview', 'V 预览', 'V 預覽'), t('U Undo', 'U 撤销', 'U 復原'), t('R Reset', 'R 重置'), t('S Save', 'S 保存', 'S 儲存'), t('Q Cancel', 'Q 取消')
        ], width);
        if (width < 34 || height < help.length + 7) {
            return [truncate(t('Enlarge terminal · Q Cancel', '请放大终端 · Q 取消', '請放大終端 · Q 取消'), width)];
        }
        const lines = [ink(truncate(title, width), accent)];
        const sample = preview({ ...this.config, nativeLayout: layout }, this.working, width);
        for (const row of sample)
            lines.push(row.map(part => ink(part.text, part.color ?? 'dim')).join(''));
        while (lines.length < 4)
            lines.push('');
        const fields = layout.rows.flat(), at = fields.indexOf(selected);
        const count = Math.min(fields.length, height - lines.length - help.length - 1);
        const start = Math.max(0, Math.min(fields.length - count, at - Math.floor(count / 2)));
        const rowNumber = layout.rows.findIndex(list => list.includes(selected)) + 1;
        const status = ' ' + (lang === 2 ? 'Row ' + rowNumber : '第 ' + rowNumber + ' 行') + '   ' + (at + 1) + '/' + fields.length + ' ';
        lines.push(ink(status + '─'.repeat(width - displayWidth(status)), 'dim'));
        for (const field of fields.slice(start, start + count)) {
            const current = field === selected;
            const row = layout.rows.findIndex(list => list.includes(field));
            const prefix = (current ? '› ' : '  ') + (this.shown(field) ? '[x] ' : '[ ] ') + (row + 1) + '.' + String(layout.rows[row].indexOf(field) + 1).padStart(2, '0') + '  ';
            const mode = field === 'context' || field === 'limits' || field === 'last' || field === 'session' ? ' ‹ ' + label(layout[field] ?? 'icon') + ' ›' : '';
            const tone = layout.colors[field];
            const text = prefix + label(field) + mode + (tone ? '  ' + tone : '');
            lines.push(ink(truncate(text, width), current ? accent : !this.shown(field) ? 'dim' : tone ?? ''));
        }
        return lines.concat(help.map(text => ink(text, 'cyan')));
    }
}
export async function runTerminal(draft) {
    const { stdin, stdout } = process;
    if (!stdin.isTTY || !stdout.isTTY)
        throw Error('Use an interactive terminal or ask Codex to open hud-configure.');
    const raw = stdin.isRaw;
    let previous = [];
    function draw(force = false) {
        const lines = draft.screen(stdout.columns, stdout.rows, !process.env.NO_COLOR);
        stdout.write(frameUpdate(previous, lines, stdout.rows, force, stdout.columns));
        previous = lines;
    }
    let done;
    const result = new Promise(resolve => { done = resolve; });
    let finished = false;
    function press(input, key) {
        if (finished)
            return;
        const action = draft.key(input, key);
        if (action) {
            finished = true;
            done(action);
        }
        else
            draw();
    }
    const cancel = () => press('', { ctrl: true, name: 'c' });
    const resize = () => draw(true);
    try {
        emitKeypressEvents(stdin);
        stdin.setRawMode(true);
        stdin.on('keypress', press);
        stdin.on('end', cancel);
        stdout.on('resize', resize);
        process.on('SIGINT', cancel);
        process.on('SIGTERM', cancel);
        stdout.write('\x1b[?1049h\x1b[?25l');
        draw(true);
        return await result;
    }
    finally {
        stdin.off('keypress', press);
        stdin.off('end', cancel);
        stdout.off('resize', resize);
        process.off('SIGINT', cancel);
        process.off('SIGTERM', cancel);
        stdin.setRawMode(raw);
        stdin.pause();
        stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l');
    }
}
export async function editTerminalLayout(file) {
    const original = loadConfig(file), draft = new TerminalLayout(original);
    const copy = menuText(menuLanguage(original.language));
    const save = await runTerminal(draft) === 'save';
    if (save && !saveLayout(file, original, { ...original, nativeLayout: draft.layout })) {
        throw Error('Configuration changed elsewhere. Reopen the layout editor to avoid overwriting it.');
    }
    console.log(save ? copy.saved : copy.cancelled);
}
