# Bájná horda — spec v0.1 (pracovní název)

Pixel-art survivor hra pro mobil v prohlížeči (inspirace: Survivor.io). Ovládání jedním palcem, útoky automaticky.

## 1. Jádro hry (jeden run)
- Pohled shora, na výšku (180×320 logických pixelů, nearest-neighbour upscale). Virtuální joystick vlevo dole / klávesy WASD na PC.
- Hráč se hýbe, zbraně střílejí samy. Příšery se valí v vlnách ze všech stran, padají XP krystaly, mince, srdíčka (heal), magnet.
- Level-up v runu → vyber 1 ze 3 vylepšení (zbraň nebo pasivka). Max 5 zbraní + 5 pasivek, každá lvl 1–6 (evoluce zbraně = lvl 7).
- Run = 8 minut, na konci boss. Smrt = run končí, odměna se vyplatí zkrácená (50 %).
- Zbraně (MVP 6): vrhací nože, rotující čepele, šoková vlna, blesk (řetěz), bumerang, ohnivá bomba.
- Pasivky (MVP 6): max HP, rychlost, poškození, rychlost útoku, dosah sběru, bonus XP.

## 2. Dva režimy, každý má vlastní dungeony
| | Single | Multiplayer (co-op) |
|---|---|---|
| Dungeony | 13: s1 Louka → … → s13 Houska (tabulka níže) | 5 co-op (m1 Jeskyně → … → m5 Rusalčí jezero) + 2 raidy (r1 Navia, r2 Divoký lov) |
| Postup | odemykáš dungeony postupně dokončením předchozího | stejně, ale **samostatný postup** |
| Speciál | rostoucí obtížnost, boss na konci | větší hordy, 2 bossové, oživení spoluhráče (stůj u něj 3 s) |
| Hráči | 1 | 1–6 |

### Tabulka dungeonů (20)
Zdroj: `shared/data.js` (`DUNGEONS`, `ARMS` s `legend`). Číslo diff násobí HP a poškození nepřátel, boss hp je základ před násobením stupněm bosse (×0.5 / 2 / 5 u co-op, ×0.25 / 1.25 / 3.5 u single). Mechaniky: `peat` (s10 pomalé louže), `piles` (s11 kostnice), `gust` (s12 vítr), `gates` (s13 brány), `tide` (m5 příboj), `mark` (r2 roh).

