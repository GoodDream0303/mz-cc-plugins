import { isDeepStrictEqual } from 'node:util';
import { definitions, get, loadConfig, preferenceValue, preset, resetAppearance, set } from './config.js';
import { menuLanguage, menuOptionAvailable, menuText, optionHelp } from './menu-help.js';
import { openLayoutEditor, preview, saveLayout } from './layout-editor.js';
import { cycle, runTerminal, TerminalLayout } from './terminal-layout.js';
import { colorize, sanitize, truncate, wrapFields } from './terminal-text.js';
const categories = [
    ['Layout editor', '布局编辑器', '佈局編輯器'],
    ['Display & presets', '显示与预设', '顯示與預設'],
    ['Colors & theme', '颜色与主题', '色彩與主題'],
    ['Git settings', 'Git 设置', 'Git 設定'],
    ['Limits & alerts', '额度与告警', '額度與警示'],
    ['Language', '语言设置', '語言設定'],
    ['Mode & pane', '运行模式与窗格', '執行模式與窗格'],
    ['Browser editor', '浏览器可视化配置', '瀏覽器視覺化設定'],
    ['Reset appearance', '恢复默认外观', '還原預設外觀']
];
const available = definitions.filter(d => menuOptionAvailable(d) || d.key === 'colors.usageWarning');
function options(...keys) {
    return keys.map(key => available.find(d => d.key === key));
}
// Field visibility, ordering and format live in the layout editor.
const groups = {
    2: options('lineLayout', 'maxWidth', 'pathLevels', 'display.showEffortLevel', 'display.effortFormat', 'display.modelFormat', 'display.modelOverride', 'display.providerName', 'display.customLine', 'display.timeFormat', 'display.hourCycle', 'display.showClockSeconds'),
    3: available.filter(d => d.section === 'colors'),
    4: available.filter(d => d.section === 'git' && d.key !== 'gitStatus.enabled'),
    5: options('display.showFiveHourUsage', 'display.showSevenDayUsage', 'display.usageThreshold', 'display.sevenDayThreshold', 'display.contextWarningThreshold', 'display.contextCriticalThreshold'),
    6: options('language'),
    7: [...options('host.autoStart', 'host.psmuxPath'), ...available.filter(d => d.section === 'terminal')]
};
const presets = ['minimal', 'essential', 'full'];
export class ConfigCenter {
    original;
    config;
    home = 0;
    section = 0;
    index = 0;
    editor;
    input;
    message = '';
    working = false;
    constructor(original) {
        this.original = original;
        this.config = original;
    }
    get changed() { return !isDeepStrictEqual(this.original, this.config); }
    get language() { return menuLanguage(this.config.language); }
    t(en, zh, tw = zh) { return this.language === 'en' ? en : this.language === 'zh-Hant' ? tw : zh; }
    back() {
        if (this.editor) {
            if (this.editor.changed)
                this.config = { ...this.config, nativeLayout: this.editor.layout };
            this.working = this.editor.working;
            this.editor = undefined;
        }
        this.section = 0;
        this.index = 0;
        this.message = '';
    }
    enter(n) {
        this.home = n - 1;
        this.section = n;
        this.index = 0;
        if (n === 1) {
            this.editor = new TerminalLayout(this.config);
            this.editor.working = this.working;
        }
        if (n === 8 && !this.changed)
            return 'browser';
    }
    edit(d, value) {
        try {
            this.config = set(this.config, d.key, value);
            this.input = undefined;
        }
        catch {
            this.message = this.t('Invalid value', '输入值无效', '輸入值無效') + ' · ' + d.key;
        }
    }
    key(input, key) {
        this.message = '';
        const name = key.name, enter = name === 'return' || name === 'enter';
        if (key.ctrl)
            return name === 'c' ? 'cancel' : undefined;
        if (this.input !== undefined) {
            if (name === 'escape') {
                this.input = undefined;
                return;
            }
            if (name === 'backspace') {
                this.input = Array.from(this.input).slice(0, -1).join('');
                return;
            }
            if (enter) {
                const raw = this.input.trim();
                if (!raw) {
                    this.input = undefined;
                    return;
                }
                const d = groups[this.section][this.index];
                const value = raw === '""' ? '' : d.kind === 'number' || d.kind === 'color' && /^\d+$/.test(raw) ? Number(raw) : raw;
                this.edit(d, value);
                return;
            }
            if (input && !key.meta && this.input.length < 1000)
                this.input += sanitize(input);
            return;
        }
        if (name === 'escape') {
            if (!this.section)
                return 'cancel';
            this.back();
            return;
        }
        if (key.meta)
            return;
        if (name === 'q')
            return 'cancel';
        if (name === 's') {
            if (this.section === 8)
                return 'browser';
            this.back();
            return 'save';
        }
        if (this.editor) {
            this.editor.key(input, key);
            return;
        }
        if (name === 'v') {
            this.working = !this.working;
            return;
        }
        const step = name === 'up' || name === 'left' ? -1 : 1;
        if (this.section === 0) {
            if (input && /^[1-9]$/.test(input))
                return this.enter(Number(input));
            if (enter)
                return this.enter(this.home + 1);
            if (name === 'up' || name === 'down')
                this.home = (this.home + step + categories.length) % categories.length;
            return;
        }
        if (this.section === 8)
            return;
        if (this.section === 9) {
            if (name === 'y') {
                this.config = resetAppearance(this.config);
                this.back();
            }
            return;
        }
        const items = groups[this.section], count = items.length + (this.section === 2 ? presets.length : 0);
        if (name === 'up' || name === 'down') {
            this.index = (this.index + step + count) % count;
            return;
        }
        if (!enter && name !== 'space' && name !== 'left' && name !== 'right')
            return;
        if (this.index >= items.length) {
            if (enter)
                this.config = preset(presets[this.index - items.length], this.config);
            return;
        }
        const d = items[this.index], current = get(this.config, d.key);
        if (d.kind === 'boolean')
            this.edit(d, !current);
        else if (d.choices)
            this.edit(d, cycle(d.choices, current, step));
        else if (enter)
            this.input = '';
    }
    screen(columns, height, color) {
        if (this.editor)
            return this.editor.screen(columns, height, color, true);
        const width = Math.max(1, columns - 1), t = this.t.bind(this);
        const ink = (s, tone) => colorize(truncate(s, width), tone, color);
        const accent = '#64dfb6';
        const category = (i) => t(...categories[i]);
        const title = this.section ? category(this.section - 1) : t('Configuration', '配置中心', '設定中心');
        const lines = [ink('Codex HUD  /  ' + title + (this.changed ? ' *' : ''), accent)];
        if (width < 34 || height < 11)
            return [ink(t('Enlarge terminal · Q Cancel', '请放大终端 · Q 取消', '請放大終端 · Q 取消'), accent)];
        const sample = preview(this.config, this.working, width);
        for (const row of sample)
            lines.push(row.map(p => colorize(p.text, p.color ?? 'dim', color)).join(''));
        while (lines.length < 4)
            lines.push('');
        lines.push(ink('─'.repeat(width), 'dim'));
        if (this.section === 8 || this.section === 9) {
            const prompt = this.section === 8 ?
                t('Unsaved changes. S saves and opens the browser. Esc goes back.', '有未保存的修改。S 保存并打开浏览器，Esc 返回。', '有未儲存的變更。S 儲存並開啟瀏覽器，Esc 返回。') :
                t('Y resets appearance in the draft. Language and startup are kept. Esc goes back.', 'Y 将草稿外观恢复默认，保留语言和启动设置。Esc 返回。', 'Y 將草稿外觀還原預設，保留語言與啟動設定。Esc 返回。');
            return lines.concat(wrapFields([prompt], width));
        }
        const copy = menuText(this.language);
        const help = this.input !== undefined ? [t('Enter apply · Esc back · "" clears text', 'Enter 应用 · Esc 返回 · "" 清空文本', 'Enter 套用 · Esc 返回 · "" 清空文字')] :
            [this.section ? t('↑↓ Select · ←→ Change · Enter edit', '↑↓ 选择 · ←→ 更改 · Enter 编辑', '↑↓ 選擇 · ←→ 變更 · Enter 編輯') :
                    t('↑↓ Select · Enter open · 1–9', '↑↓ 选择 · Enter 打开 · 1–9', '↑↓ 選擇 · Enter 開啟 · 1–9'),
                ...(this.section ? [t('Esc Back', 'Esc 返回')] : []), t('V Preview', 'V 预览', 'V 預覽'), t('S Save', 'S 保存', 'S 儲存'), t('Q Cancel', 'Q 取消')];
        const footer = wrapFields(help, width).map(s => ink(s, 'cyan'));
        let rows, current = this.home;
        if (this.section === 0)
            rows = categories.map((_, i) => (i + 1) + '. ' + category(i));
        else {
            current = this.index;
            const items = groups[this.section];
            rows = items.map(d => {
                const option = optionHelp(d, this.language), v = preferenceValue(this.config, d.key);
                if (d.key === 'host.autoStart') {
                    const mode = v === 'disabled' ? t('Native', '原生') : v === 'enabled' ? t('Pane', '窗格') : t('Inherit', '继承', '繼承');
                    return t('Startup mode', '启动模式', '啟動模式') + '   ' + mode;
                }
                const value = typeof v === 'boolean' ? (v ? copy.on : copy.off) : option.choices.find(c => c.value === v)?.label ?? String(v);
                return option.label + '   ' + (value || '—');
            });
            if (this.section === 2)
                rows.push(...presets.map(p => t('Preset', '预设', '預設') + ' · ' + p));
            const d = items[current];
            if (this.input !== undefined)
                footer.unshift(ink('> ' + this.input + '▏', accent));
            const info = d ? optionHelp(d, this.language) : undefined;
            const detail = this.message || (d?.key === 'host.autoStart'
                ? t('Native → /statusline → Codex HUD · Pane → Default status line', '原生 → /statusline → Codex HUD · 窗格 → 默认状态栏', '原生 → /statusline → Codex HUD · 窗格 → 預設狀態列')
                : info ? info.effect : copy.presetHelp);
            const hint = d && this.input !== undefined && !this.message ? d.key + ' · ' + copy.example + ' ' + JSON.stringify(info?.example) +
                (d.min !== undefined ? ' [' + d.min + '–' + d.max + ']' : '') : detail;
            footer.unshift(ink(hint, this.message ? 'red' : 'yellow'));
        }
        const count = Math.max(1, height - lines.length - footer.length);
        const start = Math.max(0, Math.min(rows.length - count, current - Math.floor(count / 2)));
        for (let i = start; i < Math.min(start + count, rows.length); i++) {
            lines.push(ink((i === current ? '› ' : '  ') + rows[i], i === current ? accent : ''));
        }
        return [...lines, ...footer];
    }
}
export async function openConfigCenter(file) {
    const original = loadConfig(file), center = new ConfigCenter(original);
    const action = await runTerminal(center);
    const copy = menuText(menuLanguage(center.config.language));
    if (action === 'cancel') {
        console.log(copy.cancelled);
        return;
    }
    if (center.changed) {
        if (!saveLayout(file, original, center.config))
            throw Error('Configuration changed elsewhere. Reopen the configuration center.');
        console.log(copy.saved);
    }
    if (action === 'browser')
        await openLayoutEditor(file);
}
