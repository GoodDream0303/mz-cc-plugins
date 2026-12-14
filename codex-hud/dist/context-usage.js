const BASELINE_TOKENS = 12000;
/**
 * Match Codex CLI's context display. The baseline covers system prompts and
 * fixed tool instructions that are always present in the context window.
 */
export function contextRemainingPercent(used, window) {
    if (!Number.isFinite(used) || !Number.isFinite(window) || window <= BASELINE_TOKENS)
        return 0;
    const effectiveWindow = window - BASELINE_TOKENS;
    const effectiveUsed = Math.max(used - BASELINE_TOKENS, 0);
    return Math.max(0, Math.min(100, Math.round((effectiveWindow - effectiveUsed) / effectiveWindow * 100)));
}
export function contextUsedPercent(used, window) {
    return 100 - contextRemainingPercent(used, window);
}
