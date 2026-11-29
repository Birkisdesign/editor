#!/usr/bin/env python3
"""Stav automatiky výsledků v tools/status.json – aby oznámení na telefon přišlo jen jednou, při první chybě.

python3 tools/status.py ok              → aktualizace prošla
python3 tools/status.py chyba "důvod"   → aktualizace se nepovedla

Vypisuje řádky:
  NOTIFY  – první chyba po úspěchu → pošli oznámení na telefon
  COMMIT  – status.json se změnil → commitni ho (spolu s results.json, pokud se měnil)
  TRVA od <čas>  – chyba trvá, oznámení už odešlo dřív → nic neposílej
"""
import json
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

PATH = 'tools/status.json'


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else ''
    if what not in ('ok', 'chyba'):
        sys.exit('Použití: status.py ok | chyba "důvod"')
    try:
        with open(PATH, encoding='utf-8') as f:
            st = json.load(f)
    except (OSError, ValueError):
        st = {'ok': True}
    now = datetime.now(ZoneInfo('Europe/Prague')).strftime('%Y-%m-%d %H:%M')
    if what == 'ok':
        if st.get('ok', True):
            return
        new = {'ok': True, 'od': now}
    else:
        if not st.get('ok', True):
            print('TRVA od ' + st.get('od', '?'))
            return
        new = {'ok': False, 'od': now, 'chyba': ' '.join(sys.argv[2:])[:300]}
        print('NOTIFY')
    with open(PATH, 'w', encoding='utf-8') as f:
        f.write(json.dumps(new, ensure_ascii=False))
    print('COMMIT')


if __name__ == '__main__':
    main()
