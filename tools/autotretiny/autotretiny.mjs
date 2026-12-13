// Automatika Třetin – FBS Olomouc (grafika.birkisdesign.cz)
// Hlídá zápasy Olomouce na ceskyflorbal.cz. Když skončí 1. nebo 2. třetina, vyrobí v editoru grafiku
// „Po n. třetině“ a pošle ji na Telegram.
// Spuštění: start.bat (nebo `node autotretiny.mjs`). Test nastavení: `node autotretiny.mjs --test`.
// ID chatu pro config.json: napiš botovi zprávu a spusť `node autotretiny.mjs --chat`.
// Výsledky do editoru (results.json): vysledky.mjs, zapne se s "githubToken" v config.json; test `node autotretiny.mjs --vysledky`.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVysledky } from './vysledky.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CFG = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { console.error('Chyba v config.json (zkontroluj uvozovky a čárky):', e.message); process.exit(1); }
})();
const EDITOR = CFG.editor || 'https://grafika.birkisdesign.cz/';
const CF = 'https://www.ceskyflorbal.cz';
const STATE_F = path.join(DIR, 'stav.json');
const COMP = { zeny: '8XW1', muzi: '8XM2', pohar_muzi: '8XMP' };
const SEC = { zeny: 'zeny', muzi: 'muzi', pohar_muzi: 'muzi' };

