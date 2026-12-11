// Výsledky FBS Olomouc z ceskyflorbal.cz pro editor grafik (grafika.birkisdesign.cz).
// Spouští se v kartě https://www.ceskyflorbal.cz/… ve vestavěném prohlížeči (web pouští jen běžný prohlížeč).
// Vrátí krátkou „záplatu“ jen se změnami proti results.json na webu editoru: objekt {sha256, patch};
// ulož ho jako JSON do souboru a zapiš do results.json přes tools/merge_results.py (ověří kontrolní součet).
const dec = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// cup = pohár: kolo je text („osmifinále“, „4. kolo“, „Vrcholová část“), bere se jen FBS Olomouc
function parse(html, cup) {
  const items = [];
  html.split(/<div class="Match(?: [^"]*)?">/).slice(1).forEach(ch => {
    const names = [], re = /<p class="Match-teamName">([^<]*)</g; let m;
    while ((m = re.exec(ch))) names.push(dec(m[1]));
    if (names.length < 2 || !(cup ? names.includes('FBS Olomouc') : /Olomouc/.test(names.join('|')))) return;
    const g = r => { const x = r.exec(ch); return x ? dec(x[1]) : ''; };
    const link = /\/match\/detail\/default\/(\d+)">\s*([^<]*?)\s*</.exec(ch);
    const center = (/Match-centerContent[\s\S]*?<\/div>/.exec(ch) || [''])[0];
    const sc = /Match-score/.test(center) && link ? dec(link[2]) : '';
    const tm = /Match-startTime/.test(center) && link ? dec(link[2]) : '';
    const st = g(/Match-status">([^<]*)</);
    items.push([cup ? g(/Match-round">([^<]*)</) : g(/Match-round">(\d+)/), g(/<time class="Match-date"[^>]*>([^<]*)</), names[0], names[1], sc, '', link ? link[1] : '',
      sc ? (/odehr/.test(st) ? 'odehráno' : st) : '', tm === '00:00' ? '' : tm]);
  });
  return items;
}
const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
// „Lucie NÁDENÍKOVÁ“ → „Lucie Nádeníková“
const cap = s => String(s || '').split(' ').map(w => w.length > 1 && /\p{Lu}{2}/u.test(w) && w === w.toLocaleUpperCase('cs')
  ? w[0] + w.slice(1).toLocaleLowerCase('cs') : w).join(' ');
