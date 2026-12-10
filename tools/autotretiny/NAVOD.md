# Automatika Třetin (Windows)

Skript hlídá zápasy FBS Olomouc na ceskyflorbal.cz. Když skončí 1. nebo 2. třetina, vyrobí v editoru
grafiku „Po n. třetině“ (story 1080×1920) a pošle ti ji na Telegram jako soubor PNG.

## Jednorázové nastavení
1. Nainstaluj **Node.js LTS** z nodejs.org (výchozí volby).
2. Zkopíruj tuhle složku `autotretiny` na počítač, např. do `C:\autotretiny`.
3. V té složce otevři příkazový řádek (do adresního řádku Průzkumníka napiš `cmd` a Enter) a spusť `npm install`.
4. **Telegram bot:** v Telegramu napiš @BotFather → `/newbot` → zvol jméno. Dostaneš klíč bota.
5. Zkopíruj `config.example.json` jako `config.json` a vlož do něj klíč bota (`telegramToken`).
   Klíč nikomu neposílej a nedávej ho na GitHub.
6. Napiš svému botovi v Telegramu jakoukoli zprávu, pak spusť `node autotretiny.mjs --chat`
   a vypsané číslo dej do `config.json` jako `telegramChat`.
7. Spusť `node autotretiny.mjs --test`. Otevře se Edge s editorem – **přihlas se** (heslo se pamatuje 14 dní).
   Skript pak vyrobí grafiku z posledního odehraného zápasu a pošle ji na Telegram.

## Běžné spuštění
Dvojklik na `start.bat`. Okno příkazového řádku i okno Edge nech otevřené (Edge může být minimalizovaný).
Mimo zápasy skript jen jednou za 10 minut zkontroluje rozpis. Od 15 minut před začátkem zápasu kontroluje
ceskyflorbal.cz každých 30 s. Grafiku pošle, jakmile web ukáže „Po 1. třetině“ / „Po 2. třetině“
(nebo už další třetinu).

Aby se spouštěl sám po zapnutí počítače: Win+R → `shell:startup` → vlož tam zástupce na `start.bat`.
Počítač během zápasu nesmí usnout (Nastavení → Napájení → Režim spánku: Nikdy).

Když vyprší přihlášení do editoru, přijde na Telegram upozornění – stačí se v okně Edge znovu přihlásit.
