// Výsledky z ceskyflorbal.cz → results.json v repozitáři Birkisdesign/editor (přes GitHub API).
// Část Automatiky Třetin (autotretiny.mjs), zapne se, když je v config.json "githubToken".
// ceskyflorbal.cz pouští jen běžný prohlížeč, proto se čte přes kartu v Edge; data z webu vytahuje
// tools/cfbu-extract.js z repozitáře editoru (stejný skript, jaký dřív spouštěly úlohy v Claude na Macu).
// Během zápasu Olomouce (ženy, muži, pohár; od 10 min před začátkem do konce, nejdéle 3 h) kontroluje každé 2 min
// a zapisuje nejvýš jednou za 6 min (konečný výsledek hned). Jinak jednou za 30 min (v noci 0–7 ne): doplní časy
// zápasů, výsledky mládeže a opravy. Na Telegram píše jen tehdy, když se aktualizace nedaří (jednou na začátku poruchy).
// Ruční aktualizace: zpráva /vysledky botovi, nebo `node autotretiny.mjs --vysledky`.
const API = 'https://api.github.com/repos/Birkisdesign/editor/contents/';
const CF = 'https://www.ceskyflorbal.cz';
const MIN = 60e3;
const NAMES = { zeny: 'Ženy', muzi: 'Muži', pohar_muzi: 'Pohár mužů', juniori: 'Junioři', juniorky: 'Juniorky' };
const ORDER = ['pohar_muzi', 'juniori', 'juniorky'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// porovnání bez ohledu na pořadí klíčů (jako v Pythonu)
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const same = (a, b) => canon(a) === canon(b);
function limit(p, ms, msg) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(t));
}

/* ---------- sloučení záplaty do results.json (stejně jako tools/merge_results.py) ---------- */
// vrací { json, summary, final } (final = některý zápas právě skončil), nebo null, když se nic nezměnilo a touch = false
export function merge(cur, patch, touch = false) {
  const notes = [];
  let final = false;
  for (const sec of ['zeny', 'muzi']) {
    const n = (patch.n || {})[sec], have = (cur[sec] || []).length;
    if (n != null && n !== have) throw new Error(`${NAMES[sec]}: na webu ${n} zápasů, v results.json ${have} – změnil se rozpis, nic nezapsáno`);
  }
  // liga: řádky podle kola
  for (const sec of ['zeny', 'muzi']) for (const r of (patch.rows || {})[sec] || []) {
    if (!Array.isArray(r) || r.length !== 9) throw new Error(`${NAMES[sec]}: řádek nemá 9 polí – nic nezapsáno`);
    const rows = cur[sec], i = rows.findIndex(x => x[0] === r[0]);
    if (i < 0) throw new Error(`${NAMES[sec]}: kolo ${r[0]} v results.json není – nic nezapsáno`);
    const old = rows[i];
    if (!r[8] && old[8]) r[8] = old[8];
    if (same(r, old)) continue;
    rows[i] = r;
    const who = `${NAMES[sec]} ${r[0]}. kolo ${r[2]} – ${r[3]}`;
    if (r[4] !== old[4] || r[7] !== old[7]) notes.push(`${who}: ` + (r[4] && r[7] !== 'odehráno' ? `živě ${r[4]} (${r[7]})` : r[4] || 'bez skóre'));
    else notes.push(`${who}: upraveno`);
    if (r[7] === 'odehráno' && old[7] !== 'odehráno') final = true;
  }
  // pohár a mládež: celý seznam, řádky podle id zápasu (přibývají další kola)
  let fullChanged = false;
  for (const [sec, rows] of Object.entries(patch.full || {})) {
    if (!Array.isArray(rows) || rows.some(r => !Array.isArray(r) || r.length !== 9)) throw new Error(`${NAMES[sec] || sec}: řádek nemá 9 polí – nic nezapsáno`);
    const old = new Map((cur[sec] || []).map(r => [r[6], r]));
    for (const r of rows) {
      const o = old.get(r[6]);
      if (o && !r[8] && o[8]) r[8] = o[8];
      if (same(r, o)) continue;
      const live = r[4] && r[7] !== 'odehráno';
      notes.push(`${NAMES[sec] || sec} – ${r[0]} ${r[2]} – ${r[3]}: ` + (live ? `živě ${r[4]} (${r[7]})` : r[4] || (o ? 'upraveno' : `${r[1]} ${r[8]}`.trim())));
      if (r[7] === 'odehráno' && (!o || o[7] !== 'odehráno')) final = true;
    }
    if (!same(rows, cur[sec] || [])) { cur[sec] = rows; fullChanged = true; }
  }
  // průběh zápasů (góly, vyloučení, střely, hvězdy)
  const zap = cur.zapasy || {};
  const changedZ = Object.keys(patch.zapasy || {}).filter(k => !same(zap[k], patch.zapasy[k]));
  for (const k of changedZ) zap[k] = patch.zapasy[k];

  if (!notes.length && !changedZ.length && !fullChanged && !touch) return null;
  const out = { updated: patch.updated, zeny: cur.zeny, muzi: cur.muzi };
  for (const k of ORDER) if (cur[k] && cur[k].length) out[k] = cur[k];
  for (const k of Object.keys(cur)) if (!(k in out) && !ORDER.includes(k) && k !== 'zapasy') out[k] = cur[k]; // případné další sekce nech být
  out.zapasy = Object.fromEntries(Object.keys(zap).sort().map(k => [k, zap[k]]));
  const summary = notes.length ? notes.join('; ') : changedZ.length ? `Doplněn průběh zápasů: ${changedZ.join(', ')}` : 'Beze změn.';
  return { json: JSON.stringify(out), summary, final };
}

