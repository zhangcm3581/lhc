"""同一实现的两个服务实例必须隔离密码、会话和记录。"""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from ledger import LedgerServer, init_storage

class ScorebookIsolationTest(unittest.TestCase):
    def test_independent_storage_and_sessions(self):
        with tempfile.TemporaryDirectory() as tmp:
            servers = []
            try:
                for name, pin in [('shared', '123456'), ('book', '112233')]:
                    directory = Path(tmp) / name
                    init_storage(directory, pin)
                    draws = Path(tmp) / 'draws.json'
                    draws.write_text('[]')
                    server = LedgerServer(('127.0.0.1', 0), directory, draws)
                    threading.Thread(target=server.serve_forever, daemon=True).start()
                    servers.append(server)
                def request(server, method, path, body=None, cookie=''):
                    conn = http.client.HTTPConnection(*server.server_address)
                    conn.request(method, '/api/ledger/' + path, json.dumps(body) if body else None,
                                 {'Content-Type': 'application/json', 'Cookie': cookie})
                    response = conn.getresponse()
                    result = response.status, json.loads(response.read()), response.getheader('Set-Cookie')
                    conn.close()
                    return result
                self.assertEqual(request(servers[1], 'POST', 'login', {'pin': '123456'})[0], 401)
                status, _, cookie = request(servers[0], 'POST', 'login', {'pin': '123456'})
                self.assertEqual(status, 200)
                self.assertEqual(request(servers[1], 'GET', 'records', cookie=cookie.split(';')[0])[0], 401)
                status, _, book_cookie = request(servers[1], 'POST', 'login', {'pin': '112233'})
                self.assertEqual(status, 200)
                self.assertEqual(request(servers[0], 'GET', 'records', cookie=book_cookie.split(';')[0])[0], 401)
                with servers[0].database() as db:
                    db.execute('INSERT INTO records(date,year,issue,amount_cents) VALUES (?,?,?,?)', ('2026-12-01', 2026, 335, 50000))
                status, data, _ = request(servers[1], 'GET', 'records', cookie=book_cookie.split(';')[0])
                self.assertEqual(status, 200)
                self.assertEqual(data['records'], [])
                with servers[0].database() as db:
                    self.assertEqual(db.execute('SELECT COUNT(*) FROM records').fetchone()[0], 1)
            finally:
                for server in servers:
                    server.shutdown()
                    server.server_close()
