# Výsledky z ceskyflorbal.cz → results.json

ceskyflorbal.cz pouští jen běžný prohlížeč. Výsledky proto čte:
- **skript na PC** – `autotretiny/vysledky.mjs` v Automatice Třetin (Edge přes Playwright, zápis přes GitHub API
  s tokenem v `config.json`; během zápasu každé 2 min, jinak po 30 min; ručně `/vysledky` botovi), viz `autotretiny/NAVOD.md`,
- nebo úlohy v Claude přes vestavěný prohlížeč na Macu („Výsledky FBS – zápas …“, „… mládež po víkendu“).

Obě cesty používají stejný `cfbu-extract.js`; slučování dělá `merge_results.py`, ve skriptu na PC jeho přepis
do JS (`merge()` ve `vysledky.mjs` – při změně jednoho uprav i druhý).

1. `cfbu-extract.js` – spustí se v kartě www.ceskyflorbal.cz; vrátí `{sha256, sha256_core, patch}` se změnami proti
   results.json na webu (skóre, třetiny, stav, čas začátku) a s průběhem zápasů (góly se střelci
   a asistencemi, vyloučení, střely, hvězdy zápasu).
2. `merge_results.py patch.json results.json` – ověří kontrolní součet (ze seřazených klíčů, na pořadí klíčů
   nezáleží; když se při přepisu vynechá pohár, zapíše aspoň ligu podle `sha256_core`) a zapíše změny.
3. `plan.py results.json` – řekne, kdy úlohu spustit příště (během zápasu po 20 min, ke konci po 10 min).

results.json: `zeny` / `muzi` = řádky `[kolo, datum, domácí, hosté, skóre, třetiny, id, stav, čas]`,
`pohar_muzi` = zápasy FBS Olomouc v Poháru ČF mužů (8XMP) ve stejném tvaru, kolo je text („osmifinále“),
`juniori` (CE liga juniorů, 8XJ1) a `juniorky` (1. liga juniorek, 8XD1) = zápasy FBS Olomouc stejně jako pohár (kolo je text „9. kolo“),
řádky se párují podle id a přibývají další kola,
`zapasy` = průběh podle id zápasu: `goly` `[čas, D/H, stav, střelec, asistence]`,
`vylouceni` `[čas, D/H, hráč, minuty, přestupek]`, `strely` „domácí:hosté“, `hvezdy` `[domácí, hosté]`.
4. `status.py ok | chyba "důvod"` – stav automatiky v `tools/status.json`; oznámení na telefon jen při první
   chybě po úspěchu (vypíše NOTIFY), návrat do pořádku je tichý.
