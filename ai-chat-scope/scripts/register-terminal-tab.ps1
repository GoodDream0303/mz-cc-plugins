# Call from a PowerShell profile to register new Windows Terminal tabs.
if ($Host.Name -ne 'ConsoleHost') { return }
$scopeSession = [guid]::Empty
if (-not [guid]::TryParse($env:WT_SESSION, [ref]$scopeSession)) { return }
if ($env:AI_CHAT_SCOPE_TERMINAL_SESSION -eq $scopeSession -and $env:AI_CHAT_SCOPE_TERMINAL_TAB) { return }

# A new Terminal tab can inherit environment variables from an older tab.
[Environment]::SetEnvironmentVariable('AI_CHAT_SCOPE_TERMINAL_TAB', $null, 'Process')
[Environment]::SetEnvironmentVariable('AI_CHAT_SCOPE_TERMINAL_SESSION', $null, 'Process')
$scopeProbe = Join-Path (Split-Path -Parent $PSScriptRoot) 'src\terminal_tabs.py'
if (-not (Test-Path -LiteralPath $scopeProbe -PathType Leaf)) { return }

$scopeConsole = $Host.UI.RawUI
$scopeOriginalTitle = $scopeConsole.WindowTitle
$scopeMarker = '[ACS:' + $scopeSession.ToString('N').Substring(0, 8) + ']'
$scopeIdentity = $null
try {
    $scopeConsole.WindowTitle = "$scopeOriginalTitle $scopeMarker"
    foreach ($scopeCandidate in @('python.exe', 'py.exe', 'python3.exe')) {
        $scopePython = Get-Command $scopeCandidate -CommandType Application -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if (-not $scopePython) { continue }
        $scopeArgs = @()
        if ($scopeCandidate -eq 'py.exe') { $scopeArgs += '-3' }
        try {
            $scopeIdentity = & $scopePython.Source @scopeArgs -I -B $scopeProbe $scopeMarker 2>$null
            if ($LASTEXITCODE -eq 0) { break }
        } catch {
            # Try the next interpreter if the application alias cannot run.
        }
        $scopeIdentity = $null
    }
    if ($scopeIdentity -is [string] -and $scopeIdentity -match '^\d+(,-?\d+){1,16}$') {
        $env:AI_CHAT_SCOPE_TERMINAL_SESSION = $scopeSession.ToString()
        $env:AI_CHAT_SCOPE_TERMINAL_TAB = $scopeIdentity
    }
} catch {
    # Accessibility can be unavailable at startup. Keep the shell usable.
} finally {
    if (-not $env:AI_CHAT_SCOPE_TERMINAL_TAB) {
        $scopeConsole.WindowTitle = $scopeOriginalTitle
    }
}
