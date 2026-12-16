# tmavá dekorativní písmena A/B (a velké A u tabulky): mírné rozmazání + krytí 85 %
import json, sys, os
from playwright.sync_api import sync_playwright
JS = r"""(svgText)=>{
  const doc=new DOMParser().parseFromString(svgText,'image/svg+xml'); const svg=doc.documentElement;
  document.body.innerHTML=''; const live=document.importNode(svg,true); document.body.appendChild(live);
  const els=[...live.querySelectorAll('g[data-ge-gtext]')].filter(e=>/^[AB1]$/.test(e.getAttribute('data-ge-text')||'') && /181,\s*26,\s*114/.test(e.getAttribute('style')||''));
  const NS='http://www.w3.org/2000/svg'; let defs=live.querySelector('defs'); if(!defs){defs=document.createElementNS(NS,'defs'); live.insertBefore(defs,live.firstChild);}
  const out=[];
  els.forEach((e,i)=>{
    const bb=e.getBBox(), m=e.getCTM(), root=live.getCTM?live.getScreenCTM():null;
    const sc=Math.hypot(m.a,m.b)/(root?Math.hypot(root.a,root.b):1);
    const hpx=bb.height*sc, px=Math.max(2,Math.min(6,hpx*0.012)), sd=px/sc;
    const fid='ppp-soft-'+i; const f=document.createElementNS(NS,'filter'); f.setAttribute('id',fid);
    f.setAttribute('x','-20%'); f.setAttribute('y','-20%'); f.setAttribute('width','140%'); f.setAttribute('height','140%');
    const gb=document.createElementNS(NS,'feGaussianBlur'); gb.setAttribute('stdDeviation',(Math.round(sd*100)/100)); f.appendChild(gb); defs.appendChild(f);
    e.setAttribute('filter','url(#'+fid+')'); e.setAttribute('style',(e.getAttribute('style')||'').replace(/opacity:[^;]*;?/g,'')+'opacity:0.85;');
    out.push([e.id,e.getAttribute('data-ge-text'),Math.round(hpx),Math.round(px*10)/10]);
  });
  return {svg:new XMLSerializer().serializeToString(live), out};
}"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 1080, 'height': 1920}); pg.set_content('<html><body style="margin:0"></body></html>')
    for k in sys.argv[1:]:
        f = f'ppp-{k}.json'; j = json.load(open(f))
        for b in j['boards']:
            r = pg.evaluate(JS, b['svg']); b['svg'] = r['svg']; print(k, b['name'], r['out'])
        json.dump(j, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    br.close()
