# Automatika Třetin (Windows)

Skript hlídá zápasy FBS Olomouc na ceskyflorbal.cz:
- když skončí 1. nebo 2. třetina, vyrobí v editoru grafiku „Po n. třetině“ (story 1080×1920) a pošle ti ji
  na Telegram jako soubor PNG,
- když mu dáš klíč od GitHubu, zapisuje taky **výsledky do editoru** (skóre, třetiny, prodloužení/nájezdy, góly
  a vyloučení pro fulltime grafiku, časy zápasů, pohár a mládež) – dřív to dělaly úlohy v Claude na Macu.

## Jednorázové nastavení
1. Nainstaluj **Node.js LTS** z nodejs.org (výchozí volby).
2. Vytvoř složku, např. `C:\autotretiny`, otevři v ní příkazový řádek (do adresního řádku Průzkumníka napiš `cmd`
   a Enter) a spusť:
   `curl -fLO https://grafika.birkisdesign.cz/tools/autotretiny/aktualizovat.bat && aktualizovat.bat`
   Stáhne skript a nainstaluje, co potřebuje. (Jde to i postaru: zkopíruj tam tuhle složku a spusť `npm install`.)
3. **Telegram bot:** v Telegramu napiš @BotFather → `/newbot` → zvol jméno. Dostaneš klíč bota.
4. Zkopíruj `config.example.json` jako `config.json` a vlož do něj klíč bota (`telegramToken`).
   Klíč nikomu neposílej a nedávej ho na GitHub.
5. Napiš svému botovi v Telegramu jakoukoli zprávu, pak spusť `node autotretiny.mjs --chat`
   a vypsané číslo dej do `config.json` jako `telegramChat`.
6. Spusť `node autotretiny.mjs --test`. Otevře se Edge s editorem – **přihlas se** (heslo se pamatuje 14 dní).
   Skript pak vyrobí grafiku z posledního odehraného zápasu a pošle ji na Telegram.
7. Výsledky do editoru: viz níže.

## Běžné spuštění
Dvojklik na `start.bat`. Okno příkazového řádku i okno Edge nech otevřené (Edge může být minimalizovaný).
Mimo zápasy skript jen jednou za 10 minut zkontroluje rozpis. Od 15 minut před začátkem zápasu kontroluje
ceskyflorbal.cz každých 30 s. Grafiku pošle, jakmile web ukáže „Po 1. třetině“ / „Po 2. třetině“
(nebo už další třetinu).

Aby se spouštěl sám po zapnutí počítače: Win+R → `shell:startup` → vlož tam zástupce na `start.bat`.
Počítač během zápasu nesmí usnout (Nastavení → Napájení → Režim spánku: Nikdy).

Když vyprší přihlášení do editoru, přijde na Telegram upozornění – stačí se v okně Edge znovu přihlásit.

## Výsledky do editoru (results.json)
Skript zapisuje výsledky do souboru `results.json` v repozitáři editoru na GitHubu, editor si je odtud sám načítá.
Potřebuje k tomu klíč (token) od GitHubu, který smí měnit jen tenhle repozitář:

1. Na github.com (přihlášený jako Birkisdesign): fotka vpravo nahoře → **Settings** → úplně dole vlevo
   **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
   - Token name: `autotretiny`, Expiration: co nejdelší (např. 1 rok – až vyprší, přijde upozornění na Telegram),
   - Repository access: **Only select repositories** → `Birkisdesign/editor`,
   - Permissions: **Contents** → **Read and write** (nic dalšího není potřeba),
   - **Generate token** a token zkopíruj (začíná `github_pat_`).
2. Vlož ho do `config.json` jako `githubToken` (pozor na uvozovky a čárky na konci řádků):
   ```
   {
     "telegramToken": "…",
     "telegramChat": "…",
     "githubToken": "github_pat_…",
     "editor": "https://grafika.birkisdesign.cz/",
     "browser": "msedge"
   }
   ```
   Token nikomu neposílej a nedávej ho na GitHub (`config.json` se tam nenahrává).
3. Test: `node autotretiny.mjs --vysledky` – načte ceskyflorbal.cz v Edge a zapíše výsledky do editoru
   (na GitHubu přibude commit „Výsledky z ceskyflorbal.cz (PC)“).
4. Zavři okno se `start.bat` (pokud běží) a spusť ho znovu. Na Telegram přijde „Výsledky do editoru: zapnuto“.

Jak to běží:
- Během zápasu Olomouce (ženy, muži, pohár; od 10 minut před začátkem do konce) kontroluje ceskyflorbal.cz
  každé 2 minuty a do editoru zapisuje nejvýš jednou za 6 minut, konečný výsledek hned.
- Jinak jednou za 30 minut (v noci 0–7 ne): doplní časy zápasů, výsledky mládeže a opravy.
- Hned aktualizovat: pošli botovi **/vysledky** (odpoví, co se změnilo).
- Když se aktualizace delší dobu nedaří (počítač bez internetu, zavřený Edge, ověření na ceskyflorbal.cz…),
  přijde jedna zpráva na Telegram. Když se zase daří, nic nepřijde.
- Edge se s výsledky otevře hned po spuštění skriptu (ne až před zápasem).

## Aktualizace skriptu
Dvojklik na `aktualizovat.bat` – stáhne nejnovější verzi (`config.json` a přihlášení zůstanou). Pak zavři okno
se `start.bat` a spusť ho znovu.
