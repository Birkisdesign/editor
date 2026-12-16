# Sklo (glass effect) nad obdélníky s oříznutým pozadím: 10 % bílá + světlý vnitřní okraj, čáry pod sklem zůstávají ostré.
import json,re,sys
FILT='<filter id="pppglass" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/><feComposite in="SourceAlpha" in2="b" operator="out" result="e"/><feComponentTransfer in="e" result="e2"><feFuncA type="linear" slope="0.75"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="e2" operator="in" result="g1"/><feFlood flood-color="#fff" flood-opacity="0.1"/><feComposite in2="SourceAlpha" operator="in" result="g2"/><feMerge><feMergeNode in="g2"/><feMergeNode in="g1"/></feMerge></filter>'
for fn in sys.argv[1:]:
    d=json.load(open(fn)); n=0
    for b in d['boards']:
        s=b['svg']
        if 'id="pppglass"' in s or 'clipbase' not in s: continue
        def add(m):
            global n
            k=m.group(1); base=re.search(r'<g id="clipbase'+k+r'">(.*?)</g>',s,re.S).group(1)
            imgs=re.findall(r'<image\b[^>]*/>',base)
            if len(imgs)!=1: print('skip',k,len(imgs)); return m.group(0)
            img=re.sub(r'\s(filter|opacity|id)="[^"]*"','',imgs[0]).replace('<image ','<image data-ge-glass="1" pointer-events="none" filter="url(#pppglass)" ',1)
            n+=1; return m.group(0)+img
        s=re.sub(r'<g mask="url\(#clipmask(\d+)\)">.*?</g>',add,s,flags=re.S)
        s=s.replace('<defs>','<defs>'+FILT,1); b['svg']=s
    json.dump(d,open(fn,'w'),ensure_ascii=False); print(fn,n)