function detail(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const bar = d.querySelectorAll('.MatchHeader-infoBar span');
  const z = { skore: T(d.querySelector('.MatchHeader-score')).replace(/\s+/g, ''), tretiny: T(bar[0]),
    stav: T(d.querySelector('.MatchHeader-infoBar .end,.MatchHeader-infoBar .live')) || T(bar[1]),
    goly: [], vylouceni: [], strely: '', hvezdy: [] };
  // góly: [čas, D/H (domácí/hosté), stav po gólu, střelec, asistence]
  let h = 0, a = 0;
  d.querySelectorAll('.MatchCenter-goalsAndAssists tr').forEach(tr => {
    const td = tr.querySelectorAll('td'), m = /(\d+)\s*:\s*(\d+)/.exec(T(td[0])); if (!m) return;
    const H = +m[1], A = +m[2], tm = H > h ? 'D' : A > a ? 'H' : ''; h = H; a = A;
    z.goly.push([T(td[1] && td[1].querySelector('.MatchCenter-goalsAndAssists--desktop')) || T(td[1]), tm, H + ':' + A,
      T(td[4]), T(td[5]).replace(/^\(\s*|\s*\)$/g, '')]);
  });
  // vyloučení: [čas, D/H, hráč, minuty, přestupek]
  d.querySelectorAll('.Timeline-event').forEach(ev => {
    const box = ev.querySelector('.Timeline-time+div'), cls = box ? box.className : '';
    ev.querySelectorAll('.Timeline-win-row').forEach((row, i) => {
      const im = row.querySelector('img'); if (!im || !/whistle/.test(im.getAttribute('src') || '')) return;
      const lt = T(row.querySelector('.Timeline-win-left')).split(' ');
      const p = ((row.querySelector('.Timeline-win-right') || {}).innerHTML || '').split(/<br\s*\/?>/i).map(x => dec(x.replace(/<[^>]+>/g, '')));
      z.vylouceni.push([lt[lt.length - 1], i === 0 ? (/-home/.test(cls) ? 'D' : /-quest/.test(cls) ? 'H' : '') : '', cap(p[1]), p[0] || '', p[2] || '']);
    });
  });
  d.querySelectorAll('.MatchCenter-stats').forEach(s => { if (/^Střely$/i.test(T(s.querySelector('b')))) z.strely = [...s.querySelectorAll('span')].map(T).join(':'); });
  z.hvezdy = ['.MatchCenter-player-home', '.MatchCenter-player-quest'].map(q => cap(T(d.querySelector(q + ' .MatchCenter-player-title strong'))));
  return z;
}
// datum „NE, 29. 11.“ → Date (sezóna: červenec–prosinec = rok začátku sezóny, leden–červen = rok poté)
const SY = new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1;
const dateOf = s => { const m = /(\d+)\.\s*(\d+)\./.exec(s || ''); return m ? new Date(+m[2] >= 7 ? SY : SY + 1, +m[2] - 1, +m[1]) : null; };
const cur = await (await fetch('https://grafika.birkisdesign.cz/results.json?t=' + Date.now(), { cache: 'no-store' })).json();
const patch = { updated: new Date().toISOString(), n: {}, rows: {}, full: {}, zapasy: {} };
// zeny/muzi: řádky podle kola; pohar_muzi (Pohár ČF mužů): řádky podle id zápasu, posílá se celý seznam (přibývají kola)
for (const [k, c, cup] of [['zeny', '8XW1', false], ['muzi', '8XM2', false], ['pohar_muzi', '8XMP', true], ['juniori', '8XJ1', true], ['juniorky', '8XD1', true]]) { // mládež: CE liga juniorů, 1. liga juniorek
  const L = parse(await (await fetch('/competition/detail/matches/' + c, { cache: 'no-store' })).text(), cup);
  patch.n[k] = L.length; patch.rows[k] = [];
  for (const r of L) {
    const old = (cur[k] || []).find(x => cup ? x[6] === r[6] : x[0] === r[0]) || [];
    const day = dateOf(r[1]), recent = day && Date.now() - day.getTime() < 7 * 864e5;
    if (r[4] && (recent || old[4] !== r[4] || old[7] !== r[7])) {
      const t = await (await fetch('/match/detail/default/' + r[6], { cache: 'no-store' })).text();
      const b = /MatchHeader-infoBar">\s*<span>\s*([^<]*?)\s*<\/span>/.exec(t); r[5] = b ? dec(b[1]) : '';
      const z = detail(t);
      // po konci zápasu ber skóre a stav z hlavičky zápasu (seznam se o pár minut opožďuje)
      if (/UKON/i.test(z.stav) && /^\d+:\d+/.test(z.skore)) { r[4] = z.skore; r[7] = 'odehráno'; }
      if ((recent || /HRAJE/i.test(z.stav)) && JSON.stringify(z) !== JSON.stringify((cur.zapasy || {})[r[6]])) patch.zapasy[r[6]] = z;
    } else if (r[4]) r[5] = old[5] || '';
    if (!r[8] && old[8]) r[8] = old[8]; // u běžícího/odehraného zápasu web místo času ukazuje skóre
    if (JSON.stringify(r) !== JSON.stringify(old)) patch.rows[k].push(r);
  }
  if (cup) { if (JSON.stringify(L) !== JSON.stringify(cur[k] || [])) patch.full[k] = L; delete patch.rows[k]; }
}
// kontrolní součet, ať se záplata při přepisu do souboru nepoškodí (ověřuje ho merge_results.py);
// počítá se z JSONu se seřazenými klíči, takže nezáleží na pořadí klíčů při přepisu
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const hex = async str => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
// sha256_core = jen liga (bez poháru) – kdyby se při přepisu vynechaly klíče full / n.pohar_muzi, liga se zapíše i tak
const core = { updated: patch.updated, n: { zeny: patch.n.zeny, muzi: patch.n.muzi }, rows: patch.rows, zapasy: patch.zapasy };
({ sha256: await hex(canon(patch)), sha256_core: await hex(canon(core)), patch })
