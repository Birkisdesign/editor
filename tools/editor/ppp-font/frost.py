# Matné sklo jako u Výsledků: obsah pod obdélníkem (oříznutá kopie pozadí) rozostřit a lehce zvlnit.
import json,re,sys,base64,io
import numpy as np, cv2
def frost(png_bytes, amp=7.0, sc=5.0, sig=7.0, seed=1):
    a=cv2.imdecode(np.frombuffer(png_bytes,np.uint8),cv2.IMREAD_COLOR); h,w=a.shape[:2]
    rng=np.random.default_rng(seed)
    nx=cv2.GaussianBlur(rng.standard_normal((h,w)).astype(np.float32),(0,0),sc); ny=cv2.GaussianBlur(rng.standard_normal((h,w)).astype(np.float32),(0,0),sc)
    nx*=amp/(nx.std()*2.5); ny*=amp/(ny.std()*2.5)
    X,Y=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    b=cv2.remap(a,X+nx,Y+ny,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
    b=cv2.GaussianBlur(b,(0,0),sig)
    ok,enc=cv2.imencode('.jpg',b,[cv2.IMWRITE_JPEG_QUALITY,88]); return enc.tobytes()
if __name__=='__main__':
    fn=sys.argv[1]; boards=[int(x) for x in sys.argv[2].split(',')]
    d=json.load(open(fn))
    for i in boards:
        s=d['boards'][i]['svg']
        def rep(m):
            tag=m.group(2)
            if 'data-ge-frost' in tag: return m.group(0)
            h=re.search(r'href="data:[^;]+;base64,([^"]+)"',tag)
            nb=base64.b64encode(frost(base64.b64decode(h.group(1)))).decode()
            tag=tag[:h.start()]+'href="data:image/jpeg;base64,'+nb+'"'+tag[h.end():]
            return m.group(1)+tag.replace('<image ','<image data-ge-frost="1" ',1)
        s,n=re.subn(r'(<g mask="url\(#clipmask\d+\)">)(<image[^>]*/>)',rep,s); print(i,n)
        d['boards'][i]['svg']=s
    json.dump(d,open(fn,'w'),ensure_ascii=False)