const log = (...a) => console.log(new Date().toLocaleTimeString('cs-CZ'), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let state = {}; try { state = JSON.parse(fs.readFileSync(STATE_F, 'utf8')); } catch (e) {}
const save = () => fs.writeFileSync(STATE_F, JSON.stringify(state, null, 1));

/* ---------- Telegram ---------- */
const TG = `https://api.telegram.org/bot${CFG.telegramToken}/`;
async function tgText(text) {
  try { await fetch(TG + 'sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: CFG.telegramChat, text }) }); }
  catch (e) { log('Telegram – zprávu se nepodařilo poslat:', e.message); }
}
async function tgFile(dataUrl, name, caption) {
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const fd = new FormData(); fd.append('chat_id', String(CFG.telegramChat)); fd.append('caption', caption);
  fd.append('document', new Blob([buf], { type: 'image/png' }), name);
  const j = await (await fetch(TG + 'sendDocument', { method: 'POST', body: fd })).json();
  if (!j.ok) throw new Error('Telegram: ' + (j.description || 'chyba'));
}
if (process.argv.includes('--chat')) {
  const j = await (await fetch(TG + 'getUpdates')).json();
  const ids = [...new Set((j.result || []).map(u => (u.message || u.channel_post || {}).chat).filter(Boolean).map(c => `${c.id}  (${c.title || c.first_name || ''})`))];
  console.log(ids.length ? 'ID chatu (dej do config.json jako "telegramChat"):\n' + ids.join('\n') : 'Nic – nejdřív napiš botovi v Telegramu libovolnou zprávu a spusť znovu.');
  process.exit(0);
}

/* ---------- rozpis z editoru ---------- */
// řádek: [kolo, datum „NE, 13. 12.“, domácí, hosté, skóre, třetiny, id, stav, čas „17:30“]
async function fixtures() {
  const j = await (await fetch(EDITOR + 'results.json?t=' + Date.now(), { cache: 'no-store' })).json();
  const out = [];
  for (const k of Object.keys(COMP)) for (const r of j[k] || []) {
    const m = /(\d+)\.\s*(\d+)\./.exec(r[1] || ''), t = /(\d+):(\d+)/.exec(r[8] || '');
    if (!m || !r[6]) continue;
    const now = new Date(), y = now.getMonth() >= 6 ? (+m[2] >= 7 ? now.getFullYear() : now.getFullYear() + 1) : (+m[2] >= 7 ? now.getFullYear() - 1 : now.getFullYear());
    const start = new Date(y, +m[2] - 1, +m[1], t ? +t[1] : 12, t ? +t[2] : 0);
    out.push({ key: k, sec: SEC[k], id: String(r[6]), home: r[2], away: r[3], start, timeKnown: !!t });
  }
  return out;
}

/* ---------- prohlížeč ---------- */
let ctx, cfPage, edPage;
async function browser() {
  if (ctx) return;
  ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil-edge'), {
    channel: CFG.browser || 'msedge', headless: false, viewport: null,
    args: ['--disable-blink-features=AutomationControlled', '--start-minimized'] });
  ctx.on('close', () => { ctx = null; cfPage = null; edPage = null; });
  const pages = ctx.pages();
  cfPage = pages[0] || await ctx.newPage(); await cfPage.goto(CF + '/', { waitUntil: 'domcontentloaded' });
  edPage = await ctx.newPage(); await edPage.goto(EDITOR, { waitUntil: 'domcontentloaded' });
}
// karta s ceskyflorbal.cz pro výsledky (vysledky.mjs); když ji někdo zavřel, otevři novou
async function cfTab() {
  await browser();
  if (cfPage.isClosed()) { cfPage = await ctx.newPage(); await cfPage.goto(CF + '/', { waitUntil: 'domcontentloaded' }); }
  return cfPage;
}
const V = createVysledky({ cfg: CFG, editor: EDITOR, log, tgText, cfTab }); // null = bez githubToken (výsledky vypnuté)
// stav zápasu: ze seznamu soutěže (Match-status „Po 1. třetině“) a z hlavičky zápasu (třetiny, skóre)
async function matchState(m) {
  return await cfPage.evaluate(async ({ comp, id }) => {
    const dec = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const list = await (await fetch('/competition/detail/matches/' + comp, { cache: 'no-store' })).text();
    let status = '';
    for (const ch of list.split(/<div class="Match(?: [^"]*)?">/).slice(1)) {
      if (!ch.includes('/match/detail/default/' + id + '"')) continue;
      const x = /Match-status">([^<]*)</.exec(ch); status = x ? dec(x[1]) : ''; break;
    }
    const d = new DOMParser().parseFromString(await (await fetch('/match/detail/default/' + id, { cache: 'no-store' })).text(), 'text/html');
    const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const bar = d.querySelectorAll('.MatchHeader-infoBar span');
    return { status, per: T(bar[0]), live: T(d.querySelector('.MatchHeader-infoBar .live,.MatchHeader-infoBar .end')), sc: T(d.querySelector('.MatchHeader-score')).replace(/\s+/g, '') };
  }, { comp: COMP[m.key], id: m.id });
}
async function editorReady() {
  for (let i = 0; i < 30; i++) {
    try { if (await edPage.evaluate(() => typeof window.geAuto === 'function')) return true; } catch (e) {}
    await sleep(2000);
  }
  return false;
}
async function render(m, st, n) {
  if (!(await editorReady())) {
    await edPage.goto(EDITOR, { waitUntil: 'domcontentloaded' }).catch(() => {});
    if (!(await editorReady())) throw new Error('editor není přihlášený – přihlas se v okně Edge, které skript otevřel');
  }
  return await edPage.evaluate(o => window.geAuto(o), { sec: m.sec, id: m.id, per: st.per, sc: st.sc, n });
}
async function send(m, st, n) {
  const k = m.id + ':' + n; if (state[k]) return;
  log(`Konec ${n}. třetiny: ${m.home} – ${m.away} (${st.per})`);
  try {
    const r = await render(m, st, n);
    const parts = st.per.split(/\s*-\s*/).slice(0, n).map(x => /(\d+):(\d+)/.exec(x)).filter(Boolean);
    const cum = parts.reduce((a, p) => [a[0] + +p[1], a[1] + +p[2]], [0, 0]).join(':');
    await tgFile(r.png, r.name, `Po ${n}. třetině: ${m.home} ${cum} ${m.away}`);
    state[k] = new Date().toISOString(); save(); log('Odesláno na Telegram.');
  } catch (e) {
    log('Chyba:', e.message);
    if (!state[k + ':err']) { state[k + ':err'] = 1; save(); await tgText(`Grafiku po ${n}. třetině (${m.home} – ${m.away}) se nepodařilo vyrobit: ${e.message}`); }
  }
}

