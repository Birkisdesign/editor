# pole s názvy týmů: zarovnání víceřádkových názvů na střed (data-ge-vmid) a maximální šířka (data-ge-maxw)
import json, sys
from playwright.sync_api import sync_playwright
CFG = {
 'vysledky': [{'two': ['Farmáři_brambor','Farmáři_brambor-2','Farmáři_brambor-3','Farmáři_brambor-4','Farmáři_brambor-5','Farmáři_brambor-6','Farmáři_brambor-7','Farmáři_brambor-8'], 'one': [], 'f': 1.55}],
 'playoff': [{'two': ['Farmáři_brambor','Kájovo_kůcí','Farmáři_brambor-2','Farmáři_brambor-3'], 'one': ['PPP','Icy_L_crew'], 'f': 1.55},
             {'two': ['Farmáři_brambor','Farmáři_brambor-2'], 'one': ['PPP','Icy_L_crew'], 'f': 1.55}],
 'tabulka': [None, {'tab': [['Farmáři_brambor','O000'],['Icy_L_crew','O000_kopie'],['Kájovo_kůcí','O000_kopie_2'],['PPP','O000_kopie_3']]}, None,
             {'tab': [['Farmáři_brambor','O000'],['Icy_L_crew','O000_kopie'],['Kájovo_kůcí','O000_kopie_2'],['PPP','O000_kopie_3']]}],
 'pavouk': [{'names': ['Farmáři_brambor_kopie_2','Farmáři_brambor_kopie_2-2','Farmáři_brambor-4','Farmáři_brambor_kopie-4','Farmáři_brambor','Farmáři_brambor_kopie','Farmáři_brambor-2','Farmáři_brambor_kopie-2','Farmáři_brambor-3','Farmáři_brambor_kopie-3','Farmáři_brambor_kopie_2-3','Farmáři_brambor_kopie_2-4'], 'f': 1.3}],
}
JS = r"""([svgText, cfg])=>{
  const doc=new DOMParser().parseFromString(svgText,'image/svg+xml'); const live=document.importNode(doc.documentElement,true);
  document.body.innerHTML=''; document.body.appendChild(live);
  const E=id=>live.querySelector(`[id="${id}"]`), A=(e,n)=>+e.getAttribute(n), log=[];
  const W=e=>e.getBBox().width;
  if(cfg.two){
    const two=cfg.two.map(E).filter(Boolean), maxw=Math.max(...two.map(W))*cfg.f;
    let ref=null;
    two.forEach(e=>{ const lh=A(e,'data-ge-lh'), ky=A(e,'data-ge-ky'); if(lh){ e.setAttribute('data-ge-by',Math.round((A(e,'data-ge-by')+lh*ky/2)*100)/100); e.setAttribute('data-ge-vmid','1'); ref=ref||e; } e.setAttribute('data-ge-maxw',Math.round(maxw)); log.push([e.id,'2ř',Math.round(maxw)]); });
    (cfg.one||[]).map(E).filter(Boolean).forEach(e=>{ if(ref){ const lhpx=A(ref,'data-ge-lh')*A(ref,'data-ge-ky'); e.setAttribute('data-ge-lh',Math.round(lhpx/A(e,'data-ge-ky')*100)/100); e.setAttribute('data-ge-vmid','1'); } e.setAttribute('data-ge-maxw',Math.round(maxw)); log.push([e.id,'1ř→2ř',Math.round(maxw)]); });
  }
  if(cfg.tab) cfg.tab.forEach(([n,s])=>{ const e=E(n), t=E(s); if(!e||!t) return; const mw=A(t,'data-ge-ax')-A(e,'data-ge-ax')-22; e.setAttribute('data-ge-maxw',Math.round(mw)); log.push([n,'tab',Math.round(mw)]); });
  if(cfg.names){ const ns=cfg.names.map(E).filter(Boolean), mw=Math.max(...ns.map(W))*cfg.f; ns.forEach(e=>{ e.setAttribute('data-ge-maxw',Math.round(mw)); }); log.push(['pavouk',ns.length,Math.round(mw)]); }
  return {svg:new XMLSerializer().serializeToString(live), log};
}"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 1080, 'height': 1920}); pg.set_content('<html><body style="margin:0"></body></html>')
    for k in sys.argv[1:]:
        f = f'ppp-{k}.json'; j = json.load(open(f))
        for i, b in enumerate(j['boards']):
            cfg = CFG[k][i] if i < len(CFG[k]) else None
            if not cfg: continue
            r = pg.evaluate(JS, [b['svg'], cfg]); b['svg'] = r['svg']; print(k, b['name'], r['log'])
        json.dump(j, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    br.close()
