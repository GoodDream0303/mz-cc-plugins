import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
export const upstreamBackendCommit = '20aa1d7254ee93f64dafa059ef89341d9767470a';
// Explicit portable v1 installations still use the original verified build.
const portableV1 = {
    format: 1, version: '3.4.0-hud-compact-v1', upstreamCommit: upstreamBackendCommit,
    sha256: '7bb642e5c36a7af4f0466a95a8d2d11e159885e953682748a2575c5a9afd1055'
};
const backendDirectory = fileURLToPath(new URL('../backend/', import.meta.url));
const verifiedPackages = new Map();
function artifactStamp(binary) {
    const stat = fs.statSync(binary, { bigint: true });
    if (!stat.isFile())
        throw new Error('Backend is not a file');
    return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs, stat.birthtimeNs].join(':');
}
function packagedPin(directory = backendDirectory) {
    try {
        return JSON.parse(fs.readFileSync(path.join(directory, 'psmux-compact.json'), 'utf8'));
    }
    catch {
        return;
    }
}
function binaryDigest(file) {
    const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(64 * 1024);
    const fd = fs.openSync(file, 'r');
    try {
        for (;;) {
            const count = fs.readSync(fd, buffer, 0, buffer.length, null);
            if (!count)
                return hash.digest('hex');
            hash.update(buffer.subarray(0, count));
        }
    }
    finally {
        fs.closeSync(fd);
    }
}
export function verifyBackend(binary, output, pin) {
    // psmux preserves a tmux-compatible first line before its own build identity.
    const versions = output.split(/\r?\n/).map(line => line.trim()).filter(line => line.startsWith('psmux '));
    if (versions.length !== 1)
        return;
    const version = versions[0];
    if (/^psmux 3\.4\.0 \(20aa1d7\b/.test(version))
        return { kind: 'upstream' };
    const compact = /^psmux (3\.4\.0-hud-compact-v[12]) \(20aa1d7\b/.exec(version);
    if (!compact)
        return;
    const expected = pin ?? (compact[1] === portableV1.version ? portableV1 : packagedPin());
    if (expected?.format !== 1 || expected.version !== compact[1] || expected.upstreamCommit !== upstreamBackendCommit || !/^[a-f0-9]{64}$/.test(expected.sha256))
        return;
    try {
        if (binaryDigest(binary) !== expected.sha256)
            return;
        return { kind: 'compact' };
    }
    catch { /* Unverified replacements and missing binaries are rejected. */ }
}
export function packagedBackendPath(directory = backendDirectory) {
    const pin = packagedPin(directory), binary = path.join(directory, 'psmux.exe'), key = path.resolve(binary);
    try {
        if (!pin)
            throw new Error('Backend pin is missing');
        const stamp = artifactStamp(binary), signature = JSON.stringify(pin), old = verifiedPackages.get(key);
        if (old?.stamp === stamp && old.pin === signature)
            return binary;
        verifiedPackages.delete(key);
        if (verifyBackend(binary, 'psmux ' + pin.version + ' (20aa1d7)', pin)?.kind !== 'compact' || artifactStamp(binary) !== stamp)
            return '';
        verifiedPackages.set(key, { stamp, pin: signature });
        if (verifiedPackages.size > 32)
            verifiedPackages.delete(verifiedPackages.keys().next().value);
        return binary;
    }
    catch {
        verifiedPackages.delete(key);
        return '';
    }
}
export function effectiveBackendPath(binary, home = process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex')) {
    const relative = path.relative(path.join(home, 'plugins', 'cache'), binary).split(path.sep);
    // Paths inside the plugin's versioned backend directory are package-managed.
    // User portable installations outside that directory remain explicit choices.
    if (relative.length === 5 && /^[a-zA-Z0-9_-]+$/.test(relative[0]) && relative[1] === 'codex-hud' && /^[a-zA-Z0-9_.+-]+$/.test(relative[2]) && relative[3] === 'backend' && relative[4] === 'psmux.exe')
        return packagedBackendPath();
    return binary;
}
