# Crypto Monitor – BTC / BNB / SOL

Egyszerű, statikus GitHub Pages dashboard, 5 percenkénti automatikus frissítéssel.

## Mit mutat az első verzió?
- Binance Spot 24 órás árfolyamváltozás és forgalom
- Binance USDⓈ-M Futures Open Interest aktuális névértéke
- Aktuális funding rate
- 24 órás, Binance Spot 5 perces gyertyákból becsült taker-flow / CVD

## Fontos korlátok
- A CVD kizárólag a Binance spot piac 288 darab 5 perces gyertyájából számolt becslés, nem teljes piaci CVD.
- Az első verzió még nem mutat OI 24 órás változást és likvidálási volument.
- Az OI aktuális érték, nem historikus idősor.
- A publikus API-k elérhetősége, CORS-beállításai és limitjei változhatnak.
- A dashboard nem ad kereskedési jelzést, és nem küld megbízást.

## GitHub Pages telepítése
1. Hozz létre egy új GitHub repositoryt, például `crypto-monitor` néven.
2. Töltsd fel az `index.html`, `style.css`, `app.js` és `README.md` fájlokat a repository gyökerébe.
3. A repositoryban nyisd meg: **Settings → Pages**.
4. A Build and deployment résznél válaszd: **Deploy from a branch**.
5. Branch: `main`, folder: `/ (root)`, majd Save.
6. Néhány perc múlva a GitHub megadja az oldal címét.

## Helyi teszt
A legegyszerűbb VS Code Live Server bővítményével vagy egy helyi HTTP szerverrel megnyitni. Ne a fájl tartalmát másold a böngésző címsorába: az `index.html` fájlt kell megnyitni.

## Következő fejlesztési lépések
1. OI 24 órás változás historikus Binance futures adatokból.
2. Likvidálások 24 órás összesítése.
3. Grafikonok és 1h / 24h / 7d idősíkok.
4. CVD és OI idősorok mentése külső adattárolóba, ha később saját történeti adatbázist szeretnénk.

## v1.1
Árfolyamgrafikonok: BTC, BNB, SOL; közös 1H/4H/24H/7D/30D választó. A charts.js fájlt is fel kell tölteni. A grafikon a Binance spot gyertyák záróárait mutatja, az utolsó gyertya még nyitott lehet. Az időtáv a gyertyák időrácsához igazodik.

## v1.2
Egyetlen gyertyagrafikon, BTC/BNB/SOL választó, kiemelt aktív gombok. SMA 8/13/21/50/200 a záróárakból, 199 előzetes gyertyával. A 200-as átlag a kiválasztott gyertya-intervallum 200 egységét jelenti. A még nyitott gyertya és az átlagai változhatnak. Frissítés: a ZIP öt fájljával írd felül a repository gyökerében lévő fájlokat.
