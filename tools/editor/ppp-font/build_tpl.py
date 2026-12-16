import json,re,base64,io
from PIL import Image
S=json.load(open('g_Skupiny+play_off.json'))['boards']; T=json.load(open('g_Tabulka CC.json'))['boards']
by={b['name']:b for b in S}
def shrink(m):
    t,d=m.group(1),m.group(2)
    if len(d)<1_000_000: return m.group(0)
    im=Image.open(io.BytesIO(base64.b64decode(d))); im.load()
    has_a = im.mode in ('RGBA','LA') and im.getchannel('A').getextrema()[0] < 255
    buf=io.BytesIO()
    if has_a: im.save(buf,'WEBP',quality=86,method=5); mt='webp'
    else: im.convert('RGB').save(buf,'JPEG',quality=88,optimize=True,progressive=True); mt='jpeg'
    return f'data:image/{mt};base64,'+base64.b64encode(buf.getvalue()).decode()
def B(b,name): return {'name':name,'w':b['w'],'h':b['h'],'svg':re.sub(r'data:image/([\w+.-]+);base64,([^"]+)',shrink,b['svg'])}
tpl={'vysledky':[B(by['Výsledky_skupina'],'Výsledky')],
 'playoff':[B(by['Play_off_1_cast'],'Čtvrtfinále a o 7. místo'),B(by['Play_off_finále_O3'],'Finále a o bronz')],
 'pavouk':[B(by['Pavouk_play_off'],'Pavouk')],
 'tabulka':[B(T[0],'Story s fotkou'),B(T[1],'Story'),B(T[2],'Post s fotkou'),B(T[3],'Post')]}
for k,v in tpl.items():
    json.dump({'v':1,'boards':v},open(f'ppp-{k}.json','w'),ensure_ascii=False,separators=(',',':'))
    print(k,sum(len(b['svg']) for b in v))