| id | název CS / EN | režim | mechanika | diff | boss hp | bossové | legendární zbraň |
|---|---|---|---|---|---|---|---|
| s1 | Louka / Meadow | single | — | 1.3 | 1650 | Bořivoj (fox), Spytihněv (boar), Vratislav (tur) | Palice Lesního obra / Forest Giant's Club |
| s2 | Krypta / Crypt | single | — | 1.35 | 2300 | Soběslav (havran), Ctibor (zmije), Vladislav (kun) | Meč Kostěného knížete / Bone Prince's Sword |
| s3 | Sopka / Volcano | single | — | 1.8 | 3100 | Bohuslav (mlok), Václav (kohout), Jindřich (zarptak) | Kladivo Ohnivého Golema / Fire Golem's Hammer |
| s4 | Černý les / Black Forest | single | — | 3 | 5600 | Hynek (jelen), Vladimír (rosomak), Oldřich (zubr) | Sekera Lesního ducha / Forest Spirit's Axe |
| s5 | Hradiště / Hill Fort | single | — | 4.1 | 7000 | Jaromír (orel), Miloslav (pes), Radomír (bazilisek) | Řemdih Hradišťáků / Hill Fort Flail |
| s6 | Žitné lány / Rye Fields | single | — | 3.6 | 6100 | Neklan (vrana), Mojmír (zajic), Svatopluk (strasak) | Bič Polednice / Noon Witch's Whip |
| s7 | Bouřná hora / Thunder Peak | single | — | 3.9 | 6800 | Ratibor (sokol), Zdeslav (kamzik), Perun (hromoptak) | Perunova bulava / Perun's Mace |
| s8 | Zapomenutý hřbitov / Forgotten Graveyard | single | — | 4.2 | 7400 | Dobroslav (lasice), Svatoboj (jezek), Přemysl (kuna) | Čekan Mrtvého krále / Dead King's Pick |
| s9 | Šumavské hřebeny / Šumava Peaks | single | — | 4.6 | 8000 | Větroslav (kamzicek), Mrazimír (rys2), Šumislav (orlice) | Glejt Větrníka / Windlord's Glaive |
| s10 | Rašeliniště / Rasel Peat Bog | single | peat | 4.8 | 8600 | Blažej (volavka), Ondřej (los), Matouš (bobr) | Gusle bludiček / Will-o'-the-Wisp Gusle |
| s11 | Kostnice Sedlec / Sedlec Ossuary | single | piles | 5 | 9200 | Lubomír (lebka), Vilém (kostrec), Mikuláš (kostnik) | Kostěná halapartna / Ossuary Halberd |
| s12 | Krakonošova vánice / Krakonoš's Blizzard | single | gust | 4.7 | 9800 | Dušan (sob), Rudolf (snehulak), Vilibald (mrazik) | Krakonošova zimní hůl / Krakonoš's Winter Staff |
| s13 | Houska / Houska Hell Gate | single | gates | 5.5 | 10500 | Ludvík (cerberus), Svatoslav (ropuha), Bohdan (certoun) | Šavle pekelné brány / Hellgate Sabre |
| m1 | Jeskyně / Cave | co-op | — | 1.25 | 3400 | Vojtěch (netopyr), Jaroslav (rys), Josef (medved) | Žihadlo Jeskynní matky / Cave Mother's Stinger |
| m2 | Bažina / Swamp | co-op | — | 1.6 | 4600 | František (zaba), Antonín (vydra), Karel (stika) | Hůlka Bahenního krále / Bog King's Wand |
| m3 | Ledovec / Glacier | co-op | — | 2.19 | 13500 | Emil (hranostaj), Jiří (vlk), Pavel (mamut) | Luk Zimní královny / Winter Queen's Bow |
| m4 | Důl / Mine | co-op | — | 3.35 | 30000 | Bohumil (jezevec), Ctirad (krysa), Dobromil (krtek) | Dýka Důlních hlubin / Mine Depths Dagger |
| m5 | Rusalčí jezero / Rusalka Lake | co-op | tide | 3.6 | 14000 | Radovan (lin), Ctislav (labut), Zbyněk (uhor) | Rusalčin trojzubec / Rusalka's Trident |
| r1 | Navia / Navia | raid | — | 3.31 | 32000 | Martin (kocour), Tomáš (sova), Jakub (drak) | Kosa Černoboha / Chernobog's Scythe |
| r2 | Divoký lov / Wild Hunt | raid | mark | 4.2 | 32000 | Hubert (hon), Eustach (kanec), Vlastimil (vlkodlak) | Oštěp Divokého lovce / Wild Hunter's Javelin |

Pozn.: m5 a r2 jsou laděné podle `docs/BALANCE-NEW.md` (boss hp 31000 → 14000, 36000 → 32000). Jiné hodnoty než v tabulce nejsou.

## 3. Společná postava (propojuje oba režimy)
- Jeden účet = až 8 postav, hraje se vždy za jednu aktivní (viz 3b). **Level a výbava jsou na postavě, platí pro Single i Multiplayer; mince jsou společné pro účet.**
- Grind v Singlu → silnější postava → pomůžeš kamarádovi v multiplayeru. A obráceně.
- Zkušenosti za run → level postavy (zvyšuje základní HP a poškození).
- Výbava: 4 sloty (zbraň, brnění, prsten, boty), každý level 1–20, upgrade za mince. Žádný gacha, žádné platby.
- Výchozí zbraň runu se dá vybrat z odemčených (nové zbraně odemykáš level-upem postavy).

