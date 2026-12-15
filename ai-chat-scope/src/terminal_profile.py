"""Enable Windows Terminal ordering in an explicitly selected PowerShell profile."""

from pathlib import Path
import re
import tempfile

from setup_environment import SetupError


BEGIN = '# >>> AI Chat Scope terminal tabs >>>'
END = '# <<< AI Chat Scope terminal tabs <<<'
REGISTRATION_SCRIPT = 'scripts/register-terminal-tab.ps1'
MANAGED_BLOCK = re.compile(
    rf'^{re.escape(BEGIN)}\r?\n.*?^{re.escape(END)}(?=\r?$)', re.MULTILINE | re.DOTALL)


def _powershell_literal(path):
    return "'" + str(path).replace("'", "''") + "'"


def _registration_lines(plugin):
    cache = plugin.parent
    versioned_cache = (cache.name == 'ai-chat-scope' and cache.parent.name == 'mz-cc-plugins'
                       and re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', plugin.name))
    if not versioned_cache:
        return [
            'if ($env:WT_SESSION) {',
            f'    & {_powershell_literal(plugin / REGISTRATION_SCRIPT)}',
            '}',
        ]

    return [
        'if ($env:WT_SESSION) {',
        '    & {',
        f'        $scopeCache = {_powershell_literal(cache)}',
        f"        $scopeScript = '{REGISTRATION_SCRIPT}'",
        '        $scopeVersion = Get-ChildItem -LiteralPath $scopeCache -Directory -ErrorAction SilentlyContinue |',
        r"            Where-Object { $_.Name -match '^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$' -and",
        '                (Test-Path -LiteralPath (Join-Path $_.FullName $scopeScript) -PathType Leaf) } |',
        '            Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1',
        '        if ($scopeVersion) { & (Join-Path $scopeVersion.FullName $scopeScript) }',
        '    }',
        '}',
    ]


def _profile_text(data):
    for bom, encoding in ((b'\xff\xfe\x00\x00', 'utf-32-le'), (b'\x00\x00\xfe\xff', 'utf-32-be'),
                          (b'\xef\xbb\xbf', 'utf-8'), (b'\xff\xfe', 'utf-16-le'), (b'\xfe\xff', 'utf-16-be')):
        if data.startswith(bom):
            return data[len(bom):].decode(encoding), bom, encoding
    return data.decode('utf-8'), b'', 'utf-8'


def configure_terminal_profile(plugin_root, profile):
    plugin = Path(plugin_root).resolve()
    if not (plugin / REGISTRATION_SCRIPT).is_file():
        raise SetupError('Missing the packaged terminal registration script. Reinstall the plugin.')

    profile = Path(profile).resolve()
    temporary = None
    try:
        try:
            original = profile.read_bytes()
        except FileNotFoundError:
            original = None
        text, bom, encoding = _profile_text(original or b'')
        if '\x00' in text:
            raise SetupError('Unknown PowerShell profile encoding: ' + str(profile))
        newline = '\r\n' if '\r\n' in text else '\n'
        block = newline.join((BEGIN, *_registration_lines(plugin), END))
        matches = list(MANAGED_BLOCK.finditer(text))
        markers = (text.count(BEGIN), text.count(END))
        if markers == (1, 1) and len(matches) == 1:
            match = matches[0]
            updated = text[:match.start()] + block + text[match.end():]
            if updated == text:
                return 'already configured'
        elif markers == (0, 0):
            if any('register-terminal-tab.ps1' in line.lower()
                   for line in text.splitlines() if not line.lstrip().startswith('#')):
                return 'manual registration kept'
            separator = newline if text and not text.endswith('\n') else ''
            updated = text + separator + block + newline
        else:
            raise SetupError('Incomplete or duplicate AI Chat Scope profile block: ' + str(profile))
        if '# SIG # Begin signature block' in text:
            raise SetupError('The PowerShell profile is signed. Ask its owner to add the registration: ' + str(profile))

        profile.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=profile.parent, prefix='.scope-profile-', delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(bom + updated.encode(encoding))
        try:
            current = profile.read_bytes()
        except FileNotFoundError:
            current = None
        if current != original:
            raise SetupError('PowerShell profile changed during setup. Retry when editing is complete: ' + str(profile))
        temporary.replace(profile)
        temporary = None
    except (OSError, UnicodeError) as error:
        raise SetupError('Cannot update the PowerShell profile. Check its permissions and encoding: ' + str(profile)) from error
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return 'configured'
