# Sestavení editoru (index.html + ppp.bin)

Zdrojem editoru je jeho odemčená podoba – v repozitáři je jen zamčená (AES-GCM).
Klíče jsou jen v Apps Scriptu „Olomouc web“: `APPKEY` (celý editor a šablony FBS)
a `PPPKEY` (rozšíření Přátelé Pepovy Pleše). Do repozitáře se nikdy nezapisují.

1. Odemknout:
   `BDKEY=<APPKEY> BDKEY_PPP=<PPPKEY> python3 tools/editor/bdcrypt.py open . /tmp/editor`
   → `/tmp/editor/bdapp.html` (celý editor) a `/tmp/editor/templates/*` (šablony).
2. Upravit `/tmp/editor/bdapp.html`.
3. Zamknout zpět do `index.html` (zároveň se zvýší `bd-build`, otevřené stránky se samy obnoví):
   `BDKEY=<APPKEY> python3 tools/editor/bdcrypt.py seal . /tmp/editor/bdapp.html`
4. Verze pro účty jen do PPP (bez knihovny log FBS a údajů správce), zamčená klíčem PPP:
   `python3 tools/editor/mkppp.py /tmp/editor/bdapp.html /tmp/editor/ppp.html`
   `BDKEY=<PPPKEY> python3 tools/editor/bdcrypt.py enc /tmp/editor/ppp.html ppp.bin`
5. Šablony: `templates/<sekce>-<id>.bin`. Šablony PPP (`templates/ppp-*.bin`) zamyká `PPPKEY`,
   ostatní `APPKEY` (`bdcrypt.py enc <soubor.json> <soubor.bin> BDKEY_PPP`).

Přihlašovací stránka (nezamčená část `index.html`) pustí účet „jen PPP“ do `ppp.bin`, ostatní do bloku `bdapp`.
Růžový vzhled PPP se počítá v prohlížeči z hlavních stylů (`window.bdTheme`) – po změně stylů se nic negeneruje.

**Pozor – přihlašovací stránka:** když se `index.html` sestavuje znovu z původní šablony přihlášení (starý `build_shell.py`),
vypadne z něj načítání `ppp.bin` a účty „jen PPP“ se nepřihlásí. Po takovém sestavení vždy spustit
`python3 tools/editor/patch_shell_ppp.py index.html tools/editor/ppp-96.webp` (před `bdcrypt.py seal`).
Kontrola: v nezamčené části `index.html` musí být `ppp.bin` a `pppkey`.