/* ---------- GitHub ---------- */
async function gh(token, method, file, body, raw = false) {
  const r = await fetch(API + file + (method === 'GET' ? '?ref=main' : ''), {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'autotretiny', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60e3),
  });
  if (r.ok) return raw ? r.text() : r.json();
  const j = await r.json().catch(() => ({})), msg = String(j.message || r.statusText || '');
  let why = `GitHub ${r.status}: ${msg}`, fatal = false;
  if (r.status === 401) { why = 'GitHub odmítl githubToken z config.json (neplatný nebo prošlý) – vytvoř nový podle NAVOD.md'; fatal = true; }
  else if ((r.status === 403 || r.status === 404) && !/rate limit/i.test(msg)) { why = 'githubToken nemá právo zapisovat do repozitáře Birkisdesign/editor (Contents: Read and write) – viz NAVOD.md'; fatal = true; }
  throw Object.assign(new Error(why), { status: r.status, fatal });
}
async function ghFile(token, file) {
  const f = await gh(token, 'GET', file);
  if (f.encoding === 'base64' && f.content) return { sha: f.sha, text: Buffer.from(f.content, 'base64').toString('utf8') };
  return { sha: f.sha, text: await gh(token, 'GET', file, null, true) }; // soubor nad 1 MB
}

/* ---------- ceskyflorbal.cz ---------- */
// karta musí být na ceskyflorbal.cz a web ji musí pouštět (Cloudflare); když ne, načti stránku znovu
async function ready(page, force) {
  for (let i = 0; i < 2; i++) {
    if (force || i || !page.url().startsWith(CF + '/')) {
      await page.goto(CF + '/', { waitUntil: 'domcontentloaded', timeout: 60e3 });
      await sleep(i ? 10e3 : 3e3); // ověření Cloudflare chvíli trvá
    }
    const s = await page.evaluate(async () => {
      try { return (await fetch('/', { method: 'HEAD', cache: 'no-store' })).status; } catch (e) { return 0; }
    }).catch(() => 0);
    if ((s >= 200 && s < 400) || s === 405) return;
  }
  throw new Error('ceskyflorbal.cz nepustil prohlížeč (ochrana Cloudflare) – podívej se do okna Edge, jestli tam nečeká ověření');
}
// běží teď zápas Olomouce (ženy, muži, pohár)? a kdy začíná okno dalšího? (podle results.json na webu editoru)
async function windows(editor) {
  const j = await (await fetch(editor + 'results.json?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(30e3) })).json();
  const now = Date.now(), d = new Date(now), sy = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
  let busy = false, next = Infinity;
  for (const k of ['zeny', 'muzi', 'pohar_muzi']) for (const r of j[k] || []) {
    const m = /(\d+)\.\s*(\d+)\./.exec(r[1] || ''), t = /(\d+):(\d+)/.exec(r[8] || '');
    if (!m || !t || r[7] === 'odehráno') continue;
    const start = +new Date(+m[2] >= 7 ? sy : sy + 1, +m[2] - 1, +m[1], +t[1], +t[2]);
    if (now >= start - 10 * MIN && now <= start + 3 * 3600e3) busy = true;
    else if (start - 10 * MIN > now) next = Math.min(next, start - 10 * MIN);
  }
  return { busy, next };
}
const night = t => { const d = new Date(t); if (d.getHours() < 7) { d.setHours(7, 0, 0, 0); return +d; } return t; };
function reason(e) {
  const m = String((e && e.message) || e);
  if (e && e.fatal) return m;
  if (/has been closed|Target closed|crash/i.test(m)) return 'okno Edge se zavřelo (skript ho otevře znovu)';
  if (/ERR_INTERNET|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_NETWORK|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|fetch failed|Failed to fetch/i.test(m))
    return 'počítač je bez internetu nebo web neodpovídá';
  if (/vypršel|Timeout|timed out|aborted/i.test(m)) return 'web neodpovídá (vypršel čas)';
  return m.replace(/^\w+\.\w+: /, '').split('\n')[0].slice(0, 200);
}

/* ---------- hlavní část ---------- */
// cfTab() = vrátí kartu prohlížeče (Playwright Page), ve které se dá otevřít ceskyflorbal.cz
export function createVysledky({ cfg, editor = 'https://grafika.birkisdesign.cz/', log = console.log, tgText = async () => {}, cfTab }) {
  const token = String(cfg.githubToken || '').trim();
  if (!token || /^SEM-/i.test(token)) return null;
  const TG = `https://api.telegram.org/bot${cfg.telegramToken}/`;
  const st = { due: 0, lastCommit: 0, fails: 0, warned: false, reload: false, offset: 0, cmds: false };

  async function run({ touch = false, hold = false } = {}) {
    const page = await cfTab();
    await ready(page, st.reload);
    const { text: code } = await ghFile(token, 'tools/cfbu-extract.js');
    if (!/const patch\b/.test(code)) throw new Error('tools/cfbu-extract.js v repozitáři editoru nevypadá správně');
    const patch = await limit(page.evaluate(`(async () => {\n${code}\n;return patch;\n})()`), 3 * MIN, 'ceskyflorbal.cz neodpovídá (vypršel čas)');
    if (!patch || !patch.n || !patch.updated) throw new Error('ceskyflorbal.cz nevrátil data – změnil se web?');
    if (!patch.n.zeny && !patch.n.muzi) throw new Error('ceskyflorbal.cz nevrátil žádné zápasy (ochrana Cloudflare?)');
    for (let attempt = 0; ; attempt++) {
      const f = await ghFile(token, 'results.json');
      const res = merge(JSON.parse(f.text), structuredClone(patch), touch);
      if (!res) return { summary: 'Beze změn.' };
      if (hold && !res.final) return { summary: res.summary, held: true };
      try {
        await gh(token, 'PUT', 'results.json', { message: 'Výsledky z ceskyflorbal.cz (PC)', content: Buffer.from(res.json, 'utf8').toString('base64'), sha: f.sha, branch: 'main' });
        st.lastCommit = Date.now();
        return { summary: res.summary, committed: true };
      } catch (e) {
        if (attempt < 2 && (e.status === 409 || e.status === 422)) { await sleep(2000); continue; } // mezitím přibyl jiný commit
        throw e;
      }
    }
  }
  function ok() {
    if (st.fails) log(`Výsledky se zase daří aktualizovat (po ${st.fails} neúspěšných pokusech).`);
    st.fails = 0; st.warned = false; st.reload = false;
  }
  async function fail(e, manual = false) {
    st.fails++; st.reload = true;
    const why = reason(e);
    log('Výsledky – chyba:', (e && e.message) || e);
    if (manual) st.warned = true; // odpověď na /vysledky už důvod obsahuje
    else if (!st.warned && (st.fails >= 3 || (e && e.fatal))) { // jednorázový výpadek nehlas
      st.warned = true;
      await tgText(`Výsledky FBS se nepodařilo aktualizovat: ${why}. Skóre zatím zadej v editoru ručně.`);
    }
    return why;
  }
  // volá se z hlavní smyčky; sama pozná, jestli je čas na kontrolu
  async function tick() {
    if (Date.now() < st.due) return;
    let w = { busy: false, next: Infinity }, good = false;
    try { w = await windows(editor); } catch (e) { log('Výsledky – rozpis z webu editoru se nenačetl:', e.message); }
    try {
      const r = await run({ hold: w.busy && Date.now() - st.lastCommit < 6 * MIN });
      if (r.committed) log('Výsledky zapsány do editoru:', r.summary);
      else if (r.held) log('Výsledky (zapíšu při další kontrole):', r.summary);
      ok(); good = true;
    } catch (e) {
      try { await fail(e); } catch (er) {}
    }
    let next = Date.now() + (!good ? 3 * MIN : w.busy ? 2 * MIN : 30 * MIN);
    if (!w.busy) next = Math.min(night(next), w.next);
    st.due = next;
  }
  async function tg(method, body, ms = 30e3) {
    const r = await fetch(TG + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    return r.json();
  }
  async function command(text) {
    if (/^\/?v[yý]sledky/i.test(text)) {
      log('Telegram: ruční aktualizace výsledků');
      try { const r = await run({ touch: true }); ok(); await tgText(`Výsledky v editoru aktualizovány ✅\n${r.summary}`); }
      catch (e) { const why = await fail(e, true); await tgText(`Výsledky se nepodařilo aktualizovat: ${why}`); }
    } else if (text.startsWith('/')) {
      await tgText('Příkaz /vysledky – hned aktualizuje výsledky v editoru.');
    }
  }
  // čekání mezi kontrolami; mezitím poslouchá zprávy pro bota (/vysledky)
  async function idle(ms) {
    const end = Date.now() + ms;
    if (!st.cmds) {
      st.cmds = true;
      tg('setMyCommands', { commands: [{ command: 'vysledky', description: 'Hned aktualizovat výsledky v editoru' }] }).catch(() => {});
    }
    while (end - Date.now() >= 1000) {
      const t = Math.min(50, Math.floor((end - Date.now()) / 1000));
      let j = null;
      const t0 = Date.now();
      try { j = await tg('getUpdates', { offset: st.offset, timeout: t, allowed_updates: ['message'] }, (t + 15) * 1000); } catch (e) {}
      if (!j || !j.ok) { await sleep(Math.max(0, Math.min(20e3, end - Date.now()))); continue; }
      if (!(j.result || []).length && Date.now() - t0 < 1000) await sleep(Math.max(0, Math.min(5e3, end - Date.now()))); // pojistka proti zacyklení
      for (const u of j.result || []) {
        st.offset = u.update_id + 1;
        const m = u.message;
        if (!m || String(m.chat && m.chat.id) !== String(cfg.telegramChat) || Date.now() / 1e3 - m.date > 600) continue; // cizí nebo staré zprávy ne
        try { await command(String(m.text || '').trim()); } catch (e) { log('Telegram – příkaz selhal:', e.message); }
      }
    }
  }
  async function once() { const r = await run({ touch: true }); ok(); return r.summary; }
  return { tick, idle, once, nextIn: () => Math.max(0, st.due - Date.now()) };
}