## 3b. Postavy a třídy
**Více postav, hraje se jen za jednu**
- Účet má až **8 slotů na postavy** (číslo jde změnit). Každá postava má jméno, třídu, vlastní level, výbavu a talenty. Stejnou třídu lze mít vícekrát.
- Mince jsou společné pro celý účet; výbava a level jsou na postavě.
- V jednu chvíli je **aktivní jedna postava**. Vybíráš ji na obrazovce postav mezi runy, platí pro Single i Multiplayer. Během runu ani v místnosti se nepřepíná.
- Server drží jedno aktivní spojení na účet: druhé zařízení se stejným účtem starší spojení odpojí (nejde hrát za dvě postavy najednou).
- Smazání postavy je nevratné (potvrzení, výbava se nevrací, mince zůstávají).

**Třídy (12, všechny ze slovanských a českých pověstí, všechny odemčené od začátku; změna jde později)**

| Třída | Role | Start. zbraň | Bonus (typ) |
|---|---|---|---|
| Krakonoš | tank, pán hor | otáčivá hůl (čepele) | −15 % příchozího poškození, HP ↑↑, rychlost ↓ (**obrana**) |
| Zbojník | rychlý, na dálku | házené valašky (nože) | +20 % rychlost, šance na krit, HP ↓ (**mobilita**) |
| Perun | hromovládce, podpora | řetězový blesk | léčí spoluhráče v dosahu, +dosah sběru (**podpora**) |
| Čert | skleněné dělo | pekelná bomba | +25 % poškození, ohnivý DoT, ztrácí HP za sílu (**riziko**) |
| Bohatýr | univerzál | kyj s rázem | +20 % XP z krystalů, vyrovnané staty (**růst**) |
| Vědma | léčitelka, jed | jedový oblak | regenerace HP 1/s, bylinky padají častěji (**přežití**) |
| Hastrman | kontrola | vodní louže | louže zpomalují příšery o 40 %, +10 % rychlost ve vodě (**kontrola**) |
| Polednice | časem sílí | polední kruh (AoE) | poškození roste s časem runu až o +60 %, v prvních 2 min slabá (**škálování**) |
| Golem | tank | kamenná pěst (odražení) | HP ↑↑↑, odolnost vůči odhození, rychlost ↓↓ (**odolnost**) |
| Rarášek | šejdíř | kouzelná čepice (blink) | 15 % úhyb, +30 % mincí, blikne při zásahu (**ekonomika**) |
| Morana | zima | ledová tříšť | zmrazí nepřátele (2 s každých 10 s), slabší poškození (**omráčení**) |
| Bába Jaga | přivolávání | chaloupka na kuřích nožkách (věž) | 1 pomocník navíc, vlastní útok jen slabý (**spojenci**) |

- Každá třída má 4 talenty (odemykají se levelem postavy 5/10/15/20).
- Různorodá skupina je silnější (tank + léčitel + kontrola), takže multiplayer se hraje jinak než single.
- Třídy jsou data (`shared/classes.js`); nová třída = záznam + sprite, bez zásahu do enginu.
- Další nápady na později: Divoženka, Svatovít, Veles, Libuše (věštkyně), Dalibor (houslista, bard); sever (Berserkr, Skald, Völva, Valkýra) a Egypt (Medjay, Thothův písař, Sachmetina kněžka) z dřívějška.

