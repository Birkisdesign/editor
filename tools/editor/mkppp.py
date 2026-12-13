#!/usr/bin/env python3
"""Verze editoru pro účty „jen PPP“ (soubor ppp.bin, zamčený klíčem PPP).
Stejný editor jako hlavní, jen bez věcí, které účet jen pro PPP nepotřebuje a nemá vidět:
knihovna log FBS (zůstane jen logo PPP), otisk hesla správce a připojení Disku zašifrované jeho heslem.
Použití: python3 mkppp.py <bdapp.html> <ppp.html>"""
import json, re, sys

src, dst = sys.argv[1:3]
s = open(src, encoding='utf-8').read()


def sub1(pat, fn, flags=0):
    global s
    m = list(re.finditer(pat, s, flags))
    if len(m) != 1:
        sys.exit(f'Nenalezeno přesně 1× ({len(m)}×): {pat[:80]!r}')
    s = s[:m[0].start()] + fn(m[0]) + s[m[0].end():]


# knihovna log: jen loga PPP
def logos(m):
    L = json.loads(m.group(1))
    keep = [x for x in L if re.search(r'pepov|ppp', (x.get('n', '') + ' ' + x.get('p', '')).lower())]
    print('loga:', len(L), '→', len(keep))
    return 'const BUILTIN_LOGOS = ' + json.dumps(keep, ensure_ascii=False) + ';'
sub1(r'const BUILTIN_LOGOS = (\[.*?\]);(?=\n)', logos, re.S)

# otisk hesla správce (starý místní zámek) a připojení Disku – účet jen pro PPP je nepotřebuje
sub1(r"const USERS = \[\n.*?\n\];", lambda m: 'const USERS = [];', re.S)
sub1(r"const DRIVE_CFG = 'BDDRIVE:[^']*';", lambda m: "const DRIVE_CFG = '';")

open(dst, 'w', encoding='utf-8').write(s)
print('OK', dst, len(s))
