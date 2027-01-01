import concurrent.futures
import http.client
import json
import sqlite3
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
from datetime import datetime
from zoneinfo import ZoneInfo

from ledger import LedgerServer, init_storage


class LedgerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.directory = Path(self.tmp.name)
        init_storage(self.directory, '123456')
        self.draws = self.directory / 'draws.json'
        self.draws.write_text('[]')
        self.server = LedgerServer(('127.0.0.1', 0), self.directory, self.draws)
        self.clock = patch('ledger.beijing_now', return_value=datetime(2026, 12, 4, 16, tzinfo=ZoneInfo('Asia/Shanghai')))
        self.clock.start()
        self.addCleanup(self.clock.stop)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.cookie = ''

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def request(self, method, path='records', body=None, cookie=None, origin=None):
        conn = http.client.HTTPConnection(*self.server.server_address)
        headers = {'Cookie': self.cookie if cookie is None else cookie}
        if body is not None:
            headers['Content-Type'] = 'application/json'
        if origin:
            headers['Origin'] = origin
        conn.request(method, '/api/ledger/' + path, json.dumps(body) if body is not None else None, headers)
        response = conn.getresponse()
        data = json.loads(response.read())
        result = response.status, data, response.getheader('Set-Cookie')
        conn.close()
        return result

    def login(self):
        status, _, cookie = self.request('POST', 'login', {'pin': '123456'})
        self.assertEqual(status, 200)
        self.cookie = cookie.split(';')[0]
        self.assertIn('HttpOnly', cookie)
        self.assertIn('SameSite=Strict', cookie)

    def record(self, **changes):
        return {'date': '2026-11-25', 'issue': 329, 'amount_cents': 15000, **changes}

    def test_settlement_lifecycle(self):
        self.assertEqual(self.request('POST', 'settlements', {})[0], 401)
        self.login()
        for amount in [-5000, 0, 123, True, '300', 100000100]:
            self.assertEqual(self.request('POST', 'settlements', dict(amount_cents=amount))[0], 400)
        for amount in [15000, 5000]:
            self.assertEqual(self.request('POST', 'settlements', dict(amount_cents=amount))[0], 200)
        data = self.request('GET')[1]
        self.assertEqual(data['records'], [])
        self.assertEqual(sum(b['amount_cents'] for b in data['settlements']), 20000)
        self.assertEqual(data['settlements'][0]['date'], '2026-12-04')
        for code in (200, 409):
            self.assertEqual(self.request('POST', 'settlements/1/revoke', {})[0], code)
        self.assertTrue(self.request('GET')[1]['settlements'][1]['revoked_at'])

    def test_legacy_settlement(self):
        with self.server.database() as db:
            db.execute('DROP TABLE settlements')
            db.execute('CREATE TABLE settlements(id INTEGER PRIMARY KEY, date, note, items, created_at, revoked_at)')
            db.execute('INSERT INTO settlements(id,items) VALUES (1,?)',
                       (json.dumps([dict(amount_cents=700), dict(amount_cents=-200)]),))
        init_storage(self.directory)
        init_storage(self.directory)
        with self.server.database() as db:
            self.assertEqual(db.execute('SELECT amount_cents FROM settlements').fetchone()[0], 500)

    def test_auth_and_logout_protect_records(self):
        self.assertEqual(self.request('GET')[0], 401)
        self.assertEqual(self.request('POST', body=self.record())[0], 401)
        self.assertEqual(self.request('POST', 'login', {'pin': '000000'})[0], 401)
        self.login()
        self.assertEqual(self.request('GET')[0], 200)
        self.assertEqual(self.request('POST', 'logout', {})[0], 200)
        self.assertEqual(self.request('GET')[0], 401)
        self.assertNotIn('123456', (self.directory / 'pin.json').read_text())

    def test_duplicate_and_year_boundary_and_persistence(self):
        self.login()
        self.assertEqual(self.request('POST', body=self.record())[0], 200)
        status, data, _ = self.request('POST', body=self.record(date='2026-11-26'))
        self.assertEqual(status, 409)
        self.assertIn('2026 年第 329 期已有记录', data['error'])
        self.assertEqual(self.request('POST', body=self.record(date='2027-11-25'))[0], 200)
        other = LedgerServer(('127.0.0.1', 0), self.directory)
        with other.database() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM records').fetchone()[0], 2)
        other.server_close()

    def test_two_devices_cannot_insert_same_issue(self):
        self.login()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(lambda _: self.request('POST', body=self.record())[0], range(2)))
        self.assertEqual(sorted(statuses), [200, 409])

    def test_edit_conflict_and_duplicate(self):
        self.login()
        _, data, _ = self.request('POST', body=self.record())
        record = data['record']
        self.assertEqual(self.request('POST', body=self.record(issue=328))[0], 200)
        payload = self.record(amount_cents=-10000, revision=record['revision'])
        self.assertEqual(self.request('PUT', f"records/{record['id']}", payload)[0], 200)
        self.assertEqual(self.request('PUT', f"records/{record['id']}", payload)[0], 409)
        payload.update(issue=328, revision=2)
        self.assertEqual(self.request('PUT', f"records/{record['id']}", payload)[0], 409)

    def test_validation_and_csrf(self):
        self.login()
        for changes in ({'amount_cents': 150}, {'amount_cents': -150}, {'amount_cents': 0}, {'amount_cents': 1.2}, {'amount_cents': True}, {'issue': 366}, {'date': '2026-02-30'}, {'date': '2026-2-03'}, {'amount_cents': 100000001}):
            with self.subTest(changes=changes):
                self.assertEqual(self.request('POST', body=self.record(**changes))[0], 400)
        self.assertEqual(self.request('POST', body=self.record(), origin='https://other.example')[0], 403)
        self.assertEqual(self.request('POST', body=self.record(date='2024-12-31', issue=366))[0], 200)

    def test_separate_sessions_share_data_and_expire(self):
        self.login()
        first_cookie = self.cookie
        self.assertEqual(self.request('POST', body=self.record())[0], 200)
        self.cookie = ''
        self.login()
        status, data, _ = self.request('GET')
        self.assertEqual(status, 200)
        self.assertEqual(data['records'][0]['amount_cents'], 15000)
        self.assertNotEqual(first_cookie, self.cookie)
        token = self.cookie.split('=', 1)[1]
        self.server.sessions[token] = 0
        self.assertEqual(self.request('GET')[0], 401)
        self.assertEqual(self.request('GET', cookie=first_cookie)[0], 200)

    def test_setup_keeps_existing_pin_and_records(self):
        self.login()
        self.request('POST', body=self.record())
        original = (self.directory / 'pin.json').read_text()
        init_storage(self.directory, '654321')
        self.assertEqual((self.directory / 'pin.json').read_text(), original)
        self.assertEqual(len(self.request('GET')[1]['records']), 1)

    def test_upgrade_original_schema_preserves_history(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            with sqlite3.connect(path / 'ledger.sqlite3') as db:
                db.execute('CREATE TABLE records(id INTEGER PRIMARY KEY, date TEXT NOT NULL, year INTEGER NOT NULL, issue INTEGER NOT NULL, amount_cents INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1, UNIQUE(year,issue))')
                db.execute("INSERT INTO records VALUES(9,'2026-12-01',2026,335,250000,3)")
            init_storage(path, '123456')
            init_storage(path)
            with sqlite3.connect(path / 'ledger.sqlite3') as db:
                self.assertEqual(db.execute('SELECT id,amount_cents,revision,kind,status FROM records').fetchone(), (9,250000,3,'manual','manual'))

    def challenge(self, **changes):
        return {'date': '2026-12-04', 'issue': 338, 'zodiac': '龙', 'stake_cents': 50000, **changes}

    def publish(self, zodiacs='鼠牛虎兔蛇羊龙', **changes):
        self.draws.write_text(json.dumps([{'date': '2026-12-04', 'issue': 338,
                                         'nums': [1, 2, 3, 4, 5, 6, 7], 'zodiacs': zodiacs, **changes}]))

    def test_challenge_auto_result_including_special_is_idempotent(self):
        self.login()
        self.request('POST', body=self.record())
        status, data, _ = self.request('POST', 'challenges', self.challenge())
        self.assertEqual(status, 200)
        record = data['record']
        self.assertEqual((record['status'], record['amount_cents']), ('pending', 0))
        self.assertEqual(self.request('POST', 'challenges', self.challenge())[0], 409)
        self.assertEqual(self.request('PUT', f"records/{record['id']}", self.record(revision=1))[0], 409)
        self.publish()
        self.server.service_actions()  # 无需页面访问也会更新。
        for _ in range(2):
            rows = self.request('GET')[1]['records']
            self.assertEqual((rows[0]['status'], rows[0]['amount_cents'], rows[0]['revision']), ('won', 50000, 2))
            self.assertEqual(rows[1]['amount_cents'], 15000)
        init_storage(self.directory)
        self.assertEqual(self.request('GET')[1]['records'][0]['amount_cents'], 50000)

    def test_horse_gain_and_loss_and_rounding(self):
        from ledger import challenge_gain
        self.assertEqual(challenge_gain(50000, '马'), 35000)
        self.assertEqual(challenge_gain(15, '马'), 11)
        self.login()
        self.request('POST', 'challenges', self.challenge(zodiac='马'))
        self.publish('鼠牛虎兔蛇羊马')
        self.assertEqual(self.request('GET')[1]['records'][0]['amount_cents'], 35000)
        # 更正开奖结果时直接重算已完成的挑战。
        self.publish()
        row = self.request('GET')[1]['records'][0]
        self.assertEqual((row['status'], row['amount_cents']), ('lost', -50000))
        self.publish('鼠牛虎兔蛇羊马')
        for _ in range(2):
            row = self.request('GET')[1]['records'][0]
            self.assertEqual((row['status'], row['amount_cents'], row['revision']), ('won', 35000, 4))

    def test_challenge_validation_duplicate_and_cutoff(self):
        self.login()
        for change in ({'stake_cents': 150}, {'zodiac': ''}, {'zodiac': '龙马'}, {'stake_cents': True}, {'stake_cents': 0},
                       {'stake_cents': -1}, {'stake_cents': 1.5}, {'stake_cents': 100000001},
                       {'date': '2026-12-03'}, {'issue': 337}):
            self.assertEqual(self.request('POST', 'challenges', self.challenge(**change))[0], 400)
        self.request('POST', body=self.record(date='2026-12-04', issue=338))
        self.assertEqual(self.request('POST', 'challenges', self.challenge())[0], 409)
        with patch('ledger.beijing_now', return_value=datetime(2026, 12, 4, 21, 30, tzinfo=ZoneInfo('Asia/Shanghai'))):
            self.assertEqual(self.request('POST', 'challenges', self.challenge())[0], 409)
        self.publish()
        self.assertEqual(self.request('POST', 'challenges', self.challenge())[0], 409)

    def test_concurrent_challenges_and_incomplete_source(self):
        self.login()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(lambda _: self.request('POST', 'challenges', self.challenge())[0], range(2)))
        self.assertEqual(sorted(statuses), [200, 409])
        self.publish(zodiacs='鼠牛虎兔蛇羊')
        self.assertEqual(self.request('GET')[1]['records'][0]['status'], 'pending')
        self.publish(issue=337)
        self.assertEqual(self.request('GET')[1]['records'][0]['status'], 'pending')
        self.draws.write_text('{')
        self.assertEqual(self.request('GET')[1]['records'][0]['status'], 'pending')
        self.assertEqual(self.request('POST', 'challenges', self.challenge())[0], 400)
        self.publish()
        with patch('ledger.beijing_now', return_value=datetime(2027, 1, 1, 10, tzinfo=ZoneInfo('Asia/Shanghai'))):
            data = self.request('GET')[1]
            self.assertEqual(data['records'][0]['status'], 'won')
            self.assertEqual((data['today']['date'], data['today']['issue']), ('2027-01-01', 1))

    def test_pin_attempts_limited(self):
        for _ in range(5):
            self.assertEqual(self.request('POST', 'login', {'pin': '000000'})[0], 401)
        self.assertEqual(self.request('POST', 'login', {'pin': '123456'})[0], 429)


if __name__ == '__main__':
    unittest.main()
