#!/usr/bin/env python3
"""Zapíše záplatu z tools/cfbu-extract.js do results.json.

Použití:  python3 tools/merge_results.py patch.json [results.json]
(patch.json = objekt {"sha256": …, "patch": {…}}, který vrátil tools/cfbu-extract.js)
Vypíše jednu řádku se shrnutím změn; když se nic nezměnilo, vypíše „Beze změn.“ a soubor nepřepíše.
S přepínačem --touch (tlačítko „↻ Hned“ v editoru) soubor zapíše vždy, aby editor poznal podle „updated“, že aktualizace doběhla.
"""
import hashlib
import json
import sys

def main():
    touch = '--touch' in sys.argv
    args = [a for a in sys.argv[1:] if a != '--touch']
    patch_path = args[0]
    res_path = args[1] if len(args) > 1 else 'results.json'
    with open(res_path, encoding='utf-8') as f:
        cur = json.load(f)
    with open(patch_path, encoding='utf-8') as f:
        patch = json.load(f)
    if 'patch' in patch:  # {sha256, sha256_core, patch} z tools/cfbu-extract.js → ověř, že se při přepisu nic nepoškodilo
        p = patch['patch']
        canon = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        sha = lambda o: hashlib.sha256(canon(o).encode('utf-8')).hexdigest()
        if patch.get('sha256') and sha(p) != patch['sha256']:
            # vynechaný pohár (full / n.pohar_muzi) nevadí – stačí, když sedí ligová část
            core = {'updated': p.get('updated'), 'n': {k: v for k, v in p.get('n', {}).items() if k in ('zeny', 'muzi')},
                    'rows': {k: v for k, v in p.get('rows', {}).items() if k in ('zeny', 'muzi')}, 'zapasy': p.get('zapasy', {})}
            if patch.get('sha256_core') and sha(core) == patch['sha256_core']:
                p = dict(core)
                print('(pohár v záplatě chyběl – zapsána jen liga)')
            else:
                sys.exit('CHYBA: kontrolní součet nesedí – záplata se při přepisu do souboru změnila. Zkopíruj ji znovu přesně.')
        patch = p

    # web se změnil (jiný počet ligových zápasů) → nic nezapisuj; pohár se rozrůstá, ten se nekontroluje
    for sec, n in patch.get('n', {}).items():
        if sec in ('zeny', 'muzi') and n != len(cur.get(sec, [])):
            sys.exit(f'CHYBA: {sec} má na webu {n} zápasů, v results.json {len(cur.get(sec, []))} – nic nezapsáno.')

    notes = []
    for sec in ('zeny', 'muzi'):
        rows = cur[sec]
        for r in patch.get('rows', {}).get(sec, []):
            if len(r) != 9:
                sys.exit(f'CHYBA: řádek {r!r} nemá 9 polí – nic nezapsáno.')
            i = next((k for k, x in enumerate(rows) if x[0] == r[0]), None)
            if i is None:
                sys.exit(f'CHYBA: kolo {r[0]} ({sec}) v results.json není – nic nezapsáno.')
            old = rows[i]
            if not r[8] and old[8]:
                r[8] = old[8]
            if r != old:
                rows[i] = r
                who = f"{'Ženy' if sec == 'zeny' else 'Muži'} {r[0]}. kolo {r[2]} – {r[3]}"
                if r[4] != old[4] or r[7] != old[7]:
                    live = bool(r[4]) and r[7] != 'odehráno'
                    notes.append(f"{who}: " + (f"živě {r[4]} ({r[7]})" if live else (r[4] or 'bez skóre')))
                else:
                    notes.append(f"{who}: upraveno")

    # pohár mužů: celý seznam zápasů FBS Olomouc (řádky podle id, přibývají další kola)
    full_changed = False
    for sec, rows in patch.get('full', {}).items():
        if any(len(r) != 9 for r in rows):
            sys.exit(f'CHYBA: {sec} má řádek, který nemá 9 polí – nic nezapsáno.')
        old_rows = {r[6]: r for r in cur.get(sec, [])}
        for r in rows:
            old = old_rows.get(r[6])
            if old and not r[8] and old[8]:
                r[8] = old[8]
            if r != old:
                who = f"{ {'pohar_muzi': 'Pohár mužů', 'juniori': 'Junioři', 'juniorky': 'Juniorky'}.get(sec, sec)} – {r[0]} {r[2]} – {r[3]}"
                live = bool(r[4]) and r[7] != 'odehráno'
                notes.append(f"{who}: " + (f"živě {r[4]} ({r[7]})" if live else (r[4] or (f'{r[1]} {r[8]}'.strip() if not old else 'upraveno'))))
        if rows != cur.get(sec):
            cur[sec] = rows
            full_changed = True

    zap = cur.get('zapasy', {})
    changed_z = [k for k, v in patch.get('zapasy', {}).items() if zap.get(k) != v]
    for k in changed_z:
        zap[k] = patch['zapasy'][k]

    if not notes and not changed_z and not full_changed:
        print('Beze změn.')
        if not touch:
            return

    out = {'updated': patch['updated'], 'zeny': cur['zeny'], 'muzi': cur['muzi']}
    for k in ('pohar_muzi', 'juniori', 'juniorky'):
        if cur.get(k):
            out[k] = cur[k]
    out['zapasy'] = dict(sorted(zap.items()))
    with open(res_path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    if notes or changed_z or full_changed:
        print('; '.join(notes) if notes else f'Doplněn průběh zápasů: {", ".join(changed_z)}')


if __name__ == '__main__':
    main()