/* ---------- test ---------- */
if (process.argv.includes('--test')) {
  await browser();
  const L = (await fixtures()).filter(m => m.start < new Date()).sort((a, b) => b.start - a.start);
  const m = L[0]; if (!m) { console.log('V rozpisu není odehraný zápas.'); process.exit(1); }
  log('Test na zápase', m.home, '–', m.away);
  const st = await matchState(m); log('ceskyflorbal.cz:', st);
  try { const r = await render(m, st, 1); await tgFile(r.png, r.name, `TEST – Po 1. třetině: ${m.home} – ${m.away}`); log('Test odeslán na Telegram.'); }
  catch (e) { log('Test selhal:', e.message); }
  await ctx.close(); process.exit(0);
}
if (process.argv.includes('--vysledky')) {
  if (!V) { console.log('V config.json chybí "githubToken" – viz NAVOD.md, část Výsledky do editoru.'); process.exit(1); }
  try { log('Výsledky zapsány do editoru:', await V.once()); }
  catch (e) { log('Výsledky se nepodařilo aktualizovat:', e.message); }
  await ctx?.close(); process.exit(0);
}

/* ---------- hlavní smyčka ---------- */
log('Automatika Třetin běží. Okno Edge nezavírej (může být minimalizované).' + (V ? ' Výsledky do editoru: zapnuto.' : ''));
await tgText('Automatika Třetin spuštěna ✅' + (V ? '\nVýsledky do editoru: zapnuto (/vysledky = aktualizovat hned)' : ''));
for (;;) {
  let wait = 10 * 60e3;
  try {
    const now = Date.now();
    const inWin = m => m.timeKnown ? now >= m.start - 15 * 60e3 && now <= m.start + 3 * 3600e3
      : new Date(now).toDateString() === m.start.toDateString() && new Date(now).getHours() >= 9 && new Date(now).getHours() < 23; // bez času: celý den
    const live = (await fixtures()).filter(m => inWin(m) && !state[m.id + ':done'] && !(state[m.id + ':1'] && state[m.id + ':2']));
    if (live.length) {
      await browser(); wait = 30e3;
      if (!state.loginWarn || now - state.loginWarn > 3 * 3600e3) {
        if (!(await editorReady())) { state.loginWarn = now; save(); await tgText('Automatika Třetin: editor v okně Edge není přihlášený – přihlas se, ať se grafiky můžou vyrobit.'); }
      }
      for (const m of live) {
        const st = await matchState(m);
        if (/UKON/i.test(st.live)) { state[m.id + ':done'] = 1; save(); continue; } // po zápase už nic neposílej
        // seznam soutěže: „Po 1. třetině“ / „2. třetina“ / „Po 2. třetině“ / „3. třetina“ / „Prodloužení“
        const po = /Po (\d)\. třetin/i.exec(st.status), hraje = /^(\d)\. třetin/i.exec(st.status);
        const done = po ? +po[1] : hraje ? +hraje[1] - 1 : /prodlou|nájezd|po 3/i.test(st.status) ? 3 : 0;
        for (const n of [1, 2]) if (done >= n) await send(m, st, n);
      }
    }
  } catch (e) {
    log('Chyba smyčky:', e.message); wait = 60e3;
    if (/Target|closed|crash/i.test(e.message)) { try { await ctx?.close(); } catch (er) {} ctx = null; }
  }
  if (V) { await V.tick(); wait = Math.min(wait, V.nextIn()); } // výsledky do editoru (sama hlídá, kdy je čas)
  await (V ? V.idle(wait) : sleep(wait)); // V.idle mezitím poslouchá /vysledky na Telegramu
}