## 4. Multiplayer
- Každý hráč má **vlastní místnost** (kód 5 znaků + odkaz `#/room/KOD`). Kamarádi se připojí, hrají tvůj dungeon (ten, který máš ty odemčený). Host si vybere dungeon a spustí run. Kdokoli může odejít kdykoli.
- Real-time, server je autorita, WebSocket: klient posílá směr pohybu (20 Hz), server simuluje a posílá snapshoty (10 Hz) jen z okolí hráče; klient predikuje svého hráče a ostatní interpoluje.
- Události ve snapshotu (pole `v`, kompaktní pole; starší klienti neznámé typy a pole ignorují):
  - `["f", x, y, wix, dir?]` — výstřel zbraně (typy proj, boomerang, homing, turret, sweep; oběžná hůl jednou za otáčku). Nejvýš jedna na zbraň za 150 ms (~6,7/s). `wix` je index zbraně v katalogu, `dir` (radiány, 2 desetinná místa) jen u zbraní se směrem. Pulzní a řetězové zbraně mají vlastní události (`r`, `c`), zóny a bomby `f` nedostanou.
  - `["C", id, 1?]` — sběr truhly vlastníkem; `1` = truhla obsahuje vývoj zbraně (nejvzácnější truhla). Bez pole = obyčejná truhla.
  - Obě události jsou čistý výstup: nemění stav simulace, pořadí ostatních událostí ani spotřebu RNG a nejsou v kontrolním součtu snapshotu.
- **Škálování obtížnosti** — „level 1 s level 100 je těžší než level 1 s level 20“:
  `threat = nejvyšší power ve skupině × (1 + 0,25 × (počet hráčů − 1))`
  `power = f(level postavy, úroveň výbavy)`. HP a poškození příšer i jejich počet rostou s `threat`, ne s power jednotlivce. Slabý hráč ve skupině se silným tedy dostane těžší hru.
- Vyrovnání: odměna (XP + mince) roste se `threat` → „nosený“ slabý hráč dostane násobek odměny, takže mu to za to stojí.
- Hráči nemají friendly fire; mince jsou každému vlastní, XP krystaly sdílené v dosahu.

## 4a. Boss arena (každý dungeon)
- Při spawnu stage bosse (`BOSS_STAGES` / `TEAM_STAGES`, ne pomocníci ani elity) vznikne uzavřený kruh (`bossArena` v `shared/sim.js`, `bossArena` ve `sim.rs`): střed = těžiště živých hráčů v tu chvíli, poloměr `R` = `dun.arena.r` (výchozí `ARENA.r` = 180 ≈ jedna telefonní obrazovka 180×400 + rezerva). Boss začíná na své obvyklé spawnovací vzdálenosti od středu, nejvýš 0,8 R, ve směru svého spawnu.
- Kruh zanikne, když stage boss, který ho vytvořil, zemře. Žije vždy nejvýš jeden stage boss, takže existuje nejvýš jeden kruh: stage boss, který je na řadě (`T >= at`), počká, dokud žijící boss nezemře, a spawne se v tiku po jeho smrti se svým vlastním kruhem (`director`, JS i Rust; žádné losování navíc). Dva kruhy naráz by vyžadovaly pravidlo, komu patří příšera v průniku, proto byla zvolena varianta „nelze“.
- Boss, jeho pomocníci i všechny ostatní příšery jsou drženi uvnitř (`inArena`, poloměr − poloměr příšery). Spawny mimo kruh se přitáhnou ke stěně. Přistání pohybových schopností (`leap`, `blink`, `vortex`) se ořezává na kruh (`bound`).
- Vynucený posun hráče v kruhu: vítr (`gust`, s12) hráče posune a `inArena` ho vrátí na stěnu s okrajem `WALL_HOLD` = 0,5 (vítr tedy hráče posouvá po stěně, nikdy přes ni, a nezpůsobí ramp). Výstup z brány (s13) v kruhu je držen stejně. Bez kruhu se vítr i brány chovají beze změny. Vlastní blink hráče se neořezává (je to jeho volba).
- Hráč mimo kruh (až poté, co kruh plně vznikne za `grow` = 1,5 s): `grace` 1,5 s bez zranění, pak `min(cap, base + slope × (s nad grace))` % maximálního HP za sekundu, `base` 2 %, `slope` 3 %/s, `cap` 12 %/s. Vrácení dovnitř ramp resetuje. Zranění je přímé (bez RNG, bez úhybu, bez nesmrtelnosti).
- Snapshot pole `ar` = `[x, y, r, ramp]` jen po dobu existence kruhu: `r` je poloměr právě vytvořený (roste z 0 na R za `grow` s), `ramp` je moje aktuální procentní ztráta HP za sekundu (0 uvnitř nebo v grace). Ve kontrolním součtu `fp_snapshot` je volitelné pole jako `wd`, `gt`, `mk`, `tr`.
- Hodnoty jsou v `shared/data.js` (`ARENA`, přepisuje se po dungeonu v klíči `arena`), export přes `tools/gen-data.mjs` do `server-rs/data.json`.
- Události se neposílají: vznik a zánik kruhu se pozná z pole `ar` (klient si zbytek dopočítá). Protokol se od varianty „dva kruhy“ nezměnil: `ar` je vždy jedno pole `[x, y, r, ramp]`, nikdy seznam.
- Klient (jen zobrazení, bez změny protokolu, `public/js/arena.js`): šipka na okraji obrazovky k středu kruhu, když je střed mimo obraz nebo je hráč u stěny (do 40 px) nebo za ní; kruh bliká, když je stage boss pod 10 % hp (`me.boss` ≤ 10); při zániku kruhu krátký bílý záblesk (0,4 s). Při redukovaném pohybu je kruh bez blikání a bez záblesku.

