import fs from 'node:fs/promises';
import { StringDecoder } from 'node:string_decoder';
import { createHash } from 'node:crypto';
import { emptySnapshot } from './types.js';
import { AgentTracker } from './agents.js';
import { toolOutput } from './tool-output.js';
import { toolDetails, commandDetails, structuredCommandDetails, isAgentAction, toolCategory } from './tool-details.js';
import { ImageRecord } from './image-record.js';
import { sanitize, truncate } from './terminal-text.js';
const MAX_LINE = 2 * 1024 * 1024;
const READ_CHUNK = 64 * 1024;
const FILE_CHANGE_COMPLETION = /^\{"timestamp":"[\d:T.Z+-]+",(?:"ordinal":\d+,)?"type":"event_msg","payload":\{"type":"item_completed",(?:"(?:thread_id|turn_id)":"[a-f0-9-]{36}",){0,2}"item":\{"type":"FileChange",/;
const safe = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function count(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0; }
function tokens(v) { return { input: count(v.input_tokens), cached: count(v.cached_input_tokens), output: count(v.output_tokens), reasoning: count(v.reasoning_output_tokens), total: typeof v.total_tokens === 'number' ? count(v.total_tokens) : count(v.input_tokens) + count(v.output_tokens) }; }
function text(v, max = 200) { return typeof v === 'string' ? v.slice(0, max) : undefined; }
function parse(v) { if (typeof v !== 'string' || v.length > MAX_LINE)
    return null; try {
    return JSON.parse(v);
}
catch {
    return null;
} }
async function fingerprint(handle, start, length) {
    const bytes = Buffer.alloc(length);
    let used = 0;
    while (used < length) {
        const { bytesRead } = await handle.read(bytes, used, length - used, start + used);
        if (!bytesRead)
            break;
        used += bytesRead;
    }
    return used + ':' + createHash('sha256').update(bytes.subarray(0, used)).digest('hex');
}
export class SessionReader {
    file;
    sessionId;
    offset = 0;
    identity = '';
    mtime = 0;
    carry = '';
    decoder = new StringDecoder('utf8');
    snapshot;
    agents;
    mismatch = false;
    absolute = false;
    discard = false;
    canonicalCompleted = new Set();
    prefix;
    checkpoint;
    imageRecord;
    canonicalTools = new Set();
    canonicalActions = new Set();
    processTools = new Map();
    pollTargets = new Map();
    constructor(file, sessionId) {
        this.file = file;
        this.sessionId = sessionId;
        this.snapshot = emptySnapshot(sessionId);
        this.agents = new AgentTracker(this.snapshot.agents, sessionId);
    }
    matchedHeader;
    get verifiedSession() { return this.matchedHeader === true && !this.mismatch; }
    agentActivityAt(id) { return this.agents.activityAt(id); }
    agentTiming(id) { return this.agents.timing(id); }
    reset() { this.matchedHeader = undefined; this.offset = 0; this.carry = ''; this.decoder = new StringDecoder('utf8'); this.snapshot = emptySnapshot(this.sessionId); this.agents = new AgentTracker(this.snapshot.agents, this.sessionId); this.mismatch = false; this.absolute = false; this.discard = false; this.canonicalCompleted.clear(); this.canonicalTools.clear(); this.canonicalActions.clear(); this.processTools.clear(); this.pollTargets.clear(); this.prefix = undefined; this.checkpoint = undefined; this.imageRecord = undefined; }
    isUnusedOverflow(line) {
        // FileChange completion events carry diffs that the HUD does not use.
        // Match the Codex writer's record header before inspecting the large body.
        return !this.imageRecord && line.length > MAX_LINE && FILE_CHANGE_COMPLETION.test(line.slice(0, 512));
    }
    line(line) {
        const first = this.matchedHeader === undefined;
        if (first)
            this.matchedHeader = false;
        if (this.discard) {
            this.discard = false;
            this.imageRecord = undefined;
            return;
        }
        if (this.isUnusedOverflow(line))
            return;
        const image = this.imageRecord ?? (line.length > MAX_LINE ? new ImageRecord(MAX_LINE) : undefined);
        this.imageRecord = undefined;
        if (image) {
            image.write(line);
            const projected = image.finish();
            if (projected === undefined) {
                this.error('oversized record ignored');
                return;
            }
            line = projected;
        }
        try {
            const record = JSON.parse(line);
            if (first)
                this.matchedHeader = record?.type === 'session_meta' && record.payload?.id === this.sessionId;
            this.apply(record);
        }
        catch { /* a partially damaged record does not invalidate earlier telemetry */ }
    }
    async unchanged(hash) {
        for (const point of [this.prefix, this.checkpoint])
            if (point && await hash(point.start, point.length) !== point.digest)
                return false;
        return true;
    }
    async read() {
        const handle = await fs.open(this.file, 'r');
        try {
            const stat = await handle.stat();
            const identity = stat.dev + ':' + stat.ino + ':' + stat.birthtimeMs;
            if (identity !== this.identity || stat.size < this.offset || (stat.mtimeMs !== this.mtime && stat.size === this.offset && this.offset > 0))
                this.reset();
            const phase = () => { const digests = new Map(); return (start, length) => { const key = start + ':' + length; let digest = digests.get(key); if (!digest) {
                digest = fingerprint(handle, start, length);
                digests.set(key, digest);
            } return digest; }; };
            let beforeHash = phase();
            if (this.offset && !await this.unchanged(beforeHash)) {
                this.reset();
                beforeHash = phase();
            }
            this.identity = identity;
            this.mtime = stat.mtimeMs;
            const prefixLength = Math.min(stat.size, 4096), before = await beforeHash(0, prefixLength);
            let buffer;
            while (this.offset < stat.size) {
                buffer ??= Buffer.alloc(READ_CHUNK);
                const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, stat.size - this.offset), this.offset);
                if (!bytesRead)
                    break;
                this.offset += bytesRead;
                this.consume(this.decoder.write(buffer.subarray(0, bytesRead)));
            }
            // Hash anchors, not raw log text, are retained. Revalidate across the read too.
            const afterHash = phase();
            if (await afterHash(0, prefixLength) !== before || !await this.unchanged(afterHash)) {
                this.reset();
                this.error('Session log changed during read; retrying');
                return structuredClone(this.snapshot);
            }
            const length = Math.min(this.offset, 4096), start = this.offset - length;
            this.prefix = { start: 0, length: prefixLength, digest: before };
            this.checkpoint = { start, length, digest: await afterHash(start, length) };
            return structuredClone(this.snapshot);
        }
        finally {
            await handle.close();
        }
    }
    consume(chunk) {
        // Scan each decoded chunk once, even when a single record spans many reads.
        let start = 0;
        for (let end = chunk.indexOf('\n'); end !== -1; end = chunk.indexOf('\n', start)) {
            this.line(this.carry + chunk.slice(start, end));
            this.carry = '';
            start = end + 1;
        }
        if (this.discard || start === chunk.length)
            return;
        const previous = this.carry.length;
        this.carry += chunk.slice(start);
        // Recognize common inline images early. The streaming parser still validates
        // the JSON and enforces the original limit on the retained fields.
        if (!this.imageRecord && this.carry.length <= MAX_LINE) {
            if (previous >= READ_CHUNK || this.carry.length < READ_CHUNK)
                return;
            if (!/[{,]\s*"image_url"\s*:\s*"data:image\//.test(this.carry))
                return;
        }
        if (this.isUnusedOverflow(this.carry)) {
            this.carry = '';
            this.discard = true;
            return;
        }
        this.imageRecord ??= new ImageRecord(MAX_LINE);
        this.imageRecord.write(this.carry);
        this.carry = '';
        if (this.imageRecord.failed) {
            this.imageRecord = undefined;
            this.discard = true;
            this.error('oversized record ignored');
        }
    }
    error(message) { if (!this.snapshot.errors.includes(message))
        this.snapshot.errors.push(message); this.snapshot.errors = this.snapshot.errors.slice(-5); }
    commentary(p) {
        if (this.snapshot.status !== 'working' || p.phase !== 'commentary' || p.channel && p.channel !== 'commentary')
            return;
        const value = p.type === 'agent_message' ? text(p.message, 4096) : Array.isArray(p.content) ? p.content.slice(0, 16).filter(safe).filter(v => ['output_text', 'Text'].includes(v.type)).map(v => text(v.text, 4096) ?? '').join(' ').slice(0, 4096) : undefined;
        if (!value)
            return;
        const message = truncate(sanitize(value.replace(/\s+/g, ' ')).trim(), 4096);
        if (message)
            this.snapshot.progress = { ...this.snapshot.progress, message };
    }
    apply(record) {
        if (!safe(record) || !safe(record.payload))
            return;
        const p = record.payload;
        const type = record.type;
        if (type === 'session_meta') {
            const id = p.id ?? p.session_id;
            if (id && id !== this.sessionId) {
                this.mismatch = true;
                this.snapshot = emptySnapshot(this.sessionId);
                this.error('session identity mismatch');
                return;
            }
            this.snapshot.parentId = text(p.source?.subagent?.thread_spawn?.parent_thread_id);
            this.snapshot.cwd = text(p.cwd, 32768);
            this.snapshot.startedAt = text(p.timestamp ?? record.timestamp);
            this.snapshot.version = text(p.cli_version);
            this.snapshot.sessionName = text(p.title ?? p.name ?? p.slug);
            return;
        }
        if (this.mismatch)
            return;
        if (p.session_id && p.session_id !== this.sessionId)
            return;
        if (type === 'event_msg' && this.agents.event(p, record.timestamp))
            return;
        if (p.thread_id && p.thread_id !== this.sessionId)
            return;
        if (type === 'turn_context') {
            this.snapshot.model = text(p.model);
            this.snapshot.effort = text(p.effort ?? p.reasoning_effort);
            if (typeof p.cwd === 'string')
                this.snapshot.cwd = text(p.cwd, 32768);
            if (typeof p.model_provider === 'string')
                this.snapshot.provider = text(p.model_provider);
            return;
        }
        if (type === 'token_usage_record' && !this.absolute) {
            const usage = p.thread_token_usage;
            if (safe(usage))
                this.snapshot.totals = tokens(usage);
            return;
        }
        if (type === 'response_item') {
            this.item(p, record.timestamp);
            return;
        }
        if (type !== 'event_msg')
            return;
        switch (p.type) {
            case 'token_count': {
                if (safe(p.info)) {
                    if (safe(p.info.total_token_usage)) {
                        this.snapshot.totals = tokens(p.info.total_token_usage);
                        this.absolute = true;
                    }
                    if (safe(p.info.last_token_usage)) {
                        this.snapshot.latest = tokens(p.info.last_token_usage);
                        const window = count(p.info.model_context_window);
                        if (window > 0)
                            this.snapshot.context = { used: this.snapshot.latest.total, window };
                    }
                }
                if (safe(p.rate_limits)) {
                    const limits = p.rate_limits;
                    const quotas = [];
                    for (const key of ['primary', 'secondary']) {
                        const q = limits[key];
                        if (!safe(q) || typeof q.used_percent !== 'number' || !Number.isFinite(q.used_percent) || !q.window_minutes)
                            continue;
                        quotas.push({ id: String(limits.limit_id ?? 'codex') + ':' + key, minutes: count(q.window_minutes), usedPercent: Math.max(0, Math.min(100, q.used_percent)), resetsAt: typeof q.resets_at === 'number' ? q.resets_at : undefined });
                    }
                    this.snapshot.quotas = quotas;
                    if (typeof limits.plan_type === 'string')
                        this.snapshot.plan = text(limits.plan_type);
                }
                return;
            }
            case 'agent_message':
                this.commentary(p);
                return;
            case 'task_started':
                this.snapshot.progress = undefined;
                this.snapshot.status = 'working';
                this.snapshot.activityAt = text(record.timestamp);
                this.snapshot.turnStartedAt = Date.parse(String(record.timestamp));
                this.snapshot.turnEndedAt = undefined;
                return;
            case 'task_complete':
                this.snapshot.progress = undefined;
                this.snapshot.status = 'idle';
                this.snapshot.activityAt = text(record.timestamp);
                this.snapshot.turnEndedAt = Date.parse(String(record.timestamp));
                this.snapshot.lastResponseAt = text(p.completed_at ?? record.timestamp);
                return;
            case 'turn_aborted':
                this.snapshot.progress = undefined;
                this.snapshot.status = 'interrupted';
                this.snapshot.activityAt = text(record.timestamp);
                this.snapshot.turnEndedAt = Date.parse(String(record.timestamp));
                for (const t of this.snapshot.tools)
                    if (t.status === 'running') {
                        t.status = 'cancelled';
                        if (Number.isFinite(this.snapshot.turnEndedAt))
                            t.finishedAt = this.snapshot.turnEndedAt;
                        this.canonicalCompleted.add(t.id);
                    }
                return;
            case 'context_compacted':
            case 'compact_boundary':
                this.snapshot.progress = undefined;
                this.snapshot.compactions++;
                return;
            case 'item_started':
                if (safe(p.item))
                    this.item(p.item, record.timestamp, false, p.started_at_ms, p.completed_at_ms);
                return;
            case 'item_completed':
                if (safe(p.item))
                    this.item(p.item, record.timestamp, true, p.started_at_ms, p.completed_at_ms);
                return;
        }
    }
    tool(id, name, status, canonical = false, timestamp) {
        const previous = this.snapshot.tools.find(t => t.id === id);
        const accepted = !previous || !this.canonicalCompleted.has(id) && (canonical || previous.status === 'running');
        if (previous) {
            if (accepted) {
                previous.name = name;
                previous.status = status;
            }
        }
        else
            this.snapshot.tools.push({ id, name, status });
        const row = this.snapshot.tools.find(t => t.id === id), at = Date.parse(String(timestamp ?? ''));
        if (accepted && row) {
            if (row.status === 'running') {
                delete row.finishedAt;
                if (row.startedAt === undefined && Number.isFinite(at))
                    row.startedAt = at;
            }
            else if (row.finishedAt === undefined && Number.isFinite(at))
                row.finishedAt = at;
        }
        if (canonical) {
            this.canonicalTools.add(id);
            if (status !== 'running')
                this.canonicalCompleted.add(id);
        }
        const live = this.snapshot.tools.filter(t => t.status === 'running').slice(-64), finished = this.snapshot.tools.filter(t => t.status !== 'running');
        const retained = new Set([...live, ...(live.length < 64 ? finished.slice(-(64 - live.length)) : [])].map(t => t.id));
        this.snapshot.tools = this.snapshot.tools.filter(t => retained.has(t.id));
        for (const set of [this.canonicalCompleted, this.canonicalTools, this.canonicalActions])
            for (const key of set)
                if (!retained.has(key))
                    set.delete(key);
        for (const [key, value] of this.processTools)
            if (!retained.has(value))
                this.processTools.delete(key);
        while (this.processTools.size > 128)
            this.processTools.delete(this.processTools.keys().next().value);
        while (this.pollTargets.size > 128)
            this.pollTargets.delete(this.pollTargets.keys().next().value);
        return accepted ? row : undefined;
    }
    annotate(row, details, start, duration, end) {
        if (!row)
            return;
        if (row.action && details.action && ['node', 'python', 'powershell', 'shell'].includes(details.action.kind) && !['node', 'python', 'powershell', 'shell'].includes(row.action.kind))
            details = {};
        if (isAgentAction(details.action) && details.action.kind === row.action?.kind && details.action.target === undefined && row.action.target)
            details = { ...details, action: { ...details.action, target: row.action.target } };
        Object.assign(row, details);
        if (typeof start === 'number' && Number.isFinite(start) && start >= 0)
            row.startedAt = start;
        if (row.status !== 'running' && typeof end === 'number' && Number.isFinite(end) && end >= 0)
            row.finishedAt = end;
        if (typeof duration === 'number' && Number.isFinite(duration) && duration >= 0)
            row.durationMs = duration;
        else if (row.durationMs === undefined && row.status !== 'running' && row.startedAt !== undefined && row.finishedAt !== undefined && row.finishedAt >= row.startedAt)
            row.durationMs = row.finishedAt - row.startedAt;
    }
    item(p, timestamp, completed = false, startedAt, completedAt) {
        if (!safe(p))
            return;
        if (p.type === 'AgentMessage' && completed)
            this.commentary(p);
        if (p.type === 'SubAgentActivity') {
            this.agents.event({ ...p, type: 'sub_agent_activity' }, timestamp);
            return;
        }
        if (p.type === 'McpToolCall' || p.type === 'CommandExecution' || p.type === 'Extension') {
            let id = text(p.id ?? p.call_id);
            if (!id)
                return;
            let name = p.type === 'Extension' ? text(p.kind) : 'exec_command';
            if (!name)
                return;
            if (p.type === 'McpToolCall') {
                const server = text(p.server), tool = text(p.tool);
                if (!server || !tool)
                    return;
                name = 'mcp__' + server + '__' + tool;
            }
            if (p.type === 'CommandExecution' && p.process_id !== undefined && p.process_id !== null) {
                const key = 'session:' + String(p.process_id);
                if (p.source !== 'unified_exec_startup')
                    id = this.processTools.get(key) ?? id;
                this.processTools.set(key, id);
            }
            const failed = p.status === 'failed' || !!p.error || typeof p.exit_code === 'number' && p.exit_code !== 0, cancelled = ['cancelled', 'aborted', 'interrupted', 'declined'].includes(p.status), running = ['in_progress', 'inProgress', 'running'].includes(p.status);
            const row = this.tool(id, name, cancelled ? 'cancelled' : failed ? 'failed' : running ? 'running' : completed || p.status === 'completed' ? 'done' : 'running', true, timestamp);
            const structured = p.type === 'CommandExecution' ? structuredCommandDetails(p.command_actions ?? p.commandActions) : undefined;
            const action = structured ?? (p.type === 'CommandExecution' && !this.canonicalActions.has(id) ? commandDetails(p.command) : undefined);
            if (row && structured)
                this.canonicalActions.add(id);
            this.annotate(row, { ...toolDetails(name), ...(action ? { action } : {}) }, startedAt ?? p.started_at_ms, p.duration_ms ?? p.durationMs, completedAt ?? p.completed_at_ms);
            return;
        }
        if (['function_call', 'custom_tool_call'].includes(p.type)) {
            const id = text(p.call_id ?? p.id);
            const name = text(p.name);
            if (!id || !name)
                return;
            const args = parse(p.arguments ?? p.input), existing = this.snapshot.tools.find(t => t.id === id);
            if (existing) {
                const details = toolDetails(name, args ?? p.input), category = toolCategory(name);
                if (details.action && !this.canonicalActions.has(id) && (name === existing.name || category && category === toolCategory(existing.name) || isAgentAction(details.action) && toolDetails(existing.name).action?.kind === details.action.kind))
                    this.annotate(existing, details);
                return;
            }
            const row = this.tool(id, name, 'running', false, timestamp);
            const leaf = name.split('.').at(-1);
            this.annotate(row, toolDetails(name, args ?? p.input));
            if (leaf === 'update_plan' && Array.isArray(args?.plan)) {
                this.snapshot.todos = args.plan.filter(safe).filter((x) => typeof x.step === 'string' && ['pending', 'in_progress', 'completed'].includes(x.status)).slice(0, 200).map((x) => ({ step: x.step.slice(0, 200), status: x.status }));
                if (this.snapshot.status === 'working')
                    this.snapshot.progress = { ...this.snapshot.progress, step: this.snapshot.todos.find(t => t.status === 'in_progress')?.step };
            }
            if (['write_stdin', 'wait'].includes(leaf ?? '')) {
                const key = args?.cell_id !== undefined ? 'cell:' + String(args.cell_id) : 'session:' + String(args?.session_id), target = this.processTools.get(key);
                if (target)
                    this.pollTargets.set(id, target);
            }
            this.agents.call(id, leaf ?? '', args, timestamp);
        }
        if (['function_call_output', 'custom_tool_call_output'].includes(p.type)) {
            const id = text(p.call_id), tool = this.snapshot.tools.find(t => t.id === id);
            if (tool && !this.canonicalCompleted.has(tool.id)) {
                const metadata = toolOutput(p.output), output = metadata.data, leaf = tool.name.split('.').at(-1), executor = ['exec', 'exec_command', 'write_stdin', 'wait'].includes(leaf ?? '');
                const failed = !!(p.is_error || output?.isError || output?.error) || metadata.exitCode !== undefined && metadata.exitCode !== 0 || executor && metadata.status === 'failed';
                const pending = metadata.cellId !== undefined ? 'cell:' + metadata.cellId : metadata.sessionId !== undefined ? 'session:' + metadata.sessionId : undefined, poll = this.pollTargets.get(tool.id), processTool = poll ? this.snapshot.tools.find(t => t.id === poll) : undefined;
                if (pending && !failed && metadata.exitCode === undefined && ['exec', 'exec_command'].includes(leaf ?? ''))
                    this.processTools.set(pending, tool.id);
                if (!this.canonicalTools.has(tool.id))
                    tool.status = failed ? 'failed' : !poll && pending && this.processTools.get(pending) === tool.id ? 'running' : 'done';
                if (tool.status !== 'running' && tool.finishedAt === undefined) {
                    const at = Date.parse(String(timestamp ?? ''));
                    if (Number.isFinite(at))
                        tool.finishedAt = at;
                }
                this.annotate(tool, {});
                if (processTool && (metadata.exitCode !== undefined || executor && metadata.status && metadata.status !== 'running'))
                    this.tool(processTool.id, processTool.name, failed ? 'failed' : 'done', false, timestamp);
                while (this.processTools.size > 128)
                    this.processTools.delete(this.processTools.keys().next().value);
                this.pollTargets.delete(tool.id);
                this.agents.result(tool.id, output, failed, timestamp);
            }
        }
        if (p.type === 'compaction') {
            this.snapshot.progress = undefined;
            this.snapshot.compactions++;
        }
        if (p.type === 'message' && p.role === 'assistant') {
            this.commentary(p);
            this.snapshot.lastResponseAt = text(timestamp);
        }
    }
}
