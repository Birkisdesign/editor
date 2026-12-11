#!/usr/bin/env python3
"""Kdy má úloha „Aktualizovat výsledky FBS Olomouc“ běžet příště.

Použití:  python3 tools/plan.py [results.json] [--now 2026-11-29T19:30]
Vypíše JSON: {"next": "YYYY-MM-DDTHH:MM:00[Europe/Prague]", "why": "…"}

Pravidla (přání uživatele: kontrolovat jen kolem zápasů):
- zápas ještě nezačal → první kontrola 20 min po začátku,
- během zápasu každých 20 min, od 1 h 40 min po začátku každých 10 min (aby byl konečný výsledek rychle v grafice),
- 3 h po začátku bez konečného výsledku → ještě jednou příští den v 9:00,
- dva dny před dalším zápasem ve 12:00 kontrola rozpisu (změna času); chybí-li u zápasu v příštích 10 dnech čas,
  zkouší se to denně ve 12:00.
"""
import json
import re
import sys
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo('Europe/Prague')


def at(day, hh, mm=0):
    return datetime(day.year, day.month, day.day, hh, mm, tzinfo=TZ)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--now')]
    now = datetime.now(TZ)
    for i, a in enumerate(sys.argv):
        if a.startswith('--now'):
            v = a.split('=', 1)[1] if '=' in a else sys.argv[i + 1]
            now = datetime.fromisoformat(v).replace(tzinfo=TZ)
    path = args[0] if args and not args[0].startswith('20') else 'results.json'
    with open(path, encoding='utf-8') as f:
        data = json.load(f)

    season = now.year if now.month >= 7 else now.year - 1
    cands = []  # (čas, důvod)
    next_start = None  # začátek nejbližšího budoucího zápasu se známým časem
    for sec in ('zeny', 'muzi', 'pohar_muzi', 'juniori', 'juniorky'):
        for r in data.get(sec, []):
            m = re.search(r'(\d+)\.\s*(\d+)\.', r[1] or '')
            if not m or r[7] == 'odehráno':
                continue
            d, mon = int(m.group(1)), int(m.group(2))
            day = datetime(season if mon >= 7 else season + 1, mon, d, tzinfo=TZ)
            t = re.match(r'^(\d{1,2}):(\d{2})$', r[8] or '')
            start = at(day, int(t.group(1)), int(t.group(2))) if t else None
            who = {'zeny': f'ženy {r[0]}. kolo', 'muzi': f'muži {r[0]}. kolo'}.get(sec, f'pohár mužů – {r[0]}')
            if start:
                if now < start + timedelta(minutes=18):
                    cands.append((start + timedelta(minutes=20), f'{who}: první kontrola po začátku'))
                elif now < start + timedelta(hours=3):
                    step = 20 if now < start + timedelta(minutes=100) else 10
                    cands.append((now + timedelta(minutes=step), f'{who}: během zápasu'))
                elif now < start + timedelta(hours=24):
                    nm = at(now + timedelta(days=1), 9) if now.hour >= 9 else at(now, 9)
                    if nm < start + timedelta(hours=27):
                        cands.append((nm, f'{who}: konečný výsledek zatím chybí'))
                if start > now and (next_start is None or start < next_start):
                    next_start = start
            elif day.date() >= now.date():
                # čas zatím není zveřejněný
                if (day - now).days <= 10:
                    cands.append((at(now + timedelta(days=1), 12) if now.hour >= 12 else at(now, 12),
                                  f'{who}: čekám na čas začátku'))
                else:
                    cands.append((max(at(day - timedelta(days=10), 12), now + timedelta(minutes=5)),
                                  f'{who}: kontrola rozpisu'))

    # dva dny před dalším zápasem ve 12:00 znovu zkontroluj rozpis
    if next_start and next_start - now > timedelta(days=3):
        cands.append((at(next_start - timedelta(days=2), 12), 'kontrola rozpisu před zápasem'))

    if not cands:
        cands.append((at(now + timedelta(days=7), 12), 'žádný další zápas v rozpisu'))
    when, why = min(cands)
    when = max(when, now + timedelta(minutes=2))
    print(json.dumps({'next': when.strftime('%Y-%m-%dT%H:%M:00') + '[Europe/Prague]', 'why': why}, ensure_ascii=False))


if __name__ == '__main__':
    main()
