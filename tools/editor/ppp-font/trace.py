# Font.psd (textové vrstvy) → sady znaků pro editor (stejný tvar jako glyphSets v editoru)
import json, sys, numpy as np
from PIL import Image
from skimage import measure
L = json.load(open('/home/claude/work/font/layers.json'))
HINT = {'Eurostile-Reg': 'Reg', 'Eurostile-Bla': 'Bla', 'Eurostile-Bol': 'Bol'}
def area(p): x, y = p[:, 0], p[:, 1]; return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)
def inside(pt, poly):
    x, y = pt; n = len(poly); c = False; j = n - 1
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi: c = not c
        j = i
    return c
out = []
for lay in L:
    font = lay['font']; im = np.array(Image.open(f'/home/claude/work/font/{font}.png'))[:, :, 3].astype(float)
    A = np.pad(im, 2)
    cs = [c[:, ::-1] - 2 for c in measure.find_contours(A, 127.5)]  # (x,y)
    cs = [measure.approximate_polygon(c, 0.3) for c in cs if len(c) > 8]
    cs = [c[:-1] if np.allclose(c[0], c[-1]) else c for c in cs]
    polys = []
    for c in cs:
        b = (c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max())
        polys.append({'p': c, 'b': b, 'a': abs(area(c))})
    # díry: obrys uvnitř většího obrysu
    for i, P in enumerate(polys):
        P['parent'] = None; best = None
        for j, Q in enumerate(polys):
            if i == j or Q['a'] <= P['a']: continue
            if Q['b'][0] <= P['b'][0] and Q['b'][1] <= P['b'][1] and Q['b'][2] >= P['b'][2] and Q['b'][3] >= P['b'][3] and inside(P['p'][0], Q['p']):
                if best is None or Q['a'] < polys[best]['a']: best = j
        P['parent'] = best
    depth = lambda i: 0 if polys[i]['parent'] is None else 1 + depth(polys[i]['parent'])
    for i, P in enumerate(polys):
        P['hole'] = depth(i) % 2 == 1
        s = area(P['p'])
        if (s > 0) == P['hole']: P['p'] = P['p'][::-1]  # vnější a díry opačně (nonzero)
    outer = [P for P in polys if not P['hole']]
    # řádky podle prázdných pruhů
    prof = (im > 20).any(axis=1); bands = []; y = 0; H = len(prof)
    while y < H:
        if prof[y]:
            y0 = y
            while y < H and prof[y]: y += 1
            bands.append((y0, y))
        y += 1
    lines = lay['text'].split('\n')
    print(font, 'pruhy', bands)
    while len(bands) > len(lines):
        k = min(range(len(bands)), key=lambda i: bands[i][1] - bands[i][0])
        j = k + 1 if k + 1 < len(bands) else k - 1
        a, b = sorted([k, j]); bands[a] = (bands[a][0], bands[b][1]); del bands[b]
    assert len(bands) == len(lines), (font, len(bands), len(lines))
    glyphs_all = []; rowsinfo = []
    for (y0, y1), line in zip(bands, lines):
        chars = line.split(' ')
        mine = sorted([P for P in outer if y0 - 1 <= (P['b'][1] + P['b'][3]) / 2 <= y1 + 1], key=lambda P: P['b'][0])
        cl = []
        for P in mine:
            if cl and P['b'][0] <= cl[-1]['x1'] + 1: cl[-1]['m'].append(P); cl[-1]['x1'] = max(cl[-1]['x1'], P['b'][2])
            else: cl.append({'x0': P['b'][0], 'x1': P['b'][2], 'm': [P]})
        while len(cl) > len(chars):
            k = min(range(len(cl) - 1), key=lambda i: cl[i + 1]['x0'] - cl[i]['x1'])
            a, b = cl[k], cl[k + 1]; a['x1'] = max(a['x1'], b['x1']); a['m'] += b['m']; del cl[k + 1]
        assert len(cl) == len(chars), (font, line, len(cl), len(chars))
        for c, ch in zip(cl, chars):
            ms = c['m']; ids = {id(P) for P in ms}
            # díry patří k obrysům znaku
            parts = ms + [Q for Q in polys if Q['hole'] and Q['parent'] is not None and id(polys[Q['parent']]) in ids]
            c.update(ch=ch, y0=min(P['b'][1] for P in ms), y1=max(P['b'][3] for P in ms), parts=parts)
        nodesc = [c['y1'] for c in cl if c['ch'] not in 'pgjqy,;()/|+×-–#&%·„“"\'' ] or [c['y1'] for c in cl]
        base = float(np.median(nodesc))
        rowsinfo.append((cl, base))
    capc = [base - c['y0'] for cl, base in rowsinfo for c in cl if c['ch'] in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']
    capH = float(np.median(capc))
    outgaps = [cl[i + 1]['x0'] - cl[i]['x1'] for cl, base in rowsinfo for i in range(len(cl) - 1)]
    gap = capH * 0.08; space = max(capH * 0.15, float(np.median(outgaps)) - gap)
    glyphs = []; ink = 0; boxa = 0
    for cl, base in rowsinfo:
        for c in cl:
            d = ''
            for P in c['parts']:
                pts = P['p']; d += 'M' + ' L'.join(f'{x - c["x0"]:.2f} {y - base:.2f}' for x, y in pts) + 'Z'
            glyphs.append({'ch': c['ch'], 'w': round(c['x1'] - c['x0'], 2), 'top': round(c['y0'] - base, 2), 'bot': round(c['y1'] - base, 2), 'd': d})
            boxa += (c['x1'] - c['x0']) * (c['y1'] - c['y0'])
    density = float(im.sum() / 255 / boxa)
    out.append({'name': '@' + HINT[font] + ' (Font.psd)', 'hint': HINT[font], 'density': round(density, 4), 'capH': round(capH, 3), 'gap': round(gap, 3), 'space': round(space, 3), 'glyphs': glyphs})
    print(font, 'znaků', len(glyphs), 'capH', round(capH, 1), 'gap', round(gap, 1), 'space', round(space, 1), 'density', round(density, 3), 'délka', sum(len(g['d']) for g in glyphs))
json.dump(out, open('/home/claude/work/font/glyphsets.json', 'w'), ensure_ascii=False)