## 4b. Účty a ukládání
- Přezdívka + heslo (bez e-mailu). Postup (postava, výbava, mince, postup po dungeonech) je na serveru.
- Host (bez účtu): Single hratelný hned, postup se ukládá jen do prohlížeče. Po registraci se nahraje. Multiplayer jen s účtem nebo s hostovskou přezdívkou bez uložení.
- Single: výsledek runu posílá klient, server ho jen sanity-checkuje (limity mincí/XP za minutu). Plná replay-verifikace není v MVP (hra je soukromá pro přátele).

## 5. Technika
- Klient: vanilla ES moduly + `<canvas>`, bez build stepu, bez npm závislostí. Sprity jako pixel mapy v kódu (žádné stažené assety), generované atlasy. Zvuk Web Audio syntezátor. CZ/EN UI.
- `shared/sim.js`: deterministická simulace (pevný krok 20 Hz) — stejný kód v prohlížeči (Single) i na serveru (Multiplayer).
- Server: Node `node:http` + `node:sqlite` + vlastní WebSocket (RFC 6455).
- Hosting: statický klient na **GitHub Pages** (`jmoravec01.github.io/<repo>`), server přes reverzní proxy s HTTPS (WebSocket `wss://…/ws`). CORS jen pro github.io.
- Chyby na mobilu: dpr cap, adaptivní kvalita, ≤150 příšer na hráče, pooling entit, žádné alokace v herní smyčce.
- Testy (`node --test`): sim determinismus, škálování obtížnosti, API (registrace/přihlášení/run), WS protokol, flood/malformed zprávy. Smoke test v Playwright WebKit + Chromium (mobilní emulace).

## 6. Milníky
1. **M1 — Single jádro:** sim, 1 dungeon, 3 zbraně, joystick, pixel art, level-up výběr. Hratelné lokálně.
2. **M2 — Obsah + meta:** 6 zbraní/6 pasivek, 3 single dungeony, boss, účet, postava, výbava, mince.
3. **M3 — Multiplayer:** místnosti, WS, server sim, škálování `threat`, 3 co-op dungeony, oživení.
4. **M4 — Nasazení:** Docker + GitHub Pages + CI.
5. **M5 — Leštění:** zvuk, balanc, QA na mobilním emulátoru + nezávislé review.

## 7. Předpoklady, které jsem udělal (řekni, když chceš jinak)
- Název „Survivor.io“ v názvu ani textech nebude (ochranná známka).
- Max 6 hráčů v místnosti.
- Žádné platby/reklamy/gacha.
