#!/usr/bin/env python3
"""Přihlašovací stránka (nezamčená část index.html): účty jen pro PPP otevřou ppp.bin, růžový vzhled pro PPP.
Použití: python3 patch_shell.py <index.html> <logo-96.webp>"""
import base64, sys

fn, logo = sys.argv[1:3]
s = open(fn, encoding='utf-8').read()
LOGO = 'data:image/webp;base64,' + base64.b64encode(open(logo, 'rb').read()).decode()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        sys.exit(f'Nenalezeno přesně {count}× ({n}×): {old[:100]!r}')
    s = s.replace(old, new)


# růžový vzhled přihlášení pro Přátelé Pepovy Pleše
rep('.mark-wrap{width:64px;height:64px;margin:0 auto 14px;filter:drop-shadow(0 8px 20px rgba(0,0,0,.35))}.mark-wrap svg{display:block;width:64px;height:64px}\n</style>',
    '.mark-wrap{width:64px;height:64px;margin:0 auto 14px;filter:drop-shadow(0 8px 20px rgba(0,0,0,.35))}.mark-wrap svg{display:block;width:64px;height:64px}\n'
    '/* Přátelé Pepovy Pleše: růžový vzhled a logo (pozvánka do PPP nebo účet jen pro PPP) */\n'
    '.ppp-logo{display:none;width:88px;height:88px;margin:0 auto 4px;border-radius:50%;box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 2px rgba(255,255,255,.12)}\n'
    'html.ppp .ppp-logo{display:block}html.ppp .mark-wrap{display:none}\n'
    'html.ppp{background:#3f1028}\n'
    'html.ppp body{background:radial-gradient(900px 600px at 0% -10%,rgba(255,64,170,.42),transparent 60%),#0b0508}\n'
    'html.ppp h1{background:linear-gradient(90deg,#fff,#ffc9e6);-webkit-background-clip:text;background-clip:text;color:transparent}\n'
    'html.ppp input:focus{border-color:rgba(255,61,160,.7);box-shadow:0 0 0 3px rgba(255,61,160,.18)}\n'
    'html.ppp label.rem input{accent-color:#ff3da0}\n'
    'html.ppp button{border-color:rgba(255,130,195,.38);background:linear-gradient(180deg,#c42b7f,#861d57);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 8px 24px rgba(134,29,87,.35)}\n'
    'html.ppp .eye.on{background:#ff8cc6!important}\n'
    'html.ppp .edge-top{background:#3f1028}\n'
    '</style>')

rep('<meta name="bd-build" content="', '''<script>
// pozvánka do PPP nebo naposledy přihlášený účet jen pro PPP → růžové přihlášení
(function () { try {
  if (/[#&]ppp=1/.test(location.hash) || localStorage.getItem('bd-ext') === 'ppp') {
    document.documentElement.classList.add('ppp');
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = '#3f1028';
  }
} catch (e) {} })();
</script>
<meta name="bd-build" content="''')

rep('<div class="card" id="card">\n  <div class="mark-wrap">',
    f'<div class="card" id="card">\n  <img class="ppp-logo" src="{LOGO}" alt="Přátelé Pepovy Pleše">\n  <div class="mark-wrap">')

# boot: účet jen pro PPP dostane jen klíč PPP → otevře ppp.bin (menší editor bez FBS)
rep("""async function boot(r) {
  $('#f').hidden = true; $('#sub').textContent = 'Otevírám editor…';
  try {
    const raw = Uint8Array.from(atob($('#bdapp').textContent.trim()), c => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(r.appkey), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const html = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12)));
    window.__BD = { url: GAS, token: r.token, nick: r.nick, role: r.role, key: r.appkey };""",
    """async function boot(r) {
  $('#f').hidden = true; $('#sub').textContent = 'Otevírám editor…';
  try {
    const pppOnly = !r.appkey && !!r.pppkey, ext = r.ext || (pppOnly ? 'ppp' : r.role === 'admin' ? 'all' : 'fbs');
    try { localStorage.setItem('bd-ext', ext); } catch (e) {}
    let raw;
    if (pppOnly) {
      document.documentElement.classList.add('ppp');
      const b = document.querySelector('meta[name="bd-build"]').content;
      const res = await fetch('ppp.bin?v=' + b, { cache: 'no-cache' }); if (!res.ok) throw new Error('HTTP ' + res.status);
      raw = new Uint8Array(await res.arrayBuffer());
    } else raw = Uint8Array.from(atob($('#bdapp').textContent.trim()), c => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(pppOnly ? r.pppkey : r.appkey), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const html = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12)));
    window.__BD = { url: GAS, token: r.token, nick: r.nick, role: r.role, key: r.appkey || '', pppkey: r.pppkey || '', ext };""")

# pozvánka do PPP: název týmu místo Birkis Design
rep("""  $('#sub').textContent = m === 'login' ? 'Přihlas se ke svému účtu' : m === 'join' ? 'Vítej! Zvol si jméno a heslo' : 'První spuštění: vytvoř účet správce';""",
    """  $('#sub').textContent = m === 'login' ? 'Přihlas se ke svému účtu' : m === 'join' ? 'Vítej! Zvol si jméno a heslo' : 'První spuštění: vytvoř účet správce';
  if (document.documentElement.classList.contains('ppp')) document.querySelector('h1').textContent = 'Přátelé Pepovy Pleše';""")

open(fn, 'w', encoding='utf-8').write(s)
print('OK', fn, len(s))
