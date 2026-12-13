#!/usr/bin/env python3
"""Odemknutí / zamknutí editoru Birkis Design (AES-GCM, klíč APPKEY z Apps Scriptu).

Klíč se nikdy neukládá do repozitáře: čte se z proměnné prostředí BDKEY (base64, 32 B).

  BDKEY=... python3 bdcrypt.py open  <repo> <out_dir>   # index.html → app.html, templates/*.bin → *.svg|txt
  BDKEY=... python3 bdcrypt.py seal  <repo> <app.html>  # app.html → zašifrovaný blok v index.html (+ nový bd-build)
  BDKEY=... python3 bdcrypt.py dec   <file.bin> <out>   # jeden soubor
  BDKEY=... python3 bdcrypt.py enc   <in> <file.bin>    # jeden soubor
"""
import base64, os, re, sys, time
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def key(name='BDKEY'):
    k = os.environ.get(name)
    if not k:
        sys.exit(f'Chybí proměnná {name}')
    return AESGCM(base64.b64decode(k))


def dec_bytes(raw, name='BDKEY'):
    return key(name).decrypt(raw[:12], raw[12:], None)


def enc_bytes(data, name='BDKEY'):
    iv = os.urandom(12)
    return iv + key(name).encrypt(iv, data, None)


BLOCK = re.compile(r'(<script id="(?P<id>[a-z]+)" type="text/plain">)(?P<b64>[^<]*)(</script>)')


def main():
    cmd = sys.argv[1]
    if cmd == 'open':
        repo, out = sys.argv[2], sys.argv[3]
        os.makedirs(out, exist_ok=True)
        s = open(os.path.join(repo, 'index.html'), encoding='utf-8').read()
        for m in BLOCK.finditer(s):
            raw = base64.b64decode(m.group('b64').strip())
            name = 'BDKEY' if m.group('id') == 'bdapp' else 'BDKEY_' + m.group('id').upper()
            if not os.environ.get(name):
                print('přeskočeno (bez klíče):', m.group('id'))
                continue
            data = dec_bytes(raw, name)
            fn = os.path.join(out, m.group('id') + '.html')
            open(fn, 'wb').write(data)
            print(fn, len(data))
        tdir = os.path.join(repo, 'templates')
        os.makedirs(os.path.join(out, 'templates'), exist_ok=True)
        for f in sorted(os.listdir(tdir)):
            if f.endswith('.bin'):
                raw = open(os.path.join(tdir, f), 'rb').read()
                pre = f.split('-')[0]
                name = 'BDKEY_' + pre.upper() if os.environ.get('BDKEY_' + pre.upper()) else 'BDKEY'
                try:
                    data = dec_bytes(raw, name)
                except Exception as e:
                    print('nejde odemknout:', f, e)
                    continue
                open(os.path.join(out, 'templates', f[:-4]), 'wb').write(data)
                print('templates/' + f[:-4], len(data))
    elif cmd == 'seal':
        repo, app = sys.argv[2], sys.argv[3]
        bid = sys.argv[4] if len(sys.argv) > 4 else 'bdapp'
        name = 'BDKEY' if bid == 'bdapp' else 'BDKEY_' + bid.upper()
        p = os.path.join(repo, 'index.html')
        s = open(p, encoding='utf-8').read()
        b64 = base64.b64encode(enc_bytes(open(app, 'rb').read(), name)).decode()
        n = 0

        def rep(m):
            nonlocal n
            if m.group('id') != bid:
                return m.group(0)
            n += 1
            return m.group(1) + b64 + m.group(4)
        s = BLOCK.sub(rep, s)
        if n != 1:
            sys.exit(f'blok {bid} nenalezen ({n})')
        s = re.sub(r'(name="bd-build" content=")\d+(")', lambda m: m.group(1) + str(int(time.time())) + m.group(2), s)
        open(p, 'w', encoding='utf-8').write(s)
        print('zapsáno', p, len(s))
    elif cmd == 'dec':
        name = sys.argv[4] if len(sys.argv) > 4 else 'BDKEY'
        open(sys.argv[3], 'wb').write(dec_bytes(open(sys.argv[2], 'rb').read(), name))
    elif cmd == 'enc':
        name = sys.argv[4] if len(sys.argv) > 4 else 'BDKEY'
        open(sys.argv[3], 'wb').write(enc_bytes(open(sys.argv[2], 'rb').read(), name))
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
