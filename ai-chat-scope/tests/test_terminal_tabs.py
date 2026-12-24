from pathlib import Path
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src'))

from session_types import SessionSnapshot


LEFT = (120, (42, 10, 4, 610))
RIGHT = (120, (42, 10, 4, 615))
OTHER = (150, (42, 11, 4, 620))
SID = '11111111-2222-4333-8444-123456789abc'


class TerminalTabTests(unittest.TestCase):
    @unittest.skipUnless(sys.platform == 'win32', 'Windows UI Automation')
    def test_native_client_exposes_bounded_uiautomation_interface(self):
        from terminal_tabs import _automation

        with _automation() as client:
            self.assertTrue(client)

    @unittest.skipUnless(sys.platform == 'win32', 'Windows Terminal registration')
    @patch('terminal_tabs._automation')
    @patch('terminal_tabs.ct.WinDLL')
    @patch('terminal_tabs._user32')
    def test_register_tab_uses_console_owner_before_foreground_window(self, user32, dll, automation):
        from terminal_tabs import register_tab

        marker = '[ACS:1234abcd]'
        api = user32.return_value
        api.GetForegroundWindow.return_value = 150
        dll.return_value.GetConsoleWindow.return_value = 99

        def tab_items(client, window, *, names):
            return [((window, (42, 10)), 5, 'pwsh ' + marker)]

        with patch('terminal_tabs._is_terminal', side_effect=lambda api, hwnd: hwnd in (120, 150)), \
                patch('terminal_tabs._tab_items', tab_items):
            for owner, expected in ((120, 120), (None, 150), (88, 150)):
                with self.subTest(owner=owner):
                    api.GetWindow.return_value = owner
                    self.assertEqual(register_tab(marker), f'{expected},42,10')

    def test_reorders_bound_rows_using_positions_within_each_window(self):
        from monitor import order_by_terminal

        right = SessionSnapshot('codex', 'right', terminal_tab=RIGHT)
        left = SessionSnapshot('codex', 'left', terminal_tab=LEFT)
        other_window = SessionSnapshot('codex', 'other', terminal_tab=OTHER)
        unbound = SessionSnapshot('claude', 'background')
        rows = [right, other_window, unbound, left]
        self.assertEqual(order_by_terminal(rows, {LEFT: 10, RIGHT: 200, OTHER: 1}),
                         [left, other_window, unbound, right])
        self.assertEqual(order_by_terminal(rows, {LEFT: 200, RIGHT: 10, OTHER: 1}), rows)
        self.assertEqual(order_by_terminal(rows, {}), rows)

    def test_ambiguous_tab_claim_stays_in_start_order(self):
        from monitor import order_by_terminal

        right = SessionSnapshot('codex', 'right', terminal_tab=RIGHT)
        first = SessionSnapshot('codex', 'first', terminal_tab=LEFT)
        second = SessionSnapshot('codex', 'second', terminal_tab=LEFT)
        rows = [right, first, second]
        self.assertEqual(order_by_terminal(rows, {LEFT: 10, RIGHT: 200}), rows)

    def test_missing_and_replaced_ids_follow_unique_codex_tab_titles(self):
        from monitor import match_terminal_tabs, order_by_terminal

        first, second, gone = [(120, (42, 10, 4, n)) for n in (9, 205, 162)]
        rows = [SessionSnapshot('codex', 'a', terminal_tab=LEFT),
                SessionSnapshot('codex', 'b', terminal_tab=RIGHT),
                SessionSnapshot('codex', 'c', title='集成测试', cwd='C:/old', indexed_title=True),
                SessionSnapshot('codex', 'd', title='文档', terminal_tab=gone, indexed_title=True)]
        positions = {first: 10, second: 20, LEFT: 30, RIGHT: 40}
        names = {first: '⠋ 集成测试 | new', second: '文档 | repo', LEFT: 'changed', RIGHT: ''}
        matched = match_terminal_tabs(rows, positions, names)
        self.assertEqual([r.session_id for r in order_by_terminal(matched, positions)], list('cdab'))
        self.assertEqual([r.terminal_tab for r in rows], [LEFT, RIGHT, None, gone])
        positions[first] = 50
        self.assertEqual([r.session_id for r in order_by_terminal(matched, positions)], list('dabc'))

    def test_closed_window_resume_rebinds_unique_stale_sessions_in_new_window(self):
        from monitor import match_terminal_tabs, order_by_terminal

        stale = (110, (42, 10, 4, 9))
        first, replacement, last = [(220, (42, 11, 4, n)) for n in (10, 11, 12)]
        rows = [SessionSnapshot('codex', 'last', terminal_tab=last),
                SessionSnapshot('codex', 'old', title='Old session',
                                terminal_tab=stale, indexed_title=True),
                SessionSnapshot('codex', 'first', terminal_tab=first)]
        positions = {first: 10, replacement: 20, last: 30}
        names = {first: 'First | repo', replacement: 'Old session | changed cwd',
                 last: 'Last | repo'}

        matched = match_terminal_tabs(rows, positions, names)
        self.assertEqual(matched[1].terminal_tab, replacement)
        self.assertEqual([r.session_id for r in order_by_terminal(matched, positions)],
                         ['first', 'old', 'last'])

        syncing = [rows[0], SessionSnapshot(
            'codex', 'old', title='Old session', terminal_tab=stale,
            indexed_title=True, freshness='syncing'), rows[2]]
        self.assertEqual(match_terminal_tabs(syncing, positions, names)[1].terminal_tab,
                         replacement)

    def test_title_fallback_rejects_ambiguous_or_unreliable_matches(self):
        from dataclasses import replace
        from monitor import match_terminal_tabs

        vacant = (120, (42, 10, 4, 640))
        bound = SessionSnapshot('codex', 'bound', terminal_tab=LEFT)
        right = SessionSnapshot('codex', 'other', terminal_tab=RIGHT)
        row = SessionSnapshot('codex', 'one', title='Review', indexed_title=True)
        positions = {LEFT: 1, RIGHT: 2, vacant: 3}
        names = {vacant: 'Review | repo'}
        for candidate, extra, labels in [
                (row, [], {vacant: 'Review more | repo'}),
                (row, [], {vacant: 'Review'}),
                (row, [], {LEFT: 'Review | repo'}),
                (row, [], {LEFT: 'Review | repo', **names}),
                (row, [replace(row, session_id='two')], names),
                (row, [replace(bound, session_id='two', terminal_tab=OTHER)], names),
                (replace(row, terminal_tab=LEFT), [], names),
                (replace(row, indexed_title=False), [], names),
                (replace(row, freshness='stale'), [], names)]:
            with self.subTest(candidate=candidate, extra=extra, labels=labels):
                rows = [bound, right, candidate, *extra]
                self.assertEqual(match_terminal_tabs(rows, positions, labels), rows)

    @unittest.skipUnless(sys.platform == 'win32', 'Windows Terminal layout')
    @patch('terminal_tabs._is_terminal', return_value=True)
    @patch('terminal_tabs._automation')
    @patch('terminal_tabs._tab_items')
    def test_layout_only_reads_names_for_gaps_and_preserves_registered_positions(self, items, *_):
        from terminal_tabs import terminal_layout

        vacant = (120, (42, 10, 4, 640))
        items.return_value = [(LEFT, 20, ''), (RIGHT, 30, '')]
        self.assertEqual(terminal_layout([LEFT, None]), ({}, {}))
        items.assert_not_called()
        self.assertEqual(terminal_layout([LEFT, RIGHT]), ({LEFT: 20, RIGHT: 30}, {}))
        self.assertFalse(items.call_args.kwargs['names'])
        for extra in [(vacant, 20, 'Duplicate | repo'), (vacant, 10, None)]:
            items.return_value = [(LEFT, 20, ''), (RIGHT, 30, ''), extra]
            self.assertEqual(terminal_layout([LEFT, RIGHT, None]), ({LEFT: 20, RIGHT: 30}, {}))
            self.assertTrue(items.call_args.kwargs['names'])
        items.side_effect = [[(LEFT, 20, ''), (vacant, 10, '')],
                             [(LEFT, 20, ''), (vacant, 10, 'Review | repo')]]
        positions, names = terminal_layout([LEFT, RIGHT])
        self.assertEqual(positions, {LEFT: 20, vacant: 10})
        self.assertEqual(names[vacant], 'Review | repo')

    @unittest.skipUnless(sys.platform == 'win32', 'Windows Terminal layout')
    @patch('terminal_tabs._is_terminal', return_value=True)
    @patch('terminal_tabs._automation')
    @patch('terminal_tabs._tab_items')
    def test_layout_reads_titles_when_registered_windows_differ(self, items, *_):
        from terminal_tabs import terminal_layout

        old_first, old_second = [(120, (42, 10, 4, n)) for n in (10, 11)]
        new_first, new_second = [(150, (42, 11, 4, n)) for n in (20, 21)]
        replacement = (150, (42, 11, 4, 22))

        def tabs(_automation, window, *, names):
            self.assertTrue(names)
            if window == 120:
                raise OSError('closed Terminal window')
            return [(new_first, 10, 'First | repo'),
                    (new_second, 30, 'Last | repo'),
                    (replacement, 20, 'Resumed | changed cwd')]

        items.side_effect = tabs
        positions, names = terminal_layout([old_first, old_second, new_first, new_second])
        self.assertEqual(positions, {new_first: 10, new_second: 30, replacement: 20})
        self.assertEqual(names[replacement], 'Resumed | changed cwd')

        items.reset_mock()
        items.side_effect = tabs
        positions, names = terminal_layout([old_first, new_first, new_second])
        self.assertEqual(positions, {new_first: 10, new_second: 30, replacement: 20})
        self.assertEqual(names[replacement], 'Resumed | changed cwd')
        self.assertEqual({call.args[1] for call in items.call_args_list}, {120, 150})

    def test_session_start_binds_the_registered_tab_and_resume_can_change_it(self):
        from codex_lifecycle import capture_session_start, session_selection
        from terminal_tabs import TAB_ENV

        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            home = root / 'codex'
            runtime = root / 'scope'
            path = home / 'sessions' / ('rollout-2026-11-18T00-00-00-' + SID + '.jsonl')
            path.parent.mkdir(parents=True)
            path.touch()
            payload = {'session_id': SID, 'hook_event_name': 'SessionStart',
                       'source': 'startup', 'transcript_path': str(path)}
            with patch('codex_close.session_owner', return_value={'pid': 101, 'started': 3}):
                connection = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
                other = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
                cases = [('120,42,10,4,610', connection, {SID: LEFT}),
                         ('150,42,11,4,620', connection, {SID: OTHER}),
                         ('150,42,11,4,620', other, {}),
                         ('invalid', connection, {})]
                for raw, registered, expected in cases:
                    env = {TAB_ENV: raw, 'AI_CHAT_SCOPE_TERMINAL_SESSION': registered,
                           'WT_SESSION': connection}
                    with self.subTest(tab=raw, registered=registered), patch.dict(os.environ, env):
                        capture_session_start(runtime, home, payload)
                        self.assertEqual(session_selection(runtime, home, {SID: path}),
                                         ({SID}, expected))
                        payload['source'] = 'resume'


if __name__ == '__main__':
    unittest.main()
