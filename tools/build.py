#!/usr/bin/env python3
"""Baut die Web-Version (verschlüsselt). Passwort aus Umgebungsvariable SW_PW.
  python3 tools/build.py --app /pfad/zur/index.html     -> app.enc + index.html (Login-Seite) neu
  python3 tools/build.py --stats /ordner/mit/ana.json,kb.json,sp.json,plan.json -> Statistiken in d.enc ersetzen (auch archNN.json = Stand je Spieltag)
  python3 tools/build.py --game 2026-12-05 13:00         -> Datum + Anstoß des aktuellen Spiels setzen (Countdown)
  python3 tools/build.py --app <index.html> --clips <ordner> -> Kopfball-Clips verschlüsselt nach clips/ (nur die in KB_CLIPS)
  python3 tools/build.py --show                          -> d.enc entschlüsselt anzeigen (Kurzinfo)
d.enc enthält {app:{main,ws},games:{},stats:{ana,kb,sp}}. app.main wird von der Website selbst gepflegt."""
import json, os, sys, base64, time, secrets
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
cfg = json.load(open(T + '/cfg.json'))
pw = os.environ.get('SW_PW') or sys.exit('SW_PW fehlt')
key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=base64.b64decode(cfg['salt']), iterations=cfg['iter']).derive(pw.encode())
aes = AESGCM(key)
enc = lambda b: (lambda iv: iv + aes.encrypt(iv, b, None))(secrets.token_bytes(12))
dec = lambda b: aes.decrypt(b[:12], b[12:], None)
a = sys.argv
if '--app' in a:
    s = open(a[a.index('--app') + 1], encoding='utf-8').read()
    css = open(T + '/web.css', encoding='utf-8').read()
    def rep(x, y):
        global s
        assert x in s, x[:60]; s = s.replace(x, y, 1)
    rep('<title>Standards &amp; Wechsel</title>', '<title>Standards &amp; Wechsel</title>\n<meta name="robots" content="noindex,nofollow"><link rel=\"apple-touch-icon\" href=\"icon-180.png\"><link rel=\"icon\" type=\"image/png\" sizes=\"32x32\" href=\"icon-32.png\"><link rel=\"icon\" type=\"image/png\" sizes=\"192x192\" href=\"icon-192.png\"><link rel=\"manifest\" href=\"manifest.json\">')
    rep('</style>', css + '</style>')
    rep('\nconst PHOTO_SEED={', '\nconst PHOTO_SEED=window.__PS={')
    rep('<script id="app-js">', '<script id="sw-web">' + open(T + '/shim.js', encoding='utf-8').read() + '</script>\n<script id="app-js">')
    open(R + '/app.enc', 'wb').write(enc(s.encode('utf-8')))
    import re as _re; _m = _re.search(r"const APP_VER='(\d+)'", s)
    if _m: open(R + '/version.json', 'w').write(json.dumps({'v': _m.group(1)}))
    ld = open(T + '/loader.html', encoding='utf-8').read().replace('__SALT__', cfg['salt']).replace('__ITER__', str(cfg['iter'])).replace('__VER__', str(int(time.time())))
    open(R + '/index.html', 'w', encoding='utf-8').write(ld)
    print('app ok', os.path.getsize(R + '/app.enc'))
if '--stats' in a:
    d = a[a.index('--stats') + 1]
    data = json.loads(dec(open(R + '/d.enc', 'rb').read()))
    for k in ('ana', 'kb', 'sp', 'plan', 'oplu', 'gelb'):
        p = os.path.join(d, k + '.json')
        if os.path.exists(p): data.setdefault('stats', {})[k] = json.load(open(p, encoding='utf-8'))
    import glob as _g
    for p in sorted(_g.glob(os.path.join(d, 'arch*.json'))):
        data.setdefault('stats', {})[os.path.basename(p)[:-5]] = json.load(open(p, encoding='utf-8'))
    open(R + '/d.enc', 'wb').write(enc(json.dumps(data, ensure_ascii=False).encode('utf-8')))
    print('stats ok', {k: data['stats'][k].get('stand') if isinstance(data['stats'][k],dict) else '' for k in data['stats']})
if '--game' in a:
    i = a.index('--game'); dt, tm = a[i + 1], a[i + 2]
    data = json.loads(dec(open(R + '/d.enc', 'rb').read()))
    mm = data['app']['main']; m = json.loads(mm['j'])
    g = m.setdefault('game', {}); g['date'] = dt; g['time'] = tm
    mm['j'] = json.dumps(m, ensure_ascii=False, separators=(',', ':')); mm['savedAt'] = int(time.time() * 1000); mm['by'] = 'claude'
    open(R + '/d.enc', 'wb').write(enc(json.dumps(data, ensure_ascii=False).encode('utf-8')))
    print('game ok', g)
if '--clips' in a:
    import hashlib, re
    src = a[a.index('--clips') + 1]; app = open(a[a.index('--app') + 1], encoding='utf-8').read() if '--app' in a else None
    os.makedirs(R + '/clips', exist_ok=True); n = 0
    paths = sorted(set(re.findall(r'["\'](clips/[^"\']+\.mp4)["\']', app))) if app else ['clips/' + f for f in os.listdir(src) if f.endswith('.mp4')]
    for pth in paths:
        f = os.path.join(src, os.path.basename(pth))
        if not os.path.exists(f): print('fehlt', f); continue
        out = R + '/clips/' + hashlib.sha256(pth.encode()).hexdigest()[:24] + '.bin'
        if not os.path.exists(out): open(out, 'wb').write(enc(open(f, 'rb').read())); n += 1
    print('clips neu verschlüsselt:', n)
if '--show' in a:
    data = json.loads(dec(open(R + '/d.enc', 'rb').read()))
    m = json.loads(data['app']['main']['j'])
    print('Gegner', m.get('opponentId'), '| Spieler', len(m.get('players', [])), '| Folien', len(m.get('slides', [])), '| Stats', {k: v.get('stand') for k, v in data.get('stats', {}).items()})
