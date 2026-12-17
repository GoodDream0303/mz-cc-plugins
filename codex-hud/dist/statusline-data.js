import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { AgentSessionTracker } from './agent-sessions.js';
import { readEnvironmentAsync } from './environment.js';
import { SessionReader } from './reader.js';
import { codexHome, listSessions } from './sessions.js';
// A binding owns all pending reads. Switching the displayed thread drops the
// binding immediately, so even an uncancellable log read cannot publish across it.
class Binding {
    root;
    id;
    cwd;
    gitEnabled;
    trackAgents;
    reader;
    agents;
    stamp = '';
    nextCheck = 0;
    retryMs = 500;
    working = false;
    nextGit = 0;
    busy = false;
    gitJob;
    closed = false;
    snapshot;
    git;
    constructor(root, id, cwd, gitEnabled, trackAgents) {
        this.root = root;
        this.id = id;
        this.cwd = cwd;
        this.gitEnabled = gitEnabled;
        this.trackAgents = trackAgents;
    }
    close() { this.closed = true; this.gitJob?.abort(); }
    current(working) {
        if (working && !this.working) {
            // Codex may create the rollout only after the first input.
            this.nextCheck = 0;
            this.retryMs = 500;
            this.snapshot = undefined;
        }
        this.working = working;
        if (!this.busy && (this.reader || Date.now() >= this.nextCheck)) {
            this.busy = true;
            void this.refresh().catch(() => {
                // A moved, missing or partially replaced rollout must be rediscovered.
                this.reader = undefined;
                this.agents = undefined;
                this.snapshot = undefined;
                this.stamp = '';
                this.gitJob?.abort();
                this.git = undefined;
                this.nextCheck = Date.now() + 1000;
            }).finally(() => { this.busy = false; });
        }
        return { snapshot: this.snapshot, git: this.git };
    }
    async refresh() {
        if (!this.reader) {
            const matches = (await listSessions(this.root, this.id)).filter(s => s.id === this.id);
            if (this.closed)
                return;
            if (matches.length !== 1) {
                this.nextCheck = Date.now() + this.retryMs;
                this.retryMs = Math.min(5000, this.retryMs * 2);
                return;
            }
            this.reader = new SessionReader(matches[0].path, this.id);
        }
        const stat = await lstat(this.reader.file);
        if (this.closed)
            return;
        if (!stat.isFile())
            throw Error('Rollout unavailable');
        const stamp = [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
        const pending = this.trackAgents && this.snapshot?.agents.some(a => a.status === 'starting' || a.status === 'running');
        if (stamp !== this.stamp || pending || Date.now() >= this.nextCheck) {
            const snapshot = await this.reader.read();
            if (this.closed)
                return;
            if (!this.reader.verifiedSession)
                throw Error('Unverified rollout');
            this.stamp = stamp;
            this.nextCheck = Date.now() + 5000;
            this.snapshot = snapshot;
            if (this.trackAgents && snapshot.agents.length) {
                const updated = structuredClone(snapshot);
                this.agents ??= new AgentSessionTracker(this.root);
                await this.agents.refresh(updated, this.reader);
                if (this.closed)
                    return;
                this.snapshot = updated;
            }
        }
        // Only query a local workspace confirmed by both the host and the rollout.
        if (!this.gitEnabled || this.snapshot?.cwd !== this.cwd || !path.isAbsolute(this.cwd) || /^[\\/]{2}/.test(this.cwd)) {
            this.git = undefined;
            return;
        }
        if (!this.gitJob && Date.now() >= this.nextGit) {
            this.gitJob = new AbortController();
            void readEnvironmentAsync(this.cwd, this.gitJob.signal).then(facts => { this.git = facts.git; }, () => { this.git = undefined; })
                .finally(() => { this.gitJob = undefined; this.nextGit = Date.now() + 5000; });
        }
    }
}
export class StatuslineData {
    root;
    binding;
    constructor(root = path.join(codexHome(), 'sessions')) {
        this.root = root;
    }
    read(id, cwd, working, gitEnabled = true, trackAgents = true) {
        if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{3,100}$/.test(id)) {
            this.close();
            return {};
        }
        const directory = typeof cwd === 'string' ? cwd : '';
        if (this.binding?.id !== id || this.binding.cwd !== directory || this.binding.gitEnabled !== gitEnabled || this.binding.trackAgents !== trackAgents) {
            this.close();
            this.binding = new Binding(this.root, id, directory, gitEnabled, trackAgents);
        }
        return this.binding.current(working);
    }
    close() { this.binding?.close(); this.binding = undefined; }
}
