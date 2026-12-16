/**
 * Přátelé Pepovy Pleše (soubor „Plán“ v projektu Olomouc web):
 *  – stav výstupu v redakčním plánu: editor ho zapíše do sloupce „Stav“ v Google tabulce (PPP_PLAN v Kód.gs),
 *  – data z webu turnaje ppp.kolpol.cz (zápasy, skóre, tabulky skupin) pro grafiky PPP.
 * V Kód.gs je v doGet jeden řádek: if (p.a === 'pppstav' || p.a === 'pppweb') { … return out(pppExtra(p, me)); }
 *
 * JEDNORÁZOVĚ: po vložení vyber nahoře funkci povolitTabulku a klikni Spustit → povol přístup k Tabulkám.
 * Teprve potom Nasadit → Spravovat nasazení → tužka → Nová verze → Nasadit.
 */
const PPP_STAVY = ['Naplánováno', 'Připravuje se', 'Připraveno', 'Hotovo', 'Publikováno'];

function pppStav(p, me) {
  const st = String(p.stav || '').trim();
  if (PPP_STAVY.indexOf(st) < 0) return { error: 'stav' };
  // jen účty, které PPP upravují (Prohlížet nestačí)
  const u = me.key ? acc(me.nick) : null;
  if (u && typeof u2Perm === 'function' && u2Perm(u).ppp !== 'edit') return { error: 'pristup' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    let sh;
    try { sh = SpreadsheetApp.openById(props().getProperty('PPP_PLAN') || PPP_PLAN).getSheets()[0]; }
    catch (e) { return { error: 'povolit tabulku (' + String(e && e.message || e).slice(0, 80) + ')' }; }
    const v = sh.getDataRange().getDisplayValues();
    const hi = v.findIndex(r => String(r[0]).trim() === 'Datum'); if (hi < 0) return { error: 'v tabulce chybí řádek s hlavičkou Datum' };
    const H = v[hi].map(x => String(x).trim()), cD = H.indexOf('Datum'), cT = H.indexOf('Čas'), cR = H.indexOf('Rubrika'), cS = H.indexOf('Stav');
    if (cS < 0) return { error: 'v tabulce chybí sloupec Stav' };
    const key = r => [r[cD], cT < 0 ? '' : r[cT], cR < 0 ? '' : r[cR]].map(x => String(x || '').trim()).join('|');
    const want = [p.d, p.t, p.r].map(x => String(x || '').trim()).join('|');
    let row = parseInt(p.row, 10); // pořadí řádku v tabulce od 0 (stejné jako v CSV, které editor čte)
    if (!(row > hi && row < v.length && key(v[row]) === want)) row = v.findIndex((r, i) => i > hi && key(r) === want);
    if (row < 0) return { error: 'řádek nenalezen' };
    sh.getRange(row + 1, cS + 1).setValue(st);
    SpreadsheetApp.flush();
    // načtený plán v mezipaměti hned opravit, ať ostatní nevidí starý stav
    const c = CacheService.getScriptCache(), hit = c.get('pppplan');
    if (hit) try { const j = JSON.parse(hit); if (j.rows && j.rows[row]) { j.rows[row][cS] = st; c.put('pppplan', JSON.stringify(j), 120); } } catch (e) { c.remove('pppplan'); }
    return { ok: true, row: row, stav: st, by: me.nick };
  } finally { lock.releaseLock(); }
}

// JEDNORÁZOVĚ: vyber tuto funkci a klikni Spustit → povol skriptu přístup k Tabulkám (zápis stavu do plánu).
function povolitTabulku() {
  const ss = SpreadsheetApp.openById(props().getProperty('PPP_PLAN') || PPP_PLAN);
  Logger.log('Přístup k tabulce povolen: ' + ss.getName());
}

// ---------- web turnaje ppp.kolpol.cz: zápasy (match-data.php) a tabulky skupin (groups.php) ----------
const PPP_WEB = 'https://ppp.kolpol.cz';
function pppWeb() {
  const c = CacheService.getScriptCache(), hit = c.get('pppweb'); if (hit) return JSON.parse(hit);
  const o = { muteHttpExceptions: true, followRedirects: true };
  const [rm, rg] = UrlFetchApp.fetchAll([Object.assign({ url: PPP_WEB + '/matches.php' }, o), Object.assign({ url: PPP_WEB + '/groups.php' }, o)]);
  if (rm.getResponseCode() !== 200) return { error: 'web turnaje ' + rm.getResponseCode() };
  const ids = []; rm.getContentText().replace(/match\.php\?id=(\d+)/g, (m, id) => { if (ids.indexOf(id) < 0) ids.push(id); return m; });
  const req = id => Object.assign({ url: PPP_WEB + '/match-data.php?id=' + id, headers: { Accept: 'application/json' } }, o);
  const side = s => s ? { name: String(s.name || ''), score: s.score == null ? null : s.score, winner: !!s.winner } : { name: '', score: null, winner: false };
  const parse = r => {
    try { if (!r || r.getResponseCode() !== 200) return null; const j = JSON.parse(r.getContentText()), m = j && j.match;
      return m ? { id: m.id, date: m.date, time: m.time, type: m.type, status: m.status, period: m.periodLabel, home: side(m.home), away: side(m.away) } : null; } catch (e) { return null; }
  };
  let got = [];
  try { got = ids.length ? UrlFetchApp.fetchAll(ids.map(req)).map(parse) : []; } catch (e) { got = ids.map(() => null); }
  // web turnaje občas na hromadný dotaz neodpoví u všech zápasů → chybějící načíst znovu po jednom
  for (let k = 0; k < 3 && got.some(x => !x); k++) {
    if (k) Utilities.sleep(500);
    got = got.map((x, i) => { if (x) return x; try { return parse(UrlFetchApp.fetch(req(ids[i]).url, req(ids[i]))); } catch (e) { return null; } });
  }
  const matches = got.filter(Boolean), missing = ids.filter((id, i) => !got[i]);
  const res = { matches: matches, missing: missing, groups: rg.getResponseCode() === 200 ? pppGroups(rg.getContentText()) : {}, t: Date.now() };
  try { c.put('pppweb', JSON.stringify(res), missing.length ? 5 : 30); } catch (e) {}
  return res;
}
function pppGroups(html) {
  const txt = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
  const out = {};
  html.split(/<section\b/).slice(1).forEach(sec => {
    const g = /Skupina\s+([A-Z])/.exec(txt((/<h2[\s\S]*?<\/h2>/.exec(sec) || [''])[0])); if (!g) return;
    const rows = [];
    (sec.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g) || []).forEach(tr => {
      const td = (tr.match(/<td\b[\s\S]*?<\/td>/g) || []).map(txt); if (td.length < 5) return;
      rows.push({ rank: parseInt(td[0], 10) || rows.length + 1, name: td[1], z: +td[2] || 0, score: td[3], pts: +td[4] || 0 });
    });
    if (rows.length) out[g[1]] = rows;
  });
  return out;
}
// jeden řádek v Kód.gs (doGet) volá všechny akce PPP z tohoto souboru
function pppExtra(p, me) {
  if (p.a === 'pppstav') return pppStav(p, me);
  if (p.a === 'pppweb') return pppWeb();
  return { error: 'akce' };
}
