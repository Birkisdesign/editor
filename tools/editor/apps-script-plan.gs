/**
 * Přátelé Pepovy Pleše – stav výstupu v redakčním plánu (soubor „Plán“ v projektu Olomouc web).
 * Editor grafik mění stav (Naplánováno / Připravuje se / Připraveno / Hotovo / Publikováno)
 * a tahle funkce ho zapíše do sloupce „Stav“ v Google tabulce s plánem (PPP_PLAN v Kód.gs).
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
