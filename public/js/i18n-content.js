// sk, de, pl and ru texts of the data entries (cs and en live in shared/data.js). Client only: localize() hangs
// them on the objects of data.js, where nm(), ds() and dd() of i18n.js read them. No ids or numbers change.
// Line: <kind>.<id>|sk|de|pl|ru
const LANGS = ['sk', 'de', 'pl', 'ru'];
export const CONTENT = `
ach.first_kill|Prvá krv|Erstes Blut|Pierwsza krew|Первая кровь
achd.first_kill|Zabi prvú príšeru.|Besiege dein erstes Monster.|Zabij pierwszego potwora.|Убей первое чудище.
ach.kills_100|Stovka|Hundert|Setka|Сотня
achd.kills_100|Zabi 100 príšer.|Besiege 100 Monster.|Zabij 100 potworów.|Убей 100 чудищ.
ach.kills_1000|Tisícka|Tausend|Tysiąc|Тысяча
achd.kills_1000|Zabi 1 000 príšer.|Besiege 1 000 Monster.|Zabij 1 000 potworów.|Убей 1 000 чудищ.
ach.kills_10000|Skaza|Verderben|Zagłada|Погибель
achd.kills_10000|Zabi 10 000 príšer.|Besiege 10 000 Monster.|Zabij 10 000 potworów.|Убей 10 000 чудищ.
ach.boss_first|Prvý boss|Erster Boss|Pierwszy boss|Первый босс
achd.boss_first|Poraz prvého bossa.|Besiege deinen ersten Boss.|Pokonaj pierwszego bossa.|Победи первого босса.
ach.boss_all|Lovec bossov|Bossjäger|Łowca bossów|Охотник на боссов
achd.boss_all|Poraz každého bossa v hre.|Besiege jeden Boss im Spiel.|Pokonaj wszystkich bossów w grze.|Победи всех боссов в игре.
ach.clear|Vyčistené|Geräumt|Oczyszczone|Зачищено
achd.clear|Vyčisti jeden dungeon.|Räume einen Dungeon.|Przejdź jeden loch.|Пройди подземелье.
ach.level_10|Skúsený|Erfahren|Doświadczony|Бывалый
achd.level_10|Dosiahni s niektorou postavou level 10.|Erreiche Level 10 mit einem Helden.|Osiągnij 10. poziom dowolną postacią.|Достигни 10 уровня любым героем.
ach.level_30|Veterán|Veteran|Weteran|Ветеран
achd.level_30|Dosiahni s niektorou postavou level 30.|Erreiche Level 30 mit einem Helden.|Osiągnij 30. poziom dowolną postacią.|Достигни 30 уровня любым героем.
ach.evolve|Vývoj|Evolution|Ewolucja|Эволюция
achd.evolve|Vyviň zbraň do druhej formy.|Entwickle eine Waffe zur zweiten Form.|Rozwiń broń do drugiej formy.|Развей оружие во вторую форму.
ach.talent|Vyvolený|Auserwählt|Wybraniec|Избранный
achd.talent|Kúp si prvé trvalé vylepšenie vo svätyni.|Kaufe deine erste dauerhafte Verbesserung im Schrein.|Kup pierwsze trwałe ulepszenie w kapliczce.|Купи первое постоянное улучшение в святилище.
ach.companion|Priateľ|Gefährte|Towarzysz|Друг
achd.companion|Vyber si spoločníka.|Wähle einen Gefährten.|Wybierz towarzysza.|Выбери спутника.
ach.mon_first|Prvá stovka|Erste Hundertschaft|Pierwsza setka|Первая сотня
achd.mon_first|Zabi 100-krát jeden typ príšery.|Besiege eine Monsterart 100-mal.|Zabij 100 razy jeden rodzaj potwora.|Убей 100 чудищ одного вида.
ach.mon_10|Desať typov|Zehn Arten|Dziesięć rodzajów|Десять видов
achd.mon_10|Zabi 100-krát desať rôznych typov príšer.|Besiege 10 Monsterarten je 100-mal.|Zabij po 100 razy 10 rodzajów potworów.|Убей по 100 чудищ 10 разных видов.
ach.biome_all|Pán kraja|Herr des Landes|Pan krainy|Хозяин края
achd.biome_all|Zabi 100-krát každú príšeru jedného dungeonu.|Besiege jedes Monster eines Dungeons je 100-mal.|Zabij po 100 razy każdego potwora jednego lochu.|Убей по 100 каждого чудища одного подземелья.
ach.runs_50|Pútnik|Pilger|Pielgrzym|Странник
achd.runs_50|Dokonči 50 výprav.|Beende 50 Läufe.|Ukończ 50 wypraw.|Заверши 50 походов.
ach.coop_1|Družina|Gefolgschaft|Drużyna|Дружина
achd.coop_1|Dokonči jednu výpravu v spoločnej hre.|Beende einen Koop-Lauf.|Ukończ jedną wyprawę w kooperacji.|Заверши один поход в коопе.
ach.coop_10|Pobratimovia|Schwurbrüder|Pobratymcy|Побратимы
achd.coop_10|Dokonči 10 výprav v spoločnej hre.|Beende 10 Koop-Läufe.|Ukończ 10 wypraw w kooperacji.|Заверши 10 походов в коопе.
ach.evo_5|Kováčova ruka|Schmiedehand|Ręka kowala|Рука кузнеца
achd.evo_5|Päťkrát vyviň zbraň do druhej formy.|Entwickle Waffen 5-mal zur zweiten Form.|Rozwiń broń do drugiej formy 5 razy.|Развей оружие во вторую форму 5 раз.
ach.classes_17|Sedemnásť tvárí|Siebzehn Gesichter|Siedemnaście twarzy|Семнад­цать лиц
achd.classes_17|Odomkni sedemnásť tried (šesť sa odomyká hrou alebo mincami).|Schalte 17 Klassen frei (sechs durch Spielen oder Münzen).|Odblokuj 17 klas (sześć za grę lub monety).|Открой 17 классов (шесть — игрой или монетами).
ach.classes_all|Všetky rody|Alle Sippen|Wszystkie rody|Все роды
achd.classes_all|Odomkni všetky triedy.|Schalte alle Klassen frei.|Odblokuj wszystkie klasy.|Открой все классы.
ach.boss_5|Lovec piatich beštií|Fünf Bestien|Łowca pięciu bestii|Пять зверей
achd.boss_5|Poraz päť bossov.|Besiege fünf Bosse.|Pokonaj pięciu bossów.|Победи пять боссов.
ach.boss_15|Krotiteľ beštií|Bestien­zähmer|Pogromca bestii|Укроти­тель зверей
achd.boss_15|Poraz pätnásť bossov.|Besiege fünfzehn Bosse.|Pokonaj piętnastu bossów.|Победи пятнадцать боссов.
ach.relic_1|Prvá relikvia|Erste Reliquie|Pierwsza relikwia|Первая реликвия
achd.relic_1|Nájdi prvú relikviu.|Finde deine erste Reliquie.|Znajdź pierwszą relikwię.|Найди первую реликвию.
ach.relic_5|Zberateľ relikvií|Reliquien­sammler|Kolekcjoner relikwii|Собира­тель реликвий
achd.relic_5|Nájdi päť rôznych relikvií.|Finde fünf verschiedene Reliquien.|Znajdź pięć różnych relikwii.|Найди пять разных реликвий.
ach.relic_all|Múzeum povier|Museum der Sagen|Muzeum wierzeń|Музей поверий
achd.relic_all|Nájdi všetkých 33 relikvií.|Finde alle 33 Reliquien.|Znajdź wszystkie 33 relikwii.|Найди все 33 реликвий.
ach.relic_wear3|Plná výbava|Volle Ausrüstung|Pełny ekwipunek|Полный набор
achd.relic_wear3|Dokonči beh s tromi relikviami nasadenými naraz.|Beende einen Lauf mit drei Reliquien zugleich.|Ukończ bieg z trzema relikwiami naraz.|Заверши забег с тремя реликвиями сразу.
ach.relic_clear3|Tri amulety|Drei Amulette|Trzy amulety|Три амулета
achd.relic_clear3|Vyčisti dungeon s tromi relikviami.|Räume einen Dungeon mit drei Reliquien.|Przejdź loch z trzema relikwiami.|Пройди подземелье с тремя реликвиями.
ach.ter_hill|Na temeni|Auf dem Gipfel|Na szczycie|На макушке
achd.ter_hill|Vystúp na kopec.|Besteige einen Hügel.|Wejdź na wzgórze.|Взойди на холм.
ach.ter_hollow|Na dne|Ganz unten|Na dnie|На дне
achd.ter_hollow|Zíď do úvozu.|Steige in einen Hohlweg hinab.|Zejdź do wąwozu.|Спустись в лощину.
ach.ter_water|Mokré nohy|Nasse Füße|Mokre nogi|Мокрые ноги
achd.ter_water|Vstúp do vody.|Geh ins Wasser.|Wejdź do wody.|Ступи в воду.
ach.ter_lava|Horúca pôda|Heißer Boden|Gorący grunt|Горячая земля
achd.ter_lava|Vstúp do lávy.|Tritt in Lava.|Wejdź w lawę.|Ступи в лаву.
ach.ter_ice|Tenký ľad|Dünnes Eis|Cienki lód|Тонкий лёд
achd.ter_ice|Vstúp na ľad.|Betritt das Eis.|Wejdź na lód.|Ступи на лёд.
ach.ter_bog|V bahne|Im Morast|W bagnie|В трясине
achd.ter_bog|Vstúp do močiara.|Geh in den Sumpf.|Wejdź w bagno.|Ступи в болото.
ach.ter_tar|Smoliar|Geteert|Smoluch|В смоле
achd.ter_tar|Vstúp do dechtu.|Tritt in Teer.|Wejdź w smołę.|Ступи в дёготь.
ach.ter_bones|Po kostiach|Über Knochen|Po kościach|По костям
achd.ter_bones|Vstúp na kostihrad.|Betritt ein Knochenfeld.|Wejdź na pole kości.|Ступи на костяное поле.
ach.ter_bridge|Suchou nohou|Trockenen Fußes|Suchą stopą|Посуху
achd.ter_bridge|Prejdi po lávke cez vodu.|Überquere einen Steg übers Wasser.|Przejdź po kładce nad wodą.|Перейди воду по мосткам.
ach.ter_wood|Drevorubač|Holzfäller|Drwal|Дровосек
achd.ter_wood|Zotni strom.|Fälle einen Baum.|Powal drzewo.|Свали дерево.
ach.ter_skulls|Lámač lebiek|Schädel­brecher|Łamacz czaszek|Крушитель черепов
achd.ter_skulls|Rozbi hromadu lebiek.|Zerschlage einen Schädelhaufen.|Rozbij stos czaszek.|Разбей груду черепов.
ach.ter_spring|Živá voda|Lebenswasser|Żywa woda|Живая вода
achd.ter_spring|Postav sa do prameňa.|Stell dich in eine Quelle.|Stań w źródle.|Встань в родник.
ach.ter_circle|Medzi kameňmi|Zwischen den Steinen|Wśród kamieni|Среди камней
achd.ter_circle|Vstúp do kamenného kruhu.|Betritt einen Steinkreis.|Wejdź do kamiennego kręgu.|Войди в круг камней.
ach.ter_ring|Vílí tanec|Feentanz|Taniec wił|Танец фей
achd.ter_ring|Vstúp do hubového kruhu.|Betritt einen Hexenring.|Wejdź w czarci krąg.|Войди в ведьмин круг.
ach.ter_holy|Pod ochranou|Unter Schutz|Pod ochroną|Под защитой
achd.ter_holy|Vstúp na svätú pôdu.|Betritt geweihten Boden.|Wejdź na świętą ziemię.|Ступи на святую землю.
ach.ter_road|Pocestný|Wanderer|Wędrowiec|Путник
achd.ter_road|Vydaj sa po ceste.|Folge einem Weg.|Rusz drogą.|Пройди по дороге.
ach.ev_storm|Perúnov hnev prečkaný|Peruns Zorn überstanden|Gniew Peruna przetrwany|Гнев Перуна позади
achd.ev_storm|Prečkaj Perúnovu búrku.|Überstehe Peruns Sturm.|Przetrwaj burzę Peruna.|Переживи бурю Перуна.
ach.ev_rocks|Tvrdá hlava|Harter Schädel|Twarda głowa|Крепкий лоб
achd.ev_rocks|Prečkaj padajúce kamene.|Überstehe den Steinschlag.|Przetrwaj spadające głazy.|Переживи камнепад.
ach.ev_hunt|Hon minul|Die Jagd zog vorbei|Gon przeszedł|Охота прошла
achd.ev_hunt|Prečkaj Divoký hon.|Überstehe die Wilde Jagd.|Przetrwaj Dziki Gon.|Переживи Дикую охоту.
ach.ev_moon|Krvavá noc|Blutige Nacht|Krwawa noc|Кровавая ночь
achd.ev_moon|Prečkaj krvavý mesiac.|Überstehe einen Blutmond.|Przetrwaj krwawy księżyc.|Переживи кровавую луну.
ach.ev_fog|Z hmly von|Raus aus dem Nebel|Z mgły|Из тумана
achd.ev_fog|Prečkaj hmlu.|Überstehe den Nebel.|Przetrwaj mgłę.|Переживи туман.
ach.ev_star|Želanie|Ein Wunsch|Życzenie|Желание
achd.ev_star|Prečkaj noc padajúcich hviezd.|Überstehe eine Stern­schnuppennacht.|Przetrwaj noc spadających gwiazd.|Переживи ночь падающих звёзд.
ach.boss_vodnik|Vodník na suchu|Wassermann auf dem Trockenen|Wodnik na sucho|Водяной на мели
achd.boss_vodnik|Poraz Vodníka, pána povodne v Lysej bažine.|Besiege den Wassermann, Herrn der Flut im Moor.|Pokonaj Wodnika, pana powodzi na bagnach.|Победи Водяного, хозяина потопа в топи.
ach.boss_cert|Ošialil Čerta|Teufel überlistet|Czart wykiwany|Обманул Чёрта
achd.boss_cert|Doveď do konca boj s Čertom na Houske.|Beende den Kampf mit dem Teufel auf Houska.|Dokończ walkę z Czartem na Houskiej.|Доведи до конца бой с Чёртом в Гоуске.
ach.terra_8|Zved|Kundschafter|Zwiadowca|Разведчик
achd.terra_8|Splň osem rôznych terénnych úspechov.|Erreiche acht verschiedene Gelände-Erfolge.|Zdobądź osiem różnych osiągnięć terenowych.|Получи восемь разных достижений местности.
ach.terra_all|Znalec krajiny|Landeskenner|Znawca krainy|Знаток местности
achd.terra_all|Splň všetky terénne úspechy.|Erreiche alle Gelände-Erfolge.|Zdobądź wszystkie osiągnięcia terenowe.|Получи все достижения местности.
ach.events_all|Nič ma nezmetie|Nichts fegt mich weg|Nic mnie nie zmiecie|Меня не смести
achd.events_all|Prečkaj každú udalosť.|Überstehe jedes Ereignis.|Przetrwaj każde wydarzenie.|Переживи все события.
arm.sword1|Hrdzavý meč|Rostiges Schwert|Zardzewiały miecz|Ржавый меч
arm.sword2|Oceľový meč|Stahlschwert|Stalowy miecz|Стальной меч
arm.sword3|Meč bohatiera|Recken-Klinge|Miecz bohatera|Меч богатыря
arm.sword4|Svantovítov meč|Svantovits Klinge|Miecz Świętowita|Меч Святовита
arm.dagger1|Kuchynský nôž|Küchenmesser|Nóż kuchenny|Кухонный нож
arm.dagger2|Zbojnícka dýka|Räuberdolch|Zbójnicki sztylet|Разбойничий кинжал
arm.dagger3|Strieborný stilet|Silberstilett|Srebrny sztylet|Серебряный стилет
arm.dagger4|Dýka Černoboha|Tschernobogs Dolch|Sztylet Czarnoboga|Кинжал Чернобога
arm.axe1|Sekerka|Handbeil|Siekierka|Топорик
arm.axe2|Valaška|Valaschka|Ciupaga|Валашка
arm.axe3|Bradatica|Bartaxt|Berdysz|Бородовидный топор
arm.axe4|Perúnova sekera|Peruns Axt|Topór Peruna|Секира Перуна
arm.hammer1|Kováčske kladivo|Schmiedehammer|Młot kowalski|Кузнечный молот
arm.hammer2|Perlík|Streithacke|Perlik|Кувалда
arm.hammer3|Bojové kladivo|Kriegshammer|Młot bojowy|Боевой молот
arm.hammer4|Svarogovo kladivo|Svarogs Hammer|Młot Swaroga|Молот Сварога
arm.mace1|Drevený buzogáň|Holzkolben|Drewniana buława|Деревянная булава
arm.mace2|Železný buzogáň|Eisenkolben|Żelazna buława|Железная булава
arm.mace3|Ostnatý buzogáň|Stachelkolben|Kolczasta buława|Шипастая булава
arm.mace4|Hajtmanský buzogáň|Hetmansstab|Buława hetmańska|Гетманская булава
arm.spear1|Vidly|Mistgabel|Widły|Вилы
arm.spear2|Kopija|Speer|Włócznia|Копьё
arm.spear3|Partizána|Partisane|Partyzana|Протазан
arm.spear4|Čertov trojzubec|Teufelsdreizack|Czarci trójząb|Чёртов трезубец
arm.staff1|Drevená palica|Holzstab|Drewniany kostur|Деревянный посох
arm.staff2|Pútnická palica|Pilgerstab|Kostur pielgrzyma|Посох странника
arm.staff3|Krakonošova palica|Krakonoš' Stab|Kostur Karkonosza|Посох Краконоша
arm.staff4|Moranina palica|Moranas Stab|Kostur Marzanny|Посох Мораны
arm.wand1|Lieskový prútik|Haselrute|Leszczynowa witka|Ореховый прутик
arm.wand2|Čarovný prútik|Zauberstab|Czarodziejska różdżka|Волшебная палочка
arm.wand3|Bosorácky prútik|Hexenrute|Różdżka wiedźmy|Ведьмин жезл
arm.wand4|Prútik Živy|Živas Zauberstab|Różdżka Żywii|Жезл Живы
arm.scythe1|Kosák|Sichel|Sierp|Серп
arm.scythe2|Kosa|Sense|Kosa|Коса
arm.scythe3|Kosa polednice|Sense der Mittagsfrau|Kosa południcy|Коса полудницы
arm.scythe4|Kosa Smrtky|Sense des Todes|Kosa Śmierci|Коса Смерти
arm.club1|Drevený kyjak|Holzknüppel|Drewniana pałka|Деревянная дубинка
arm.club2|Okovaný kyjak|Beschlagener Knüppel|Okuta pałka|Окованная дубина
arm.club3|Dubový kyjak|Eichenknüppel|Dębowa pałka|Дубовая дубина
arm.club4|Obrov kyjak|Riesenkeule|Maczuga olbrzyma|Дубина великана
arm.bow1|Jednoduchý luk|Einfacher Bogen|Prosty łuk|Простой лук
arm.bow2|Lovecký luk|Jagdbogen|Łuk myśliwski|Охотничий лук
arm.bow3|Tisový luk|Eibenbogen|Cisowy łuk|Тисовый лук
arm.bow4|Zlatý luk|Goldener Bogen|Złoty łuk|Золотой лук
arm.flail1|Hrubý cep|Dreschflegel|Prosty cep|Грубый цеп
arm.flail2|Bojový cep|Kriegsflegel|Cep bojowy|Боевой цеп
arm.flail3|Husitský cep|Hussitenflegel|Husycki kiścień|Гуситский кистень
arm.flail4|Hromový cep|Donnerflegel|Gromowy cep|Громовой цеп
arm.sabre1|Sedliacka šabľa|Bauernsäbel|Chłopska szabla|Крестьянская сабля
arm.sabre2|Husitská šabľa|Hussitensäbel|Husycka szabla|Гуситская сабля
arm.sabre3|Kniežacia šabľa|Fürstensäbel|Książęca szabla|Княжеская сабля
arm.sabre4|Perúnova šabľa|Peruns Säbel|Szabla Peruna|Сабля Перуна
arm.halberd1|Sedliacka halapartňa|Dorfhellebarde|Chłopska halabarda|Крестьянская алебарда
arm.halberd2|Bojovnícka halapartňa|Kriegerhellebarde|Halabarda wojownika|Алебарда воина
arm.halberd3|Družinná halapartňa|Gefolgschaftshellebarde|Halabarda drużynników|Дружинная алебарда
arm.halberd4|Svarožičova halapartňa|Svarozhichs Hellebarde|Halabarda Swarożyca|Алебарда Сварожича
arm.gusle1|Jednostrunové gusle|Einsaitige Gusle|Jednostrunne gęśle|Однострунные гусли
arm.gusle2|Pútnikove gusle|Pilger-Gusle|Gęśle pielgrzyma|Гусли странника
arm.gusle3|Rapsódove gusle|Gusle des Sängers|Gęśle rapsoda|Гусли сказителя
arm.gusle4|Velesove gusle|Veles’ Gusle|Gęśle Welesa|Гусли Велеса
arm.whip1|Kožený bič|Lederpeitsche|Skórzany bicz|Кожаный кнут
arm.whip2|Pastiersky bič|Hirtenpeitsche|Bicz pasterski|Пастуший кнут
arm.whip3|Bohatiersky bič|Reckenpeitsche|Bicz bohatera|Богатырский кнут
arm.whip4|Moranin bič|Moranas Peitsche|Bicz Marzanny|Кнут Мораны
arm.trident1|Rybársky trojzubec|Fischerdreizack|Trójząb rybaka|Рыбацкий трезубец
arm.trident2|Vodnícky trojzubec|Wassermann-Dreizack|Trójząb wodnika|Трезубец водяного
arm.trident3|Vodyanoyov trojzubec|Vodyanoys Dreizack|Trójząb Wodianoja|Трезубец Водяного царя
arm.trident4|Trojzubec vládcu mora|Dreizack des Meeresherrn|Trójząb władcy mórz|Трезубец морского царя
arm.pick1|Roľnícky čakan|Bauernpicke|Chłopski czekan|Крестьянский чекан
arm.pick2|Valašský čakan|Bergpicke|Góralski czekan|Горский чекан
arm.pick3|Bojový čakan|Kriegspicke|Czekan bojowy|Боевой чекан
arm.pick4|Čakan Svantovíta|Svantovits Picke|Czekan Świętowita|Чекан Святовита
arm.glaive1|Kosa na tyči|Stangensense|Kosa na drzewcu|Коса на древке
arm.glaive2|Horalský glejt|Bergler-Glefe|Góralska glewia|Горская глефа
arm.glaive3|Rytiersky glejt|Ritterglefe|Rycerska glewia|Рыцарская глефа
arm.glaive4|Glejt Svarožiča|Svarozhichs Glefe|Glewia Swarożyca|Глефа Сварожича
arm.javelin1|Pastiersky oštep|Hirtenspieß|Oszczep pasterza|Дротик пастуха
arm.javelin2|Lovecký oštep|Jagdspieß|Oszczep myśliwski|Охотничий дротик
arm.javelin3|Hájnikov oštep|Försterspieß|Oszczep gajowego|Дротик лесника
arm.javelin4|Hromový oštep|Donnerspieß|Gromowy oszczep|Громовой дротик
arm.club5|Palica Lesného obra|Keule des Waldriesen|Maczuga leśnego olbrzyma|Дубина лесного великана
arm.sword5|Meč Kostného kniežaťa|Schwert des Knochenfürsten|Miecz Kościanego Księcia|Меч Костяного князя
arm.hammer5|Kladivo Ohnivého golema|Hammer des Feuergolems|Młot Ognistego Golema|Молот Огненного голема
arm.spear5|Žihadlo Jaskynnej matky|Stachel der Höhlenmutter|Żądło Jaskiniowej Matki|Жало Пещерной матери
arm.wand5|Prútik Bahenného kráľa|Stab des Sumpfkönigs|Różdżka Króla Bagien|Жезл Болотного царя
arm.bow5|Luk Zimnej kráľovnej|Bogen der Winterkönigin|Łuk Królowej Zimy|Лук Зимней царицы
arm.axe5|Sekera Lesného ducha|Axt des Waldgeists|Topór Leśnego Ducha|Секира Лесного духа
arm.flail5|Cep Hradišťanov|Flegel der Wallburg|Kiścień z Grodziska|Кистень Городища
arm.dagger5|Dýka Banských hlbín|Dolch der Minentiefen|Sztylet z głębin kopalni|Кинжал рудных глубин
arm.scythe5|Kosa Černoboha|Tschernobogs Sense|Kosa Czarnoboga|Коса Чернобога
arm.whip5|Bič Polednice|Peitsche der Mittagsfrau|Bicz Południcy|Кнут Полудницы
arm.mace5|Perúnov buzogáň|Peruns Kolben|Buława Peruna|Булава Перуна
arm.pick5|Čakan Mŕtveho kráľa|Picke des Totenkönigs|Czekan Martwego Króla|Чекан Мёртвого короля
arm.glaive5|Glejt Vetroša|Glefe des Windherrn|Glewia Wiatrowładcy|Глефа повелителя ветров
arm.gusle5|Gusle bludičiek|Irrlicht-Gusle|Gęśle błędnych ogników|Гусли болотных огней
arm.halberd5|Kostená halapartňa|Beinhaus-Hellebarde|Halabarda z ossuarium|Костяная алебарда
arm.staff5|Krakonošova zimná palica|Krakonoš' Winterstab|Zimowy kostur Karkonosza|Зимний посох Краконоша
arm.sabre5|Šabľa pekelnej brány|Höllentorsäbel|Szabla bramy piekieł|Сабля адских врат
arm.trident5|Rusalkin trojzubec|Rusalkas Dreizack|Trójząb Rusałki|Трезубец русалки
arm.javelin5|Oštep Divokého lovca|Spieß des Wilden Jägers|Oszczep Dzikiego Łowcy|Дротик Дикого охотника
arm.spear6|Kopija Štyroch krížov|Speer der Vier Kreuze|Włócznia Czterech Krzyży|Копьё четырёх крестов
arm.club6|Kyjak strážcu močiara|Keule des Moorwächters|Maczuga strażnika bagien|Дубина стража топи
arm.hammer6|Kladivo zvonára|Hammer des Glöckners|Młot dzwonnika|Молот звонаря
arm.sword6|Črep sklenej hory|Splitter vom Glasberg|Odłamek Szklanej Góry|Осколок Стеклянной горы
arm.bow6|Luk Hmlistého údolia|Bogen des Nebeltals|Łuk Mglistej Doliny|Лук Туманной долины
arm.axe6|Sekera z lávových trhlín|Lavaspalten-Axt|Topór z lawowych pęknięć|Топор лавовых трещин
arm.whip6|Tŕňový bič|Dornenpeitsche|Cierniowy bicz|Терновый кнут
arm.dagger6|Dýka z Blaníka|Blaník-Dolch|Sztylet z Blanika|Кинжал из Бланика
arm.gusle6|Gusle ozveny|Echo-Gusle|Gęśle echa|Гусли эха
arm.trident6|Trojzubec záplavy|Flutdreizack|Trójząb powodzi|Трезубец потопа
arm.hammer7|Kladivo búrkového mraku|Gewitterwolkenhammer|Młot burzowej chmury|Молот грозовой тучи
arm.sword7|Čepeľ závratnej priepasti|Klinge des Schwindelabgrunds|Ostrze zawrotnej otchłani|Клинок головокружной бездны
arm.glaive7|Glejt gejzírov|Geysir-Glefe|Glewia gejzerów|Глефа гейзеров
arm.bow7|Luk hustého hája|Dickicht-Bogen|Łuk gęstego gaju|Лук густой рощи
arm.spear7|Svantovítova kopija|Svantovits Speer|Włócznia Świętowita|Копьё Святовита
arm.scythe7|Kosa štrbín|Spaltensense|Kosa szczelin|Коса расселин
arm.whip7|Bič Moraniných okov|Peitsche aus Moranas Fesseln|Bicz z okowów Marzanny|Кнут из оков Мораны
arm.pick7|Slnečný krompáč Dažboga|Daschbogs Sonnenpicke|Słoneczny kilof Dadźboga|Солнечная кирка Даждьбога
arm.staff6|Palica praotca Čecha|Stab des Urvaters Čech|Kostur praojca Czecha|Посох праотца Чеха
bes.slime|Sliz|Schleim|Szlam|Слизень
besl.slime|Hlúpy zelený žrút, ktorý sa plazí za každým, kto mu príde do cesty.|Ein dummer grüner Klumpen, der jedem hinterherkriecht, der ihm zu nahe kommt.|Tępa zielona maź, która pełznie za każdym, kto się napatoczy.|Тупой зелёный комок, ползущий за всяким, кто подойдёт близко.
bes.bat|Netopier upír|Vampirfledermaus|Nietoperz wampir|Летучая мышь-вампир
besl.bat|Vrhne sa z tmy a krúži okolo teba, kým ho nezrazíš.|Stürzt aus dem Dunkel und umkreist dich, bis du zuschlägst.|Spada z mroku i krąży wokół ciebie, aż go strącisz.|Бросается из темноты и кружит вокруг, пока не собьёшь.
bes.skel|Kostej|Gerippe|Kościej|Костяк
besl.skel|Kosti, ktoré si pamätajú, ako sa kedysi chodilo. Pomaly, ale vytrvalo.|Knochen, die noch wissen, wie man geht. Langsam, aber nie müde.|Kości, które pamiętają, jak się chodziło. Powoli, lecz wytrwale.|Кости, что ещё помнят, как ходить. Медленно, но без устали.
bes.wolf|Vlkolačia svorka|Werwolfrudel|Wilkołacza wataha|Стая волколаков
besl.wolf|Hladný lovec zo svorky. Kto utečie, je na rade ako ďalší.|Ein hungriger Jäger des Rudels. Wer rennt, ist der Nächste.|Głodny łowca z watahy. Kto ucieka, jest następny.|Голодный охотник из стаи. Кто бежит — тот следующий.
bes.spider|Križiak|Radnetzspinne|Krzyżak|Крестовик
besl.spider|Chrlí lepkavé vlákna z bezpečnej vzdialenosti.|Spuckt klebrige Fäden aus sicherer Entfernung.|Pluje lepką nicią z bezpiecznej odległości.|Плюётся липкой нитью с безопасного расстояния.
bes.ghost|Blúdny duch|Irrgeist|Błędny duch|Блуждающий дух
besl.ghost|Prechádza stenami a šepká mená tých, čo zablúdili.|Geht durch Wände und flüstert die Namen der Verirrten.|Przenika ściany i szepcze imiona zabłąkanych.|Проходит сквозь стены и шепчет имена заблудившихся.
bes.boar|Diviak|Wildschwein|Dzik|Дикий вепрь
besl.boar|Rozbehne sa ako vlak a nezastaví sa, kým do niečoho nenarazí.|Stürmt wie ein Zug los und hält erst, wenn etwas nachgibt.|Pędzi jak pociąg i nie staje, dopóki w coś nie uderzy.|Несётся как поезд и не встанет, пока во что-то не врежется.
bes.imp|Čertík|Teufelchen|Czarcik|Чертёнок
besl.imp|Drzý pekelný škriatok, ktorý rád hádže ohnivé guľky.|Ein frecher Höllenwicht, der gern Feuerbälle wirft.|Zuchwały piekielny psotnik, który lubi miotać ogniste kulki.|Наглый адский бесёнок, любит швырять огненные шарики.
bes.ogre|Zlobor|Oger|Ogr|Людоед
besl.ogre|Ťažký a pomalý, ale jedna jeho rana rozbije kameň.|Schwer und langsam, doch ein Schlag zertrümmert Stein.|Ciężki i powolny, lecz jeden jego cios kruszy kamień.|Тяжёлый и медленный, но одним ударом крошит камень.
bes.mole|Podzemník|Wühler|Podziemnik|Подземник
besl.mole|Prekope sa pod zemou až k tebe a vynorí sa priamo vedľa teba. Pod zemou ho nezasiahneš.|Gräbt sich zu dir und taucht direkt neben dir auf. Unter der Erde triffst du ihn nicht.|Przekopuje się do ciebie i wynurza tuż obok. Pod ziemią go nie trafisz.|Прокапывается к тебе и выныривает рядом. Под землёй его не достать.
bes.brood|Roj|Schwarm|Rój|Рой
besl.brood|Každý kus, ktorý zasiahneš, sa rozpadne na dva menšie a každý ide ďalej sám.|Jedes getroffene Stück zerfällt in zwei kleinere, die allein weiterkommen.|Każdy trafiony kawałek rozpada się na dwa mniejsze, a każdy idzie dalej sam.|Каждый сбитый кусок распадается на два поменьше, и оба лезут дальше.
bes.bomb|Svätojánsky ohník|Glutlicht|Świętojański ognik|Купальский огонёк
besl.bomb|Horiaca zápalnica a vražda na dosah. Kto sa priblíži, dostane výbuch.|Eine brennende Lunte und Mord auf Armlänge. Wer zu nah kommt, bekommt die Explosion.|Płonący lont i śmierć na wyciągnięcie ręki. Kto podejdzie, dostanie wybuch.|Горящий фитиль и смерть на расстоянии руки. Подойдёшь — получишь взрыв.
bes.caterpillar|Húsenica|Raupe|Gąsienica|Гусеница
besl.caterpillar|Pomaly sa plazí a obhrýza všetko, čo jej príde do cesty. Rozseknutá sa rozpadne na dve menšie.|Kriecht langsam und nagt an allem im Weg. Durchtrennt zerfällt sie in zwei kleinere.|Pełznie powoli i obgryza wszystko po drodze. Przecięta dzieli się na dwie mniejsze.|Медленно ползёт и грызёт всё на пути. Разрубленная делится на две поменьше.
bes.revenant|Upír z hrobu|Wiedergänger|Upiór z grobu|Упырь из могилы
besl.revenant|Keď padne, prepadne sa do zeme a vstane znova s polovicou síl. Druhýkrát už nevstane.|Fällt er, sinkt er in die Erde und steht mit halber Kraft wieder auf. Nur einmal.|Gdy padnie, zapada w ziemię i wstaje z połową sił. Drugi raz już nie.|Упав, уходит в землю и встаёт с половиной сил. Лишь один раз.
bes.mudman|Blatník|Schlammling|Błotniak|Грязевик
besl.mudman|Kráča a necháva za sebou lepkavé mláky, ktoré spomalia každého, kto do nich stúpi.|Zieht klebrige Pfützen hinter sich her, die jeden bremsen, der hineintritt.|Idzie i zostawia lepkie kałuże, które spowalniają każdego, kto w nie wdepnie.|Оставляет за собой липкие лужи, замедляющие всякого, кто в них ступит.
bes.werewolf|Vlkolak|Werwolf|Wilkołak|Волколак
besl.werewolf|Prikrčí sa a skočí na teba jedným obrovským skokom. Kto stojí priamo v dopade, dostane viac.|Duckt sich und springt mit einem Riesensatz. Wer am Aufschlag steht, bekommt mehr ab.|Przyczaja się i skacze jednym wielkim susem. Kto stoi w miejscu lądowania, obrywa mocniej.|Припадает к земле и прыгает огромным скачком. Кто в месте приземления — получит сильнее.
bes.knight|Rytier so štítom|Schildritter|Rycerz z tarczą|Рыцарь со щитом
besl.knight|Drží štít pred sebou. Spredu ho takmer nezraníš, zozadu áno, tak ho obíď.|Hält den Schild vor sich. Von vorn kaum verwundbar, von hinten leicht: geh um ihn herum.|Trzyma tarczę przed sobą. Z przodu trudno go zranić, z tyłu łatwo, więc go obejdź.|Держит щит перед собой. Спереди почти неуязвим, сзади слаб — обойди его.
bes.frostwolf|Mrazivý vlk|Frostwolf|Mroźny wilk|Ледяной волк
besl.frostwolf|Drží si odstup a vystrelí tri cencúle vo vejári. Dostávaš ich, kým sa k nemu nedostaneš.|Hält Abstand und schießt drei Eiszapfen im Fächer. Du kassierst sie, bis du bei ihm bist.|Trzyma dystans i strzela trzema soplami w wachlarz. Obrywasz, dopóki go nie dopadniesz.|Держит дистанцию и пускает веером три сосульки. Получаешь их, пока не доберёшься до него.
bes.vodyanoy|Vodník|Wassermann|Wodnik|Водяной
besl.vodyanoy|Stojí pri vode a okolo seba ťahá studený vodný kruh. Kto mu vstúpi do dosahu, ide pod hladinu.|Steht am Wasser und zieht einen kalten Wasserring um sich. Wer in Reichweite kommt, wird hinabgezogen.|Stoi przy wodzie i ciągnie wokół siebie zimny wodny krąg. Kto wejdzie w zasięg, idzie pod wodę.|Стоит у воды и тянет вокруг себя холодное водяное кольцо. Кто подойдёт — уйдёт под воду.
bes.strzyga|Strzyga|Strzyga|Strzyga|Стрыга
besl.strzyga|Rýchla a nevypočítateľná. Preskakuje z miesta na miesto a z každého úderu si berie život späť.|Schnell und unberechenbar. Sie springt umher und holt sich mit jedem Biss Leben zurück.|Szybka i nieobliczalna. Przeskakuje z miejsca na miejsce i każdym ciosem odzyskuje życie.|Быстрая и непредсказуемая. Скачет с места на место и каждым укусом возвращает себе жизнь.
bes.leshyspawn|Lešého výhonok|Leschi-Spross|Latorośl Leszego|Отпрыск лешего
besl.leshyspawn|Zakorenený v zemi, sotva sa pohne. Jeho korene ti podrazia nohy tam, kde práve stojíš.|Im Boden verwurzelt und kaum beweglich. Seine Wurzeln reißen dich dort um, wo du stehst.|Wrośnięty w ziemię, ledwo się rusza. Jego korzenie podcinają nogi tam, gdzie stoisz.|Врос в землю и едва движется. Его корни подсекают ноги там, где ты стоишь.
bes.rusalka|Rusalka|Rusalka|Rusałka|Русалка
besl.rusalka|Spieva pri brehu a drží sa bokom. Jej pieseň ťa priťahuje, kým nie si na dosah jej pohľadu.|Singt am Ufer und bleibt auf Abstand. Ihr Lied zieht dich heran, bis du in ihrer Reichweite bist.|Śpiewa przy brzegu i trzyma się z dala. Jej pieśń przyciąga, aż znajdziesz się w jej zasięgu.|Поёт у берега и держится в стороне. Её песня тянет ближе, пока не окажешься в её власти.
bes.hejkal|Hejkal|Hejkal|Hejkal|Гейкал
besl.hejkal|Vysoký chudý tieň s parohmi a žiarivými očami. Zmizne a objaví sa bližšie; keď je na dosah, udrie.|Ein langer dürrer Schatten mit Geweih und glühenden Augen. Er verschwindet, taucht näher auf und schlägt zu.|Wysoki, chudy cień z porożem i płonącymi oczami. Znika, pojawia się bliżej i uderza, gdy sięgnie.|Высокая тощая тень с рогами и горящими глазами. Исчезает, появляется ближе и бьёт, когда достанет.
bes.ohnivy_muz|Ohnivý muž|Feuermann|Ognisty człowiek|Огненный человек
besl.ohnivy_muz|Chodiaca fakľa v tmavej noci. Necháva za sebou plamene, ktoré na zemi horia a chvíľu pália.|Eine wandelnde Fackel in dunkler Nacht. Er hinterlässt Flammen, die eine Weile brennen.|Chodząca pochodnia w ciemną noc. Zostawia płomienie, które przez chwilę palą na ziemi.|Ходячий факел в тёмной ночи. Оставляет за собой пламя, которое ещё долго жжёт.
bes.lesni_pani|Divá lovkyňa|Wilde Jägerin|Dzika łowczyni|Дикая охотница
besl.lesni_pani|Bledá lukostrelkyňa v plášti z lístia. Strieľa z diaľky, ale keď sa priblížiš, utečie.|Eine bleiche Schützin im Blättermantel. Sie schießt aus der Ferne und flieht, wenn du nahst.|Blada łuczniczka w płaszczu z liści. Strzela z daleka, a gdy podejdziesz, ucieka.|Бледная лучница в плаще из листьев. Стреляет издали, а подойдёшь — убегает.
bes.zmok|Žmolok|Flusenknäuel|Kłaczek|Катышек
besl.zmok|Hnedé chlpaté klbko na dvoch nožičkách. Keď padne, rozpadne sa na dva drobné žmolky.|Ein braunes Fellknäuel auf zwei Beinen. Fällt es, zerfällt es in zwei winzige.|Brązowy kudłaty kłębek na dwóch nóżkach. Gdy padnie, rozpada się na dwa maleńkie.|Бурый мохнатый комок на двух ножках. Упав, распадается на два крошечных.
bes.vlkodlak_pup|Vĺča|Wolfsjunges|Wilcze szczenię|Волчонок
besl.vlkodlak_pup|Malé sivé vĺča, čo behá po piatich. Len čo sa objaví, vyrazí po tebe prudkým výpadom.|Ein kleines graues Wolfsjunges im Fünferrudel. Kaum da, stürzt es in einem Satz auf dich.|Mały szary wilczek biegający piątkami. Ledwo się pojawi, rzuca się na ciebie jednym zrywem.|Серый волчонок, бегает пятёрками. Едва появившись, бросается на тебя одним рывком.
bes.bahnak|Bahniak|Moorklumpen|Bagniak|Болотник
besl.bahnak|Hlinený zhluk s tŕstím na hlave. Kade ide, necháva jedovaté mláky, ktoré pália.|Ein Lehmklumpen mit Schilf auf dem Kopf. Wo er geht, bleiben Giftpfützen, die brennen.|Gliniana bryła z trzciną na głowie. Gdzie przejdzie, zostawia trujące kałuże, które parzą.|Глиняный ком с камышом на голове. Где пройдёт — остаются ядовитые лужи, что жгут.
bes.hastrman_elder|Starý hastrman|Alter Hastrman|Stary topielec|Старый водяник
besl.hastrman_elder|Modrozelený rybí muž s hrncom duší. Každých osem sekúnd z hrnca vyskočia dva slizáky.|Ein blaugrüner Fischmann mit einem Seelentopf. Alle acht Sekunden springen zwei Schleime heraus.|Niebieskozielony człowiek-ryba z garnkiem dusz. Co osiem sekund wyskakują z niego dwa szlamy.|Сине-зелёный человек-рыба с горшком душ. Каждые восемь секунд из горшка выпрыгивают два слизня.
bes.kostlivec_lucistnik|Kostený lukostrelec|Knochenschütze|Kościany łucznik|Костяной лучник
besl.kostlivec_lucistnik|Kostra s lukom. Drží si odstup a strieľa z diaľky, ale keď sa priblížiš, cúvne.|Ein Skelett mit Bogen. Es hält Abstand und schießt, weicht aber zurück, wenn du nahst.|Szkielet z łukiem. Trzyma dystans i strzela, a gdy podejdziesz, cofa się.|Скелет с луком. Держит дистанцию и стреляет издали, а подойдёшь — пятится.
bes.umrlec|Umrlec|Leichnam|Umarlak|Мертвец
besl.umrlec|Sivý mŕtvy v roztrhanom rubáši s natiahnutými rukami. Ide pomaly, ale veľa vydrží a každú sekundu sa trochu zahojí.|Ein grauer Toter im zerrissenen Leichentuch, die Arme vorgestreckt. Langsam, aber zäh, und er heilt jede Sekunde ein wenig.|Szary trup w podartym całunie z wyciągniętymi rękami. Wolny, lecz twardy i co sekundę trochę się leczy.|Серый мертвец в рваном саване с вытянутыми руками. Медленный, но крепкий и каждую секунду чуть лечится.
bes.vampyr_maly|Upír|Vampir|Wampir|Вампир
besl.vampyr_maly|Bledý šľachtic v čiernom plášti. Vrhne sa na teba ako netopier, uhryzne a lieči sa z tvojej krvi. Potom odletí, aby sa vrátil.|Ein bleicher Adliger im schwarzen Umhang. Er stößt wie eine Fledermaus herab, beißt und heilt sich an deinem Blut. Dann fliegt er fort und kehrt zurück.|Blady szlachcic w czarnej pelerynie. Spada jak nietoperz, gryzie i leczy się twoją krwią. Potem odlatuje, by wrócić.|Бледный дворянин в чёрном плаще. Налетает мышью, кусает и лечится твоей кровью. Потом улетает, чтобы вернуться.
bes.strasidlo_helma|Prázdne brnenie|Leere Rüstung|Pusta zbroja|Пустой доспех
besl.strasidlo_helma|Brnenie bez tela a nad ním sa vznáša prilba. Spredu ťa štít odrazí, zozadu ho zasiahneš ľahko.|Eine leere Rüstung mit schwebendem Helm. Von vorn prallt alles am Schild ab, von hinten ist sie schwach.|Zbroja bez ciała z unoszącym się hełmem. Z przodu odbija ciosy tarczą, z tyłu jest słaba.|Доспех без тела с парящим шлемом. Спереди щит отражает удары, сзади он уязвим.
bes.morous|Morous|Morous|Morous|Мороус
besl.morous|Tmavá postava v kapucni, jazdec bez koňa. Každé štyri sekundy zastane a potom sa rozbehne rovno na teba. Uhni z jeho priamky.|Ein dunkler Kapuzenreiter ohne Pferd. Alle vier Sekunden hält er kurz an und stürmt dann geradeaus. Weich aus der Linie.|Ciemny jeździec w kapturze, bez konia. Co cztery sekundy staje, po czym szarżuje prosto na ciebie. Zejdź z linii.|Тёмный всадник в капюшоне без коня. Каждые четыре секунды замирает, потом мчится прямо на тебя. Уйди с его пути.
bes.kostej_pul|Kostejov sluha|Knochendiener|Sługa Kościeja|Слуга Кощея
besl.kostej_pul|Vysoký chudý kostlivec so zlatou korunou. Keď padne prvýkrát, vstane s tretinou síl.|Ein langes dürres Skelett mit goldener Krone. Beim ersten Fall steht es mit einem Drittel Kraft wieder auf.|Wysoki, chudy szkielet w złotej koronie. Gdy padnie pierwszy raz, wstaje z jedną trzecią sił.|Высокий тощий скелет в золотой короне. Упав впервые, встаёт с третью сил.
bes.lebka_leta|Lietajúca lebka|Fliegender Schädel|Latająca czaszka|Летающий череп
besl.lebka_leta|Lebka sa vznáša a krúži okolo teba s otvorenou čeľusťou. Potom sa na teba vrhne ako kameň.|Ein schwebender Schädel umkreist dich mit offenem Kiefer und rammt dich dann wie ein Stein.|Unosząca się czaszka krąży wokół z otwartą szczęką, a potem wali w ciebie jak kamień.|Череп парит вокруг с разинутой челюстью, а потом бьёт в тебя камнем.
bes.duch_dama|Biela pani|Weiße Frau|Biała dama|Белая дама
besl.duch_dama|Biela dáma v dlhých vlniacich sa šatách. Pomaly k tebe pláva a prechádza stenami aj kríkmi, takže sa pred ňou neschováš.|Eine weiße Frau im langen, wehenden Kleid. Sie schwebt langsam heran, durch Wände und Büsche: kein Versteck hilft.|Biała dama w długiej, falującej sukni. Płynie powoli przez ściany i krzaki, więc się przed nią nie schowasz.|Белая дама в длинном развевающемся платье. Медленно плывёт сквозь стены и кусты — от неё не спрятаться.
bes.snezny_muz|Snežný muž|Schneemensch|Yeti|Йети
besl.snezny_muz|Obrovský biely yeti s dlhými rukami. Každé štyri sekundy zastane a udrie do zeme; od nôh mu vyletí vlna a kruh ostňov.|Ein riesiger weißer Yeti mit langen Armen. Alle vier Sekunden schlägt er den Boden: eine Schockwelle mit Stachelring bricht hervor.|Ogromny biały yeti o długich łapach. Co cztery sekundy wali w ziemię, a wokół stóp rozchodzi się fala i krąg kolców.|Огромный белый йети с длинными руками. Каждые четыре секунды бьёт о землю — от ног расходится волна и кольцо шипов.
bes.mrazik|Mrázik|Väterchen Frost|Dziadek Mróz|Морозко
besl.mrazik|Malý ľadový dedko s palicou. Keď ho zasiahneš, mráz spomalí každého, kto stojí nablízku.|Ein kleiner eisiger Greis mit Stab. Triffst du ihn, bremst der Frost alle in der Nähe.|Mały lodowy dziadek z kosturem. Gdy go trafisz, mróz spowalnia wszystkich stojących obok.|Маленький ледяной дед с посохом. Ударишь его — мороз замедлит всех рядом.
bes.ledova_panna|Ľadová panna|Eisjungfrau|Lodowa panna|Ледяная дева
besl.ledova_panna|Sklená dáma so vznášajúcimi sa ľadovými črepmi. Keď sa priblížiš, cúvne a každé tri sekundy vystrelí tri črepy do vejára.|Eine gläserne Dame mit schwebenden Eissplittern. Sie weicht zurück und schießt alle drei Sekunden drei Splitter im Fächer.|Szklista pani otoczona odłamkami lodu. Gdy podejdziesz, cofa się i co trzy sekundy strzela trzema odłamkami w wachlarz.|Стеклянная дама с парящими осколками льда. Подойдёшь — отступит и каждые три секунды пускает веером три осколка.
bes.jeskynni_netopyr|Skalný netopier|Höhlenfledermaus|Nietoperz jaskiniowy|Пещерная летучая мышь
besl.jeskynni_netopyr|Veľký tmavý netopier so stále šklbajúcimi ušami. Z tmy sa vrhne priamo cez teba od okraja obrazovky. Uhni mu z priamky.|Eine große dunkle Fledermaus mit zuckenden Ohren. Sie rast vom Bildrand schnurgerade durch dich. Weich aus ihrer Bahn.|Wielki ciemny nietoperz o drgających uszach. Spada z mroku w linii prostej od krawędzi ekranu. Zejdź mu z drogi.|Большая тёмная мышь с дёргающимися ушами. Проносится прямо сквозь тебя от края экрана. Уйди с её пути.
bes.trpaslik_zly|Zlý trpaslík|Böser Zwerg|Zły krasnolud|Злой гном
besl.trpaslik_zly|Trpaslík s červenou bradou a krompáčom. Zmizne pod zemou a o chvíľu vyskočí priamo pod tebou. Keď sa zem zachveje, uskoč.|Ein rotbärtiger Zwerg mit Spitzhacke. Er verschwindet im Boden und springt unter dir hervor. Bebt die Erde, spring zur Seite.|Krasnolud z rudą brodą i kilofem. Znika pod ziemią i wyskakuje pod tobą. Gdy ziemia drży, odskocz.|Рыжебородый гном с киркой. Уходит под землю и выскакивает прямо под тобой. Дрогнула земля — отскочи.
bes.kamenny_obr|Kamenný obor|Steinriese|Kamienny olbrzym|Каменный великан
besl.kamenny_obr|Machom obrastený skalný golem. Ide veľmi pomaly, ale má obrovské zdravie. Každých sedem sekúnd hodí balvan z diaľky.|Ein bemooster Felsgolem. Sehr langsam, mit riesigen HP. Alle sieben Sekunden wirft er aus der Ferne einen Felsblock.|Omszały skalny golem. Bardzo wolny, lecz ma mnóstwo życia. Co siedem sekund ciska z daleka głazem.|Замшелый каменный голем. Очень медлен, но здоровья уйма. Каждые семь секунд издали швыряет валун.
bes.salamandr|Salamandra|Salamander|Salamandra|Саламандра
besl.salamandr|Oranžová jašterica na rozpálených kameňoch. Pomaly sa plazí za tebou a každé dve a pol sekundy pľuje ohnivú guľu tam, kde si stál.|Eine orange Echse auf heißen Steinen. Sie kriecht dir nach und spuckt alle 2,5 Sekunden einen Feuerball, wo du standest.|Pomarańczowa jaszczurka z rozżarzonych kamieni. Pełznie za tobą i co dwie i pół sekundy pluje ogniem tam, gdzie stałeś.|Оранжевая ящерица с раскалённых камней. Ползёт следом и каждые две с половиной секунды плюёт огнём туда, где ты стоял.
bes.troll_most|Mostový troll|Brückentroll|Troll spod mostu|Мостовой тролль
besl.troll_most|Obrovský zelený troll, čo stráži úzke priechody a horské mosty. Zatarasí celú cestu. Pomaly sa blíži a potom sa široko zaženie kyjakom.|Ein riesiger grüner Troll, Wächter enger Pässe und Bergbrücken. Er füllt den ganzen Weg, kommt langsam und schwingt dann weit die Keule.|Ogromny zielony troll strzegący przesmyków i górskich mostów. Zatarasuje całą drogę, podchodzi powoli i szeroko wali maczugą.|Огромный зелёный тролль, страж узких проходов и горных мостов. Загораживает весь путь, медленно подходит и широко машет дубиной.
bes.vichrice|Víchrica|Wirbelsturm|Wichura|Вихрь
besl.vichrice|Vír lístia a snehu s dvoma tvárami, čo sa striedavo mračia. Ublíži málo, ale drží sa na dosah a každé dve a pol sekundy ťa poryv odhodí.|Ein Wirbel aus Laub und Schnee mit zwei finsteren Gesichtern. Er schadet kaum, doch alle 2,5 Sekunden schleudert dich eine Böe weg.|Wir liści i śniegu z dwiema twarzami, które na zmianę się chmurzą. Szkodzi mało, ale co dwie i pół sekundy odrzuca cię podmuchem.|Вихрь листьев и снега с двумя по очереди хмурыми лицами. Вредит мало, но каждые две с половиной секунды отбрасывает порывом.
bes.drak_maly|Dráčik|Drachling|Smoczek|Дракончик
besl.drak_maly|Malý sopečný drak s rohmi a špicatým chvostom. Keď si blízko, zastane a sekundu chrlí oheň rovno na teba. Uhni z priamky.|Ein kleiner Vulkandrache mit Hörnern und Stachelschwanz. Aus der Nähe speit er eine Sekunde lang Feuer auf dich. Weich aus der Linie.|Mały wulkaniczny smok z rogami i kolczastym ogonem. Z bliska przez sekundę zieje ogniem prosto w ciebie. Zejdź z linii.|Маленький вулканический дракон с рогами и шипастым хвостом. Вблизи секунду дышит огнём прямо в тебя. Уйди с линии.
bes.cernoknaznik|Černokňažník|Schwarzmagier|Czarnoksiężnik|Чернокнижник
besl.cernoknaznik|Temný mág s otvorenou knihou. Točí okolo seba tri svetelné gule a každá, čo sa priblíži, ťa zasiahne. Drž si odstup, ale nie priveľký.|Ein dunkler Magier mit offenem Buch. Drei Lichtkugeln kreisen um ihn und treffen dich, wenn sie nahen. Halte Abstand, aber nicht zu viel.|Mroczny mag z otwartą księgą. Krążą wokół niego trzy świetliste kule, które ranią z bliska. Trzymaj dystans, ale nie za duży.|Тёмный маг с раскрытой книгой. Вокруг него три светящихся шара, бьющих вблизи. Держись подальше, но не слишком.
bes.cert_pekelnik|Čert|Teufel|Czart|Чёрт
besl.cert_pekelnik|Červený čert s vrecom a reťazami. Keď si nablízku, každé štyri sekundy hodí reťaz a pritiahne ťa k sebe. Nenechaj sa vtiahnuť do dosahu.|Ein roter Teufel mit Sack und Ketten. Aus der Nähe zieht er dich alle vier Sekunden mit der Kette heran. Lass dich nicht in Reichweite zerren.|Czerwony czart z workiem i łańcuchami. Z bliska co cztery sekundy zarzuca łańcuch i przyciąga cię. Nie daj się wciągnąć w zasięg.|Красный чёрт с мешком и цепями. Рядом с ним каждые четыре секунды цепь подтягивает тебя. Не дай затащить себя к нему.
bes.baba_jaga_hut|Chalúpka na kuracích nohách|Hütte auf Hühnerbeinen|Chatka na kurzej nóżce|Избушка на курьих ножках
besl.baba_jaga_hut|Chalúpka Baby Jagy sa ženie lesom na kuracích nohách. Keď si blízko, každé štyri sekundy dupne a vyskočia dvaja čertíci. Drž sa od dupnutia ďalej.|Baba Jagas Hütte stapft auf Hühnerbeinen durch den Wald. Bist du nah, stampft sie alle vier Sekunden und zwei Teufelchen springen heraus.|Chatka Baby Jagi tupie po lesie na kurzych nóżkach. Gdy jesteś blisko, co cztery sekundy tupie i wyskakują dwa czarciki. Trzymaj się z dala.|Избушка Бабы-яги топает по лесу на курьих ножках. Вблизи каждые четыре секунды топает — выскакивают два чертёнка. Держись подальше.
bes.morena|Morana|Morana|Marzanna|Морана
besl.morena|Bledá kráľovná zimy v čiernobielom rúchu s kosou. Chlad okolo nej spomaľuje. Každých pár sekúnd sa kosou zaženie oblúkom pred seba.|Die bleiche Winterkönigin in Schwarz-Weiß mit Sense. Ihre Kälte bremst alle Nahen. Alle paar Sekunden mäht sie im Bogen vor sich.|Blada królowa zimy w czarno-białej szacie z kosą. Jej chłód spowalnia. Co kilka sekund tnie kosą łukiem przed sobą.|Бледная царица зимы в чёрно-белых одеждах с косой. Её холод замедляет. Каждые несколько секунд машет косой дугой перед собой.
bes.zmej|Zmej|Smej|Żmij|Змей
besl.zmej|Zelený trojhlavý had-drak z hôr. Všetky tri hlavy chrlia naraz, každá inam, a pri pohybe sa kývajú.|Ein grüner dreiköpfiger Schlangendrache der Berge. Alle drei Köpfe speien zugleich, jeder auf seine Bahn, und wippen beim Gehen.|Zielony trójgłowy smok-wąż z gór. Wszystkie trzy głowy plują naraz, każda w inną stronę, i kołyszą się w ruchu.|Зелёный трёхглавый змей из гор. Все три головы плюют разом, каждая по своей линии, и качаются на ходу.
bes.svatojansky_brouk|Svetluška|Glühwürmchen|Świetlik|Светлячок
besl.svatojansky_brouk|Obria nočná svetluška, čo sa vznáša pri tebe. Keď sa priblíži, rozsvieti sa a o tri sekundy vybuchne svetlom. Pozor, kým žiari.|Ein riesiges Glühwürmchen, das um dich schwebt. Ist es nah, leuchtet es auf und platzt drei Sekunden später in Licht. Meide es, solange es glüht.|Wielki nocny świetlik unoszący się przy tobie. Z bliska rozbłyska, a po trzech sekundach wybucha światłem. Uważaj, póki świeci.|Огромный ночной светлячок, вьётся рядом. Подлетев, загорается и через три секунды взрывается светом. Берегись, пока он сияет.
bes.frankenstein|Frankenstein|Frankenstein|Frankenstein|Франкенштейн
besl.frankenstein|Zelený obor s hranatou hlavou a skrutkami na krku. Ide pomaly a ťažko padá. Každých šesť sekúnd z neho preskočí blesk a na chvíľu zastaví všetkých v dosahu.|Ein grüner Riese mit Quadratschädel und Halsbolzen. Langsam und kaum zu fällen. Alle sechs Sekunden springt ein Blitz über und lähmt kurz alle Nahen.|Zielony olbrzym z kanciastą głową i śrubami w szyi. Wolny i bardzo twardy. Co sześć sekund strzela z niego piorun i na chwilę unieruchamia bliskich.|Зелёный великан с квадратной головой и болтами в шее. Медлен и живуч. Каждые шесть секунд из него бьёт молния и замораживает тех, кто рядом.
bes.mumie|Múmia|Mumie|Mumia|Мумия
besl.mumie|Obalená rozpadávajúcimi sa pásmi. Ide pomaly a kam stúpi, ostane prekliaty piesok, v ktorom sa hýbeš ťažko. Vyhýbaj sa jej stopám.|In zerfallende Binden gewickelt. Sie geht langsam und hinterlässt verfluchten Sand, der schwer macht. Meide ihre Spur.|Spowita w kruszące się bandaże. Idzie powoli, a za nią zostaje przeklęty piasek, w którym trudno się ruszać. Omijaj jej ślady.|Обмотана истлевшими бинтами. Идёт медленно и оставляет проклятый песок, в котором трудно двигаться. Обходи её следы.
bes.dracula|Drakula|Dracula|Drakula|Дракула
besl.dracula|Bledý gróf s vysokým golierom, plášťom a červenými očami. Každých pár sekúnd sa rozpadne na päť netopierov. Každé uhryznutie ho lieči. V ohni je pomalý.|Ein bleicher Graf mit hohem Kragen, Umhang und roten Augen. Er zerfällt öfter in fünf Fledermäuse; jeder Biss heilt ihn. Im Feuer ist er langsam.|Blady hrabia z wysokim kołnierzem, peleryną i czerwonymi oczami. Co kilka sekund rozpada się na pięć nietoperzy. Każde ugryzienie go leczy. W ogniu jest wolny.|Бледный граф с высоким воротом, плащом и красными глазами. Порой рассыпается на пять летучих мышей. Каждый укус лечит его. В огне он медлен.
bes.kostlivy_kral|Kostený kráľ|Knochenkönig|Kościany król|Костяной король
besl.kostlivy_kral|Veľká korunovaná kostra, čo kráča ako trón. Pri sedemdesiatich a štyridsiatich percentách sily vstanú zo zeme štyria kostlivci a bránia ho.|Ein großes gekröntes Skelett. Bei 70 und 40 % seiner Kraft erheben sich vier Skelette, um ihn zu schützen.|Wielki szkielet w koronie. Przy siedemdziesięciu i czterdziestu procentach sił z ziemi wstają cztery szkielety i go bronią.|Большой скелет в короне. При семидесяти и сорока процентах сил из земли встают четыре скелета на его защиту.
bes.golem|Golem|Golem|Golem|Голем
besl.golem|Hlinený obor so žiariacim slovom na čele. Veľmi pomalý, s obrovským životom. Zozadu je zraniteľný: úder do slova na chrbte berie o polovicu viac.|Ein Lehmriese mit glühendem Wort auf der Stirn. Sehr langsam, enorm zäh. Sein Rücken ist schwach: dort wirkt jeder Schlag anderthalbfach.|Gliniany olbrzym z żarzącym się słowem na czole. Bardzo wolny, o ogromnym życiu. Słabe są plecy: cios od tyłu zadaje o połowę więcej.|Глиняный великан с горящим словом на лбу. Очень медлен и живуч. Слаба спина: удар сзади наносит в полтора раза больше.
bes.cernokneznik_faust|Doktor Faust|Doktor Faust|Doktor Faust|Доктор Фауст
besl.cernokneznik_faust|Chudý muž v čiernom s červeným zvitkom zmluvy. Kto ho zaujme, dostane podpísanú zmluvu: označený hrdina berie o 30 % viac zranení, kým nezomrie.|Ein hagerer Mann in Schwarz mit roter Vertragsrolle. Wen er ins Auge fasst, der ist gezeichnet und nimmt bis zum Tod 30 % mehr Schaden.|Chudy mężczyzna w czerni z czerwonym zwojem umowy. Na kogo spojrzy, ten ma podpisaną umowę: naznaczony obrywa o 30 % mocniej aż do śmierci.|Худой человек в чёрном с красным свитком договора. Кого приметит — тот подписал: меченый герой получает на 30 % больше урона до самой смерти.
bes.strasak|Strašiak|Vogelscheuche|Strach na wróble|Пугало
besl.strasak|Slamený strašiak na tyči v poli. Kým k nemu neprídeš blízko, nehýbe sa. Potom sa zobudí a každé tri sekundy vypustí tri vrany, čo sa za tebou otáčajú.|Eine Strohpuppe auf einem Pfahl im Feld. Sie rührt sich erst, wenn du nah bist, und schickt dann alle drei Sekunden drei lenkende Krähen.|Słomiany strach na tyczce w polu. Nie rusza się, póki nie podejdziesz. Potem budzi się i co trzy sekundy wypuszcza trzy zawracające wrony.|Соломенное пугало на шесте. Не шевелится, пока не подойдёшь. Потом просыпается и каждые три секунды выпускает трёх ворон, что летят за тобой.
bes.medved_kouzelny|Zakliaty medveď|Verwunschener Bär|Zaklęty niedźwiedź|Заколдованный медведь
besl.medved_kouzelny|Veľký medveď so zlatým obojkom, kedysi zakliaty. Keď ťa zbadá, chvíľu sa pripraví a rozbehne sa rovno na teba. Uhni nabok, keď sa nadýchne.|Ein großer Bär mit goldenem Halsband, einst verhext. Er sammelt sich kurz und stürmt geradeaus. Spring zur Seite, wenn er Luft holt.|Wielki niedźwiedź w złotej obroży, niegdyś zaklęty. Gdy cię zobaczy, chwilę się zbiera i szarżuje prosto. Uskocz, gdy nabiera tchu.|Большой медведь в золотом ошейнике, некогда заколдованный. Заметив тебя, собирается и мчится прямо. Отпрыгни в сторону, когда вдохнёт.
bes.mara|Mora|Mara|Zmora|Мара
besl.mara|Utrápená babka v bielom, sedáva na hrudi spiaceho. Kto stojí v jej kruhu, každú sekundu stráca skúsenosti. Takmer neublíži, len ťa vysáva.|Eine abgehärmte Alte in Weiß, die auf der Brust Schlafender hockt. In ihrem Kreis verlierst du jede Sekunde XP. Sie verletzt kaum, sie saugt nur.|Zmizerowana starucha w bieli, siadająca śpiącym na piersi. W jej kręgu co sekundę tracisz doświadczenie. Prawie nie rani, tylko wysysa.|Измождённая старуха в белом, садится спящим на грудь. В её круге каждую секунду теряешь опыт. Почти не ранит, только высасывает.
bes.bubak|Bubák|Butzemann|Bubak|Бука
besl.bubak|Dlhý tmavý vrecúšnik so žiarivými očami z lesných rozprávok. Chvíľu ho vidíš, potom sa rozplynie a objaví bližšie. Hryzie len viditeľný.|Ein langer dunkler Sackmann mit glühenden Augen aus Waldmärchen. Er verblasst und taucht näher auf. Er beißt nur, wenn du ihn siehst.|Długi, ciemny dziad z workiem o płonących oczach z leśnych bajek. Rozpływa się i pojawia bliżej. Gryzie tylko, gdy go widać.|Длинный тёмный мешочник с горящими глазами из лесных сказок. Тает в воздухе и возникает ближе. Кусает, только пока его видно.
bes.zombie_horda|Zombie|Zombie|Zombie|Зомби
besl.zombie_horda|Zelený šúchajúci sa mŕtvy. Chodí pomaly, ale v hordách po osem. Keď mu odpadne ruka, ide ďalej. Jedna rana nestačí, osem áno.|Ein grüner schlurfender Toter. Langsam, aber in Horden zu acht. Fällt ein Arm ab, geht er weiter. Ein Schlag reicht nicht, acht schon.|Zielony, powłóczący nogami trup. Wolny, ale idzie w hordach po ośmiu. Traci rękę i idzie dalej. Jeden cios nie wystarczy, osiem tak.|Зелёный шаркающий мертвец. Медлен, но ходит ордами по восемь. Отвалится рука — идёт дальше. Одного удара мало, восьми хватит.
bes.polednice_m|Divožienka|Wildes Weib|Dziwożona|Дивожёна
besl.polednice_m|Zelenovlasá lesná žena s vrecúškom tŕňov. Každé tri sekundy okolo seba hodí kruh šiestich tŕňov; nájdi medzi nimi medzeru.|Eine grünhaarige Waldfrau mit Dornenbündel. Alle drei Sekunden wirft sie einen Ring aus sechs Dornen: finde die Lücke.|Zielonowłosa leśna kobieta z pękiem cierni. Co trzy sekundy rzuca krąg sześciu cierni; znajdź między nimi lukę.|Зеленоволосая лесная женщина с пучком шипов. Каждые три секунды бросает кольцо из шести шипов — найди между ними щель.
bes.kikimora|Kikimora|Kikimora|Kikimora|Кикимора
besl.kikimora|Zhrbená močiarna baba so sieťou. Každých šesť sekúnd po tebe hodí háčik a pritiahne ťa o kúsok bližšie.|Eine bucklige Moorhexe mit Netz. Alle sechs Sekunden wirft sie einen Haken und zieht dich näher.|Zgarbiona bagienna baba z siecią. Co sześć sekund zarzuca haczyk i przyciąga cię bliżej.|Горбатая болотная старуха с сетью. Каждые шесть секунд кидает крюк и подтягивает тебя ближе.
bes.prelud|Prelud|Trugbild|Zjawa|Призрак
besl.prelud|Nočný prízrak, ktorý sedí na spiacom a vytláča mu dych. Žene sa za tebou a nedá ti vydýchnuť.|Ein Nachtgeist, der sich auf Schlafende setzt und ihnen den Atem abdrückt. Er hetzt dir nach und gönnt dir keine Atempause.|Nocna zjawa, która siada na śpiących i wyciska im dech. Goni cię i nie daje ci złapać tchu.|Ночное видение, что садится на спящих и выжимает дыхание. Гонится за тобой и не даёт передохнуть.
bes.plivnik|Plivník|Pliwnik|Pliwnik|Пливник
besl.plivnik|Škriatok z vajca čiernej sliepky. Gazdovi nosí zrno, tebe len napľuje oheň pod nohy: uhni z kruhu skôr, než dopadne.|Ein Kobold, geschlüpft aus dem Ei einer schwarzen Henne. Seinem Herrn bringt er Korn, dir spuckt er nur Feuer vor die Füße: Raus aus dem Kreis, bevor es einschlägt.|Skrzat wykluty z jaja czarnej kury. Gospodarzowi nosi ziarno, tobie tylko pluje ogniem pod nogi: zejdź z kręgu, zanim spadnie.|Бесёнок, вылупившийся из яйца чёрной курицы. Хозяину носит зерно, а тебе только плюёт огнём под ноги: выйди из круга, пока не упало.
bes.fext|Fext|Fext|Fekst|Фекст
besl.fext|Vojak, na ktorého vraj neplatí olovo ani železo, len sklenená guľka. Ide pomaly, ale veľa vydrží.|Ein Soldat, dem angeblich weder Blei noch Eisen schadet, nur eine gläserne Kugel. Er geht langsam, hält aber viel aus.|Żołnierz, którego podobno nie ima się ołów ani żelazo, tylko szklana kula. Idzie powoli, ale dużo wytrzyma.|Солдат, которого, говорят, не берут ни свинец, ни железо, только стеклянная пуля. Идёт медленно, но выдерживает многое.
bes.shubin|Šubin|Schubin|Szubin|Шубин
besl.shubin|Starý banský duch v ovčom kožuchu a s kahanom. Túla sa jaskyňami, zaklope na strop a neúnavne kráča za tebou.|Ein alter Berggeist im Schafpelz, mit einer Grubenlampe. Er streift durch die Höhlen, klopft an die Decke und folgt dir unermüdlich.|Stary duch kopalni w baranim kożuchu i z kagankiem. Błąka się po pieczarach, puka w strop i niestrudzenie idzie za tobą.|Старый горный дух в овчинном тулупе и с лампой. Бродит по пещерам, стучит в свод и без устали идёт за тобой.
bes.lesovik|Lesovík|Lesowik|Lasowik|Лесовик
bes.navka|Navka|Nawka|Nawka|Навка
besl.lesovik|Starček z hustého hája, zarastený machom a s vetvičkami vo vlasoch. Kto mu vlezie do lesa, toho vytrvalo prenasleduje.|Ein kleiner Alter aus dem dichten Hain, mit Moos bewachsen und Zweigen im Haar. Wer in seinen Wald läuft, dem folgt er hartnäckig.|Staruszek z gęstego gaju, porośnięty mchem, z gałązkami we włosach. Kto wejdzie do jego lasu, za tym uparcie idzie.|Старичок из густой рощи, заросший мхом, с веточками в волосах. Кто забредёт в его лес, за тем он упрямо идёт.
besl.navka|Duša utopeného dievčaťa s dlhými zelenými vlasmi. Vypláva so záplavou a ťahá sa za živými, aby nebola vo vode sama.|Die Seele eines ertrunkenen Mädchens mit langem grünem Haar. Mit der Flut steigt sie auf und zieht den Lebenden nach, um im Wasser nicht allein zu sein.|Dusza utopionej dziewczyny o długich zielonych włosach. Wypływa z powodzią i ciągnie za żywymi, żeby nie być w wodzie sama.|Душа утонувшей девушки с длинными зелёными волосами. Поднимается с разливом и тянется за живыми, чтобы не быть в воде одной.
bes.ohnivy_pes|Ohnivý pes|Feuerhund|Ognisty pies|Огненный пёс
besl.ohnivy_pes|Pes so srsťou ako žeravé uhlie, ktorý vraj stráži zakopané poklady. V noci vybieha z tŕnia a odháňa pocestných.|Ein Hund mit einem Fell wie glühende Kohlen, der vergrabene Schätze hüten soll. Nachts bricht er aus den Dornen und verjagt Wanderer.|Pies o sierści jak rozżarzone węgle, który podobno strzeże zakopanych skarbów. Nocą wypada z cierni i przegania wędrowców.|Пёс с шерстью, как раскалённые угли: говорят, он сторожит зарытые клады. Ночью выскакивает из терновника и гонит прохожих прочь.
bes.bazilisek|Bazilisk|Basilisk|Bazyliszek|Василиск
besl.bazilisek|Jašter s kohútím hrebienkom, vyliahnutý vraj z vajca, ktoré zniesol starý kohút. Vylieza z dier pod hradom Houska a ide pomaly, ale neuhne.|Eine Echse mit Hahnenkamm, angeblich aus dem Ei eines alten Hahns geschlüpft. Sie kriecht aus den Löchern unter der Burg Houska, langsam, aber ohne auszuweichen.|Jaszczur z kogucim grzebieniem, wykluty podobno z jaja zniesionego przez starego koguta. Wypełza z dziur pod zamkiem Houska, powoli, ale nie ustępuje z drogi.|Ящер с петушиным гребнем, вылупившийся, говорят, из яйца старого петуха. Выползает из нор под замком Гоуска: идёт медленно, но не сворачивает.
bes.cerveny_kohout|Červený kohút|Roter Hahn|Czerwony kur|Красный петух
besl.cerveny_kohout|Keď horelo, hovorilo sa, že na streche sedí červený kohút. Tento vyliezol z pukliny, perie mu tlie a ďobe do všetkého, čo sa hýbe.|Brannte ein Haus, hieß es, ein roter Hahn sitze auf dem Dach. Dieser kroch aus einem Spalt, sein Gefieder glimmt, und er pickt nach allem, was sich regt.|Gdy dom płonął, mówiono, że na dachu siedzi czerwony kur. Ten wylazł ze szczeliny, pióra mu się tlą i dziobie wszystko, co się rusza.|Когда горел дом, говорили, что на крыше сидит красный петух. Этот вылез из трещины, перья его тлеют, и он клюёт всё, что движется.
bes.sotek|Šotek|Schotek|Szotek|Шотек
besl.sotek|Drobný samopašný šotok v placatej čiapke. Doma prehadzuje veci, na Ripe ti skáče pod nohy: je rýchly, ale veľa nevydrží.|Ein winziger, frecher Wicht mit flacher Mütze. Zu Hause bringt er alles durcheinander, auf dem Říp huscht er dir vor die Füße: flink, aber nicht zäh.|Maleńki psotny chochlik w płaskiej czapce. W domu przestawia rzeczy, na Řípie plącze się pod nogami: jest szybki, ale niewiele wytrzyma.|Крошечный озорной дух в плоской кепке. Дома всё переставляет, а на горе Ржип шныряет под ногами: быстрый, но хрупкий.
bes.skrat|Škriatok|Kobold|Skrzat|Шишок
besl.skrat|Malý zlomyseľný škriatok s červenou čiapočkou. Behá po žitnom poli rýchlo a hryzne len jemne, ale v kope ťa zdrží.|Ein kleiner, boshafter Kobold mit roter Mütze. Er rennt schnell durchs Roggenfeld und beißt nur leicht, hält dich aber im Schwarm auf.|Mały złośliwy skrzat w czerwonej czapeczce. Szybko biega po polu żyta i gryzie tylko lekko, ale w stadzie cię zatrzyma.|Маленький озорной шишок в красной шапочке. Быстро носится по ржаному полю и кусает легонько, но в стае задержит.
bes.rakev|Rakva|Sarg|Trumna|Гроб
besl.rakev|Stojí zavretá a nehýbe sa. Keď sa priblížiš, veko sa otvorí a vyletia kosti vo vejári.|Er steht geschlossen und reglos. Kommst du nah, klappt der Deckel auf und Knochen fliegen im Fächer heraus.|Stoi zamknięta i nieruchoma. Gdy podejdziesz, wieko się otwiera i w wachlarzu wylatują kości.|Стоит закрытый и не движется. Подойдёшь — крышка откроется, и веером вылетят кости.
bes.hrobnik|Hrobár|Totengräber|Grabarz|Могильщик
besl.hrobnik|Ide za tebou s lopatou a lampou. Každé štyri sekundy pod sebou vykope hrob, z ktorého o tri sekundy vstane kostlivec.|Er folgt dir mit Schaufel und Lampe. Alle vier Sekunden gräbt er ein Grab, aus dem drei Sekunden später ein Skelett steigt.|Idzie za tobą z łopatą i lampą. Co cztery sekundy kopie pod sobą grób, z którego po trzech sekundach wstaje szkielet.|Идёт за тобой с лопатой и фонарём. Каждые четыре секунды роет могилу, из которой через три секунды встаёт скелет.
bes.bludicka|Bludička|Irrlicht|Błędny ognik|Блуждающий огонёк
besl.bludicka|Modrý plamienok s malým lampášikom poletuje sem a tam. Necháva žiarivé mláky, v ktorých sa hýbeš pomalšie.|Eine blaue Flamme mit winziger Laterne huscht umher. Sie hinterlässt leuchtende Pfützen, in denen du langsamer bist.|Niebieski płomyk z maleńką latarenką miota się to tu, to tam. Zostawia świecące kałuże, które spowalniają.|Синий огонёк с крохотным фонариком мечется туда-сюда. Оставляет светящиеся лужи, в которых ты медленнее.
boss.s1|Zlobor, ktorý si myslel, že lúka patrí jemu. Pár pútnikov ho presvedčilo o opaku. Stráži cestu k prvému hradu a berie si každého, kto sa mu pripletie pod nohy.|Der Oger, der die Wiese für sein Eigen hielt. Ein paar Wanderer belehrten ihn. Er bewacht den Weg zur ersten Burg und packt jeden, der ihm vor die Füße läuft.|Ogr, który myślał, że łąka jest jego. Paru wędrowców wyprowadziło go z błędu. Strzeże drogi do pierwszego zamku i bierze każdego, kto się napatoczy.|Людоед, решивший, что луг — его. Странники объяснили ему, что это не так. Он стережёт путь к первому замку и хватает всякого, кто попадётся под ноги.
boss.s2|Rytier, čo vstal z hrobu a sľub strážiť krypty nezložil. Krypta si pamätá jeho meno a žiadny hrob ho neudrží dlhšie než noc.|Ein Ritter, der aus dem Grab stieg und seinen Eid, die Gruft zu hüten, nie ablegte. Kein Grab hält ihn länger als eine Nacht.|Rycerz, który wstał z grobu i nie złożył przysięgi strzeżenia krypt. Krypta pamięta jego imię i żaden grób nie zatrzyma go dłużej niż noc.|Рыцарь, что встал из могилы, не сняв клятвы хранить склепы. Склеп помнит его имя, и ни одна могила не удержит его дольше ночи.
boss.s3|Ohnivý obor, čo sa kúpe v láve. Pod kožou mu tlejú uhlíky a z očí sála hnev sopky.|Ein Feueroger, der in Lava badet. Unter seiner Haut glüht Kohle, aus den Augen strahlt der Zorn des Vulkans.|Ognisty ogr kąpiący się w lawie. Pod skórą żarzą mu się węgle, a z oczu bije gniew wulkanu.|Огненный людоед, что купается в лаве. Под шкурой тлеют угли, из глаз пышет гнев вулкана.
boss.s4|Lesný pán, čo nosí stromy ako brnenie. Kto vstúpi do lesa bez svetla, nevyjde z neho.|Der Herr des Waldes trägt Bäume als Rüstung. Wer ohne Licht den Wald betritt, kommt nie wieder heraus.|Pan lasu nosi drzewa jak zbroję. Kto wejdzie do boru bez światła, już nie wyjdzie.|Хозяин леса носит деревья как доспех. Кто войдёт в лес без света, не выйдет.
boss.s5|Strážca opusteného hradiska, čo ďalej bráni hradby, ktoré už nikto nedrží.|Der Wächter einer verlassenen Wallburg verteidigt noch Mauern, die niemand mehr hält.|Strażnik opuszczonego grodziska, wciąż broniący murów, których nikt już nie trzyma.|Страж покинутого городища всё защищает стены, которые давно никто не держит.
boss.s6|Pán obilia, čo v žatve pokosí všetko, čo sa priblíži.|Der Herr des Korns, der zur Ernte alles niedermäht, was ihm nahekommt.|Pan zboża, który w żniwa kosi wszystko, co się zbliży.|Хозяин хлебов, что в жатву косит всё, что подойдёт.
boss.s7|Búrlivý duch hory, čo privoláva blesky. Okolo neho víri hromobitie.|Der Sturmgeist des Berges ruft Blitze herab. Donner kreist um ihn.|Burzowy duch góry przyzywający pioruny. Wokół niego wirują grzmoty.|Грозовой дух горы, призывающий молнии. Вокруг него кружит гром.
boss.s8|Ten, na ktorého hrob nikto nezabudol, a predsa leží bez mena.|Er, dessen Grab niemand vergaß und das doch keinen Namen trägt.|Ten, o którego grobie nikt nie zapomniał, a jednak leży bez imienia.|Тот, чью могилу не забыл никто, и всё же лежит он без имени.
boss.s9|Horský vietor, čo víri po hrebeňoch a odnáša každého, kto stojí priveľmi vysoko.|Der Bergwind, der über die Grate wirbelt und jeden fortträgt, der zu hoch steht.|Górski wiatr, który wiruje po graniach i porywa każdego, kto stoi za wysoko.|Горный ветер, что вьётся по хребтам и уносит всякого, кто стоит слишком высоко.
boss.s10|Močiarny prízrak z hlbokých rašelín. Kto sa do nich ponorí, už nevypláva.|Ein Moorspuk aus tiefem Torf. Wer darin versinkt, taucht nie wieder auf.|Bagienna zjawa z głębokich torfów. Kto się w nich zanurzy, już nie wypłynie.|Болотный призрак из глубоких торфяников. Кто увязнет, уже не всплывёт.
boss.s11|Kostnica v Sedlci: kosti tisícov mŕtvych poskladané do oltára. Jedna z nich sa prebudila hladná.|Das Beinhaus von Sedlec: Knochen Tausender Toter zum Altar gestapelt. Einer davon erwachte hungrig.|Kostnica w Sedlcu: kości tysięcy zmarłych ułożone w ołtarz. Jedna z nich obudziła się głodna.|Седлецкая костница: кости тысяч мертвецов, сложенные алтарём. Одна из них проснулась голодной.
boss.s12|Posol Krakonošovej fujavice, čo nesie mráz a odháňa každého z hôr.|Bote von Krakonoš' Schneesturm, der Frost bringt und alle vom Berg vertreibt.|Posłaniec zamieci Karkonosza, niosący mróz i przeganiający wszystkich z gór.|Вестник метели Краконоша, несущий мороз и гонящий всех с гор.
boss.s13|Strážca pekelnej brány, čo stráži obe krídla a nikoho nepustí. Nakoniec príde sám Čert: rozbehne sa, necháva lávu a prebúdza aj vychladnutú. Na kopec láva nevytečie.|Der Hüter des Höllentors bewacht beide Flügel und lässt niemanden durch. Am Ende kommt der Teufel selbst: Er stürmt, zieht Lava nach sich und weckt auch die kalte. Lava fließt nicht bergauf.|Strażnik bramy piekieł pilnuje obu wrót i nikogo nie przepuszcza. Na koniec przychodzi sam Czart: szarżuje, zostawia lawę i budzi też wystygłą. Na wzgórze lawa nie wpłynie.|Страж адских врат стережёт обе створки и никого не пускает. В конце является сам Чёрт: мчится, оставляя лаву, и будит остывшую. На холм лава не течёт.
boss.s14|Strážca močiara ťahá do kalu každého, kto šliapne mimo chodníka. Posledný je Vodník: dvíha hladinu mlák aj pod tvojimi nohami. Kto stojí dlho v hlbokej vode, topí sa; lávky a kopce ostanú suché.|Der Hüter des Moors zieht jeden in den Schlamm, der vom Pfad abkommt. Zuletzt kommt der Wassermann: Er hebt die Tümpel, auch unter deinen Füßen. Wer zu lange im Tiefen steht, ertrinkt; Stege und Hügel bleiben trocken.|Strażnik bagien wciąga w muł każdego, kto zboczy ze ścieżki. Ostatni jest Wodnik: podnosi kałuże, także pod twoimi nogami. Kto długo stoi w głębi, tonie; kładki i wzgórza zostają suche.|Страж топи тянет в ил всякого, кто сойдёт с тропы. Последним приходит Водяной: поднимает лужи даже под твоими ногами. Кто долго стоит в глубине — тонет; мостки и холмы остаются сухими.
boss.s15|Zvonár zo zvonice, ktorého zvon otriasa zemou a bije do všetkého naokolo.|Der Glöckner vom Turm, dessen Geläut die Erde erschüttert und alles ringsum trifft.|Dzwonnik z wieży, którego dzwon wstrząsa ziemią i razi wszystko wokół.|Звонарь с колокольни, чей звон сотрясает землю и бьёт всё вокруг.
boss.s16|Duch Sklenej hory, čo láme svetlo na črepy a odráža každú ranu späť.|Der Geist des Glasbergs bricht Licht zu Scherben und wirft jeden Schlag zurück.|Duch Szklanej Góry łamie światło na odłamki i odbija każdy cios.|Дух Стеклянной горы дробит свет в осколки и возвращает каждый удар.
boss.s17|Duch hmly, čo skrýva nepriateľov v sivej tme a ukáže sa len zblízka.|Ein Nebelgeist, der die Feinde in grauem Dunst verbirgt und sich nur aus der Nähe zeigt.|Duch mgły, który kryje wrogów w szarym mroku i ukazuje się tylko z bliska.|Дух тумана прячет врагов в серой мгле и показывается лишь вблизи.
boss.s18|Žeravý strážca lávových trhlín, čo do zeme posiela pukliny plné ohňa.|Der glühende Hüter der Lavaspalten reißt Risse voller Feuer in den Boden.|Żarzący się strażnik lawowych szczelin śle w ziemię pęknięcia pełne ognia.|Раскалённый страж лавовых расщелин пускает по земле трещины, полные огня.
boss.s19|Strážca tŕnistého chodníka zarastá cesty; kto sa prederie, krváca.|Der Hüter des Dornenpfads überwuchert die Wege; wer sich durchschlägt, blutet.|Strażnik ciernistej ścieżki zarasta drogi; kto się przedrze, krwawi.|Страж терновой тропы оплетает дороги; кто продерётся, истечёт кровью.
boss.s20|Rytier z Blaníka, čo sa v noci prebúdza a vedie kostlivé vojsko.|Ein Ritter vom Blaník, der nachts erwacht und das Knochenheer anführt.|Rycerz z Blanika, który budzi się nocą i wiedzie kościane wojsko.|Рыцарь из Бланика, что просыпается ночью и ведёт костяное войско.
boss.s21|Pán ozveny, ktorého hlas sa vracia od stien vždy o chvíľu neskôr. Každý výkrik príde dvakrát.|Der Herr des Echos, dessen Stimme von den Wänden später zurückkehrt. Jeder Schrei kommt zweimal.|Pan echa, którego głos wraca od ścian z opóźnieniem. Każdy krzyk przychodzi dwa razy.|Властелин эха, чей голос возвращается от стен чуть позже. Каждый крик приходит дважды.
boss.s22|Vodné knieža dvíha hladinu krok za krokom a tlačí každého späť na breh.|Der Wasserfürst hebt die Flut Schritt für Schritt und drängt alle ans Ufer zurück.|Wodny książę krok po kroku podnosi wodę i spycha wszystkich na brzeg.|Водяной князь шаг за шагом поднимает воду и теснит всех к берегу.
boss.s23|Pán búrok, ktorého blesky udrú tam, kde práve stojíš. Najprv sa ukáže znamenie, potom príde rana.|Der Herr der Stürme, dessen Blitze dort einschlagen, wo du stehst. Erst das Zeichen, dann der Schlag.|Pan burz, którego pioruny biją tam, gdzie stoisz. Najpierw znak, potem cios.|Повелитель бурь, чьи молнии бьют туда, где ты стоишь. Сперва знак, потом удар.
boss.s25|Pán vriedel, ktorého gejzíry vyšľahnú tam, kde práve stojíš. Najprv puká zem, potom príde para a vyhodí ťa.|Der Herr der Geysire, die dort hochschießen, wo du stehst. Erst reißt der Boden, dann schleudert dich der Dampf hinaus.|Pan gejzerów, które tryskają tam, gdzie stoisz. Najpierw pęka ziemia, potem para wyrzuca cię w bok.|Повелитель гейзеров, бьющих там, где ты стоишь. Сперва трескается земля, потом пар отшвыривает тебя.
boss.s26|Lesný pán, ktorého húština rastie okolo hrdinov a pichá ako tŕnie. Kto v nej stojí dlho, zarastá.|Der Herr des Dickichts, dessen Ranken um die Helden wachsen und stechen. Wer lange darin steht, wird überwuchert.|Pan gąszczu, którego zarośla rosną wokół bohaterów i kłują. Kto stoi w nich długo, zarasta.|Хозяин чащи, чьи заросли растут вокруг героев и колются. Кто стоит в них долго, зарастает.
boss.s27|Pán kolesa, ktorého štyri ramená sa točia okolo stredu a zasiahnu každého, kto stojí dosť blízko. Kolovrat sa nezastaví.|Der Herr des Rades, dessen vier Arme um die Mitte kreisen und jeden treffen, der nah genug steht. Das Rad hält nicht an.|Pan koła, którego cztery ramiona krążą wokół środka i dosięgają każdego w pobliżu. Kołowrót nie staje.|Хозяин колеса, чьи четыре руки вращаются вокруг центра и задевают всех поблизости. Коловрат не остановится.
boss.s28|Pán skaly, čo rozštiepi zem pod nohami hrdinov. Najprv sa objaví puklina, potom príde otras.|Der Herr des Felsens spaltet den Boden unter den Helden. Erst ein Riss, dann das Beben.|Pan skały rozłupuje ziemię pod stopami bohaterów. Najpierw rysa, potem wstrząs.|Властелин скалы раскалывает землю под ногами героев. Сперва трещина, потом толчок.
boss.s29|Strážca hory, na ktorú praotec Čech vyviedol svoj ľud. Dolu nezíde: kto ho chce stretnúť, musí cez rieku a pláň až hore.|Der Hüter des Berges, auf den Urvater Čech sein Volk führte. Er kommt nicht herab: Wer ihn treffen will, muss über Fluss und Ebene ganz hinauf.|Strażnik góry, na którą praojciec Czech wyprowadził swój lud. Nie schodzi: kto chce go spotkać, musi przez rzekę i równinę na sam szczyt.|Страж горы, на которую праотец Чех привёл свой народ. Вниз он не сойдёт: чтобы встретить его, перейди реку и равнину и поднимись на вершину.
boss.s24|Pán priepasti, ktorého gravitačné víry ťahajú hrdinov i netvorov do stredu. Každý pád je pomalý, ale neúprosný.|Der Herr des Abgrunds, dessen Schwerkraftwirbel Helden und Monster zur Mitte ziehen. Jeder Sturz ist langsam, aber unerbittlich.|Pan otchłani, którego grawitacyjne wiry ciągną bohaterów i potwory do środka. Upadek jest powolny, lecz nieubłagany.|Повелитель бездны, чьи гравитационные вихри тянут героев и чудищ к центру. Падение медленно, но неумолимо.
boss.m1|Pán jaskýň, čo vidí v tme a počuje každý krok nad sebou.|Der Herr der Höhlen sieht im Dunkeln und hört jeden Schritt über sich.|Pan jaskiń widzi w ciemności i słyszy każdy krok nad sobą.|Хозяин пещер видит во тьме и слышит каждый шаг над собой.
boss.m2|Močiarny kráľ so svojou družinou žiab, vodných vtákov a pijavíc.|Der Sumpfkönig mit seinem Hof aus Fröschen, Wasservögeln und Egeln.|Bagienny król z dworem żab, ptaków wodnych i pijawek.|Болотный царь со свитой из лягушек, водяных птиц и пиявок.
boss.m3|Mamutie knieža z ľadovca. Kto ho porazí spoločne, prežije zimu.|Der Mammutfürst vom Gletscher. Wer ihn gemeinsam besiegt, übersteht den Winter.|Mamuci książę z lodowca. Kto pokona go razem, przetrwa zimę.|Мамонтовый князь с ледника. Кто одолеет его вместе, переживёт зиму.
boss.m4|Kryštálový baník, čo bráni svoje žily a každého votrelca berie ako rudu.|Ein Kristallbergmann, der seine Adern hütet und jeden Eindringling für Erz hält.|Kryształowy górnik broniący swych żył, traktujący intruzów jak rudę.|Кристальный рудокоп бережёт свои жилы и всякого чужака считает рудой.
boss.m5|Vodné knieža z hlbín jazera. Dýcha s pobrežím a vlny sú jeho.|Der Wasserfürst aus der Tiefe des Sees. Er atmet mit dem Ufer, und die Wellen sind sein.|Wodny książę z głębin jeziora. Oddycha z brzegiem, a fale należą do niego.|Водяной князь из глубин озера. Он дышит вместе с берегом, и волны — его.
boss.r1|Pán Navie na tróne z kostí. Padne, až padnú všetky svätyne.|Der Herr von Nawia auf seinem Knochenthron. Er fällt erst, wenn alle Schreine gefallen sind.|Pan Nawii na tronie z kości. Padnie, gdy padną wszystkie kapliczki.|Владыка Нави на костяном троне. Падёт, лишь когда падут все святилища.
boss.r2|Vodca Divokého honu na čiernom koni. Ženie korisť až do konca.|Der Anführer der Wilden Jagd auf schwarzem Ross. Er hetzt seine Beute bis zum Ende.|Wódz Dzikiego Gonu na czarnym koniu. Ściga zdobycz do samego końca.|Вожак Дикой охоты на чёрном коне. Гонит добычу до самого конца.
boss.r4|Pán okov, čo viaže hrdinov reťazou. Kto sa od druha priveľmi vzdiali, je strhnutý späť.|Der Herr der Fesseln kettet die Helden aneinander. Wer sich zu weit entfernt, wird zurückgerissen.|Pan okowów, który skuwa bohaterów łańcuchem. Kto za bardzo oddali się od towarzysza, zostaje szarpnięty z powrotem.|Владыка оков сковывает героев цепью. Кто отойдёт слишком далеко от напарника, того дёрнет назад.
boss.r5|Dažbog, boh slnka, ktorého kruh sa otáča nad bojiskom. Jeho lúč páli každého v dráhe.|Daschbog, der Sonnengott, dessen Rad über dem Schlachtfeld kreist. Sein Strahl verbrennt alles in seiner Bahn.|Dadźbóg, bóg słońca, którego krąg obraca się nad polem bitwy. Jego promień pali każdego na swej drodze.|Даждьбог, бог солнца, чьё колесо вращается над полем боя. Его луч жжёт всякого на пути.
boss.r3|Pán štyroch krížov. Štít padne len vtedy, keď všetky štyri svätyne držia štyria hráči naraz.|Der Herr der Vier Kreuze. Sein Schild fällt nur, wenn vier Spieler alle vier Schreine zugleich halten.|Pan czterech krzyży. Tarcza opada tylko, gdy czterej gracze trzymają naraz wszystkie cztery kapliczki.|Владыка четырёх крестов. Щит спадает, лишь когда четыре игрока держат все четыре святилища разом.
cls.krakonos|Krakonoš|Krakonoš|Karkonosz|Краконош
clsd.krakonos|Pán hôr. Tank: −15 % prijatého poškodenia. Synergia: s liečiteľom (Vedma, Perún) do 80 px ďalších −10 %.|Herr der Berge. Tank: −15 % Schaden. Synergie: mit einem Heiler (Kräuterhexe, Perun) in 80 px weitere −10 %.|Pan gór. Tank: −15 % otrzymanych obrażeń. Synergia: z uzdrowicielem (Wiedźma, Perun) do 80 px dodatkowe −10 %.|Властелин гор. Танк: −15 % урона. Синергия: с целителем (Ведунья, Перун) в 80 px ещё −10 %.
cls.zbojnik|Zbojník|Räuber|Zbójnik|Разбойник
clsd.zbojnik|Rýchly a obratný. +20 % rýchlosť, vyššia šanca na krit.|Schnell und wendig. +20 % Tempo, höhere Krit-Chance.|Szybki i zwinny. +20 % szybkości, większa szansa na kryt.|Быстрый и ловкий. +20 % скорости, выше шанс крита.
cls.perun|Perún|Perun|Perun|Перун
clsd.perun|Hromovládca. Lieči spoluhráčov v dosahu, väčší dosah zberu.|Donnergott. Heilt Verbündete in der Nähe, größerer Sammelradius.|Władca gromów. Leczy bliskich sojuszników, większy zasięg zbierania.|Громовержец. Лечит союзников рядом, больший радиус сбора.
cls.cert|Čert|Teufel|Czart|Чёрт
clsd.cert|Sklené delo. +25 % poškodenia, všetky zásahy pália, ale berie o 20 % viac.|Glaskanone. +25 % Schaden, Treffer brennen, nimmt 20 % mehr.|Szklana armata. +25 % obrażeń, trafienia palą, ale obrywa o 20 % mocniej.|Стеклянная пушка. +25 % урона, удары жгут, но получает на 20 % больше.
cls.bohatyr|Bohatier|Recke|Bohater|Богатырь
clsd.bohatyr|Univerzál. +20 % skúseností z kryštálov.|Alleskönner. +20 % XP aus Kristallen.|Uniwersalny. +20 % doświadczenia z kryształów.|Универсал. +20 % опыта с кристаллов.
cls.vedma|Vedma|Kräuterhexe|Wiedźma|Ведунья
clsd.vedma|Liečiteľka. Regenerácia 1 HP/s, srdiečka padajú častejšie.|Heilerin. 1 HP/s Regeneration, Herzen fallen öfter.|Uzdrowicielka. Regeneracja 1 HP/s, serca wypadają częściej.|Целительница. Регенерация 1 HP/с, сердца выпадают чаще.
cls.hastrman|Hastrman|Wasserkobold|Topielec|Водяник
clsd.hastrman|Vodník. Mláky spomaľujú o 40 %, vo vode je rýchlejší.|Herr der Pfützen. Pfützen bremsen um 40 %, im Wasser schneller.|Pan kałuż. Kałuże spowalniają o 40 %, w wodzie jest szybszy.|Хозяин луж. Лужи замедляют на 40 %, в воде он быстрее.
cls.polednice|Polednica|Mittagsfrau|Południca|Полудница
clsd.polednice|Časom silnie: poškodenie rastie až o +60 %, prvé 2 minúty je slabšia.|Wird stärker: bis +60 % Schaden im Lauf, die ersten 2 Minuten schwach.|Rośnie w siłę: obrażenia do +60 %, przez pierwsze 2 minuty słaba.|Крепнет со временем: урон до +60 %, первые 2 минуты слаба.
cls.golem|Golem|Golem|Golem|Голем
clsd.golem|Pražský kolos. Veľa HP, −10 % poškodenia, päsť viac odhadzuje.|Koloss von Prag. Viele HP, −10 % Schaden, stärkerer Rückstoß.|Praski kolos. Mnóstwo HP, −10 % otrzymanych obrażeń, mocniejsze odrzucanie.|Пражский колосс. Много HP, −10 % урона, сильнее отбрасывает.
cls.rarasek|Rarášok|Rarášek|Raraszek|Рарашек
clsd.rarasek|Šejdír. 15 % úhyb, +30 % mincí, pri zásahu odskočí preč.|Gauner. 15 % Ausweichen, +30 % Münzen, springt bei Treffern weg.|Szelma. 15 % uniku, +30 % monet, po trafieniu odskakuje.|Плут. 15 % уклонения, +30 % монет, при ударе отпрыгивает.
cls.morana|Morana|Morana|Marzanna|Морана
clsd.morana|Zima. Každých 10 s zmrazí okolitých nepriateľov na 2 s.|Winter. Friert alle 10 s nahe Gegner für 2 s ein.|Zima. Co 10 s zamraża pobliskich wrogów na 2 s.|Зима. Каждые 10 с замораживает врагов рядом на 2 с.
cls.baba|Baba Jaga|Baba Jaga|Baba Jaga|Баба-яга
clsd.baba|Privoláva pomocníkov. +1 chalúpka, vlastné zbrane slabšie.|Beschwörerin. +1 Hütte, eigene Waffen schwächer.|Przywołuje pomocników. +1 chatka, własna broń słabsza.|Призывает помощников. +1 избушка, своё оружие слабее.
cls.vodyanoy|Vodyanoy|Vodyanoy|Wodianoj|Водяной царь
clsd.vodyanoy|Vodný duch. Vo vodných zónach chodí bez spomalenia a rýchlejšie, topí okolitých nepriateľov, príboj tlmí odhodenie a vo vode sa lieči.|Wassergeist. Läuft in Wasserzonen ungebremst und schneller, ertränkt nahe Gegner, die Brandung dämpft Rückstoß und im Wasser heilt er.|Duch wód. W wodzie chodzi bez spowolnienia i szybciej, topi pobliskich wrogów, przybój tłumi odrzut, a w wodzie się leczy.|Дух вод. В воде ходит без замедления и быстрее, топит врагов рядом, прибой гасит отбрасывание, а в воде он лечится.
cls.strzyga|Strzyga|Strzyga|Strzyga|Стрыга
clsd.strzyga|Upírsko-netopierí kríženec. Vysáva život, vidí v tme, robí výpad, max HP klesá.|Vampir-Fledermaus-Mischling. Lebensraub, Nachtsicht, Sprint, max. HP sinken.|Wampirzo-nietoperza hybryda. Kradzież życia, widzi w mroku, zryw, maks. HP maleje.|Гибрид вампира и летучей мыши. Вампиризм, ночное зрение, рывок, макс. HP убывает.
cls.licho|Licho|Licho|Licho|Лихо
clsd.licho|Jednooké nešťastie. +25 % šanca na krit a 10 % úhyb, ale srdiečka padajú málokedy.|Einäugiges Unheil. +25 % Krit-Chance und 10 % Ausweichen, aber Herzen fallen selten.|Jednookie nieszczęście. +25 % szansy na kryt i 10 % uniku, ale serca wypadają rzadko.|Одноглазая беда. +25 % шанс крита и 10 % уклонения, но сердца выпадают редко.
cls.utopenec|Utopenec|Ertrunkener|Utopiec|Утопленник
clsd.utopenec|Utopenec z hlbín. Privolá Topíka, malého utopenca, ktorý bojuje po tvojom boku; ak padne, vráti sa o 10 s.|Ein Ertrunkener aus der Tiefe. Ruft Topík, einen kleinen Ertrunkenen, der mit dir kämpft; fällt er, kehrt er nach 10 s zurück.|Utopiec z głębin. Przywołuje Topika, małego utopca walczącego u twego boku; gdy padnie, wraca po 10 s.|Утопленник из глубин. Призывает Топика, маленького утопца, что бьётся рядом; павший, он вернётся через 10 с.
cls.hejkal|Hejkal|Hejkal|Hejkal|Гейкал
clsd.hejkal|Lesné strašidlo. Každých 6 s pritiahne okolitých nepriateľov k sebe; bossov nepritiahne.|Ein Waldschreck. Zieht alle 6 s nahe Gegner zu sich; Bosse nicht.|Leśny straszek. Co 6 s przyciąga pobliskich wrogów; bossów nie.|Лесное страшилище. Каждые 6 с притягивает врагов рядом; боссов не тянет.
cls.sumar|Šumár|Spielmann|Grajek|Скоморох
clsd.sumar|Ľudový muzikant. Vlastná pieseň mu dá +5 % poškodenia a rýchlosť; spoluhráči do 120 px dostanú +10 %. Zbraň: vlna piesne v polkruhu.|Ein Dorffiedler. Sein Lied gibt ihm +5 % Schaden und Tempo, Verbündete in 120 px erhalten +10 %. Waffe: Liedwelle im Halbkreis.|Ludowy grajek. Pieśń daje mu +5 % obrażeń i szybkości; sojusznicy do 120 px dostają +10 %. Broń: fala pieśni w półkręgu.|Народный музыкант. Песня даёт ему +5 % урона и скорости; союзникам в 120 px — +10 %. Оружие: волна песни полукругом.
cls.svarozic|Svarožič|Svarozhich|Swarożyc|Сварожич
clsd.svarozic|Boh kováčov. Každých 8 s udrie do nákovy: kruh 70 px zraní a odhodí všetkých nepriateľov vnútri; −10 % prijatého poškodenia.|Gott der Schmiede. Alle 8 s schlägt er den Amboss: ein 70-px-Ring verletzt und stößt alle Gegner darin zurück; −10 % Schaden.|Bóg kowali. Co 8 s uderza w kowadło: krąg 70 px rani i odrzuca wszystkich wrogów w środku; −10 % otrzymanych obrażeń.|Бог кузнецов. Каждые 8 с бьёт по наковальне: круг 70 px ранит и отбрасывает врагов внутри; −10 % урона по нему.
cls.lesij|Leší|Leschi|Leszy|Леший
clsd.lesij|Lesný lovec. Každé 4 s označí najbližšieho nepriateľa do 220 px; zásahy do označeného (od kohokoľvek) dávajú +30 % poškodenia.|Waldjäger. Markiert alle 4 s den nächsten Feind in 220 px; Treffer auf ihn (von allen) machen +30 % Schaden.|Leśny łowca. Co 4 s znaczy najbliższego wroga do 220 px; ciosy w naznaczonego (od każdego) zadają +30 % obrażeń.|Лесной охотник. Каждые 4 с метит ближайшего врага в 220 px; удары по нему (от любого) дают +30 % урона.
cls.mokos|Mokoš|Mokosch|Mokosz|Мокошь
clsd.mokos|Slovanská bohyňa pradenia. Každých 10 s jej niť zahojí všetkých hrdinov do 150 px o 4 % max. života (aj ju samu).|Slawische Göttin des Spinnens. Alle 10 s heilt ihr Faden alle Helden in 150 px um 4 % max. HP (auch sie selbst).|Słowiańska bogini przędzenia. Co 10 s jej nić leczy wszystkich bohaterów do 150 px o 4 % maks. HP (ją też).|Славянская богиня прядения. Каждые 10 с её нить лечит всех героев в 150 px на 4 % макс. HP (и её саму).
cls.jezibaba|Ježibaba|Waldhexe|Jędza|Ягишна
clsd.jezibaba|Lesná čarodejnica. Každých 10 s uvarí elixír: jedovatý kruh 40 px pod najbližším nepriateľom do 240 px drží 4 s a zraňuje každú pol sekundu.|Waldhexe. Braut alle 10 s: ein 40-px-Giftkreis unter dem nächsten Feind in 240 px hält 4 s und verletzt jede halbe Sekunde.|Leśna czarownica. Co 10 s warzy wywar: trujący krąg 40 px pod najbliższym wrogiem do 240 px trwa 4 s i rani co pół sekundy.|Лесная колдунья. Каждые 10 с варит зелье: ядовитый круг 40 px под ближайшим врагом в 240 px держится 4 с и ранит каждые полсекунды.
comp.domovoj|Domovoj|Domovoj|Domowik|Домовой
compd.domovoj|+6 % max HP. Stráži dom.|+6 % max. HP. Hütet das Haus.|+6 % maks. HP. Pilnuje domu.|+6 % макс. HP. Хранит дом.
comp.cerna_kocka|Čierna mačka|Schwarze Katze|Czarny kot|Чёрная кошка
compd.cerna_kocka|+10 % mincí zo zberu.|+10 % Münzen beim Aufsammeln.|+10 % zbieranych monet.|+10 % подбираемых монет.
comp.bludicka|Bludička|Irrlicht|Błędny ognik|Блуждающий огонёк
compd.bludicka|+15 % dosah zberu.|+15 % Sammelradius.|+15 % zasięgu zbierania.|+15 % радиуса сбора.
dun.s1|Lúka|Wiese|Łąka|Луг
dun.s2|Krypta|Gruft|Krypta|Склеп
dun.s3|Sopka|Vulkan|Wulkan|Вулкан
dun.s4|Čierny les|Schwarzer Wald|Czarny las|Чёрный лес
dun.s5|Hradisko|Wallburg|Grodzisko|Городище
dun.s6|Žitné lány|Roggenfelder|Łany żyta|Ржаные поля
dun.s7|Búrlivá hora|Donnergipfel|Góra burz|Грозовая гора
dun.s8|Zabudnutý cintorín|Vergessener Friedhof|Zapomniany cmentarz|Забытое кладбище
dun.s9|Šumavské hrebene|Šumava-Grate|Granie Szumawy|Гребни Шумавы
dun.s10|Rašelinisko|Torfmoor|Torfowisko|Торфяник
dun.s11|Kostnica Sedlec|Beinhaus Sedlec|Kostnica w Sedlcu|Седлецкая костница
dun.s12|Krakonošova fujavica|Krakonoš' Schneesturm|Zamieć Karkonosza|Метель Краконоша
dun.s13|Houska|Höllentor Houska|Houska|Гоуска
dun.s14|Lysá bažina|Kahles Moor|Łyse bagno|Лысая топь
dun.s15|Zvonica|Glockenturm|Dzwonnica|Колокольня
dun.s16|Sklená hora|Glasberg|Szklana Góra|Стеклянная гора
dun.s17|Hmlisté údolie|Nebeltal|Mglista dolina|Туманная долина
dun.s18|Lávové pukliny|Lavaspalten|Lawowe szczeliny|Лавовые трещины
dun.s19|Tŕnistý chodník|Dornenpfad|Ciernista ścieżka|Терновая тропа
dun.s20|Nočný Blaník|Blaník bei Nacht|Nocny Blanik|Ночной Бланик
dun.s21|Ozvenná jaskyňa|Echohöhle|Jaskinia echa|Пещера эха
dun.s22|Záplavy|Steigende Flut|Powódź|Половодье
dun.s23|Blesková step|Blitzsteppe|Step piorunów|Степь молний
dun.s24|Závratná priepasť|Schwindelabgrund|Zawrotna otchłań|Шаткая бездна
dun.s25|Vriedelné údolie|Geysirtal|Dolina gejzerów|Долина гейзеров
dun.s26|Hustý háj|Dickichthain|Gęsty gaj|Густая роща
dun.s27|Kolovratova dráha|Spinnradbahn|Tor kołowrotu|Путь коловрата
dun.s28|Rozštiepená skala|Gespaltener Fels|Rozłupana skała|Расколотый утёс
dun.s29|Říp|Berg Říp|Góra Říp|Гора Ржип
dun.m1|Jaskyňa|Höhle|Jaskinia|Пещера
dun.m2|Močiar|Sumpf|Bagno|Болото
dun.m3|Ľadovec|Gletscher|Lodowiec|Ледник
dun.m4|Baňa|Mine|Kopalnia|Рудник
dun.r1|Navia|Nawia|Nawia|Навь
dun.m5|Rusalčie jazero|Rusalka-See|Jezioro Rusałek|Русалочье озеро
dun.r2|Divoký hon|Wilde Jagd|Dziki Gon|Дикая охота
dun.r3|Štyri kríže|Vier Kreuze|Cztery krzyże|Четыре креста
dun.r4|Moranine okovy|Moranas Fesseln|Okowy Marzanny|Оковы Мораны
dun.r5|Dažbogov kruh|Daschbogs Rad|Krąg Dadźboga|Колесо Даждьбога
elite.shield|Štít z ľadovej hmly pohltí prvú štvrtinu jej života. Kým drží, svieti okolo nej modrý kruh.|Ein Frostschleier schluckt das erste Viertel ihres Lebens. Solange er hält, leuchtet ein blauer Ring.|Tarcza z lodowej mgły pochłania pierwszą ćwiartkę jej życia. Póki trwa, świeci wokół niebieski krąg.|Щит из ледяного тумана поглощает первую четверть её жизни. Пока он держится, вокруг горит синее кольцо.
elite.summon|Každých sedem sekúnd privolá po stranách dvoch pomocníkov. Naraz ich žije najviac šesť.|Alle sieben Sekunden ruft sie zwei Helfer an ihre Seite. Höchstens sechs zugleich.|Co siedem sekund przywołuje dwóch pomocników po bokach. Naraz żyje ich najwyżej sześciu.|Каждые семь секунд зовёт по бокам двух помощников. Одновременно не больше шести.
elite.enrage|Pod tretinou života zúri: beží o tretinu rýchlejšie a bije silnejšie.|Unter einem Drittel Leben rast sie: schneller und härter.|Poniżej jednej trzeciej życia wpada w szał: szybsza i silniejsza.|Ниже трети жизни приходит в ярость: быстрее и бьёт сильнее.
elite.teleport|Každých deväť sekúnd sa presunie na miesto 150 px od teba.|Alle neun Sekunden springt sie an eine Stelle 150 px von dir.|Co dziewięć sekund przenosi się 150 px od ciebie.|Каждые девять секунд переносится в точку в 150 px от тебя.
elite.reflect|Tridsať percent každého zásahu vracia tomu, kto ho zasadil.|Dreißig Prozent jedes Treffers gehen an den Angreifer zurück.|Trzydzieści procent każdego ciosu wraca do napastnika.|Тридцать процентов каждого удара возвращает тому, кто ударил.
elite.pack|Pod polovicou života privolá celú svorku: štyroch pomocníkov naraz.|Unter halbem Leben ruft sie das ganze Rudel: vier Helfer auf einmal.|Poniżej połowy życia wzywa całą watahę: czterech pomocników naraz.|Ниже половины жизни зовёт всю стаю: четырёх помощников разом.
elite.regen|Keď ju tri sekundy nikto nezasiahne, lieči si každú sekundu dve percentá života.|Trifft sie drei Sekunden niemand, heilt sie je Sekunde zwei Prozent.|Gdy przez trzy sekundy nikt jej nie trafi, leczy dwa procent życia na sekundę.|Если три секунды никто не бьёт, лечит по два процента жизни в секунду.
elite.vampire|Pätinu toho, čo ti uberie, si pridá k vlastnému životu.|Ein Fünftel dessen, was sie dir abbeißt, fließt in ihr Leben.|Jedną piątą tego, co ci zabierze, dodaje do własnego życia.|Пятую часть отнятого у тебя добавляет к своей жизни.
elite.splitter|Keď padne, rozpadne sa na dva roje, každý so štvrtinou síl.|Fällt sie, zerfällt sie in zwei Schwärme mit je einem Viertel Kraft.|Gdy padnie, rozpada się na dwa roje, każdy z ćwiercią sił.|Упав, распадается на два роя, каждый с четвертью сил.
elite.plague|Po páde zanechá morovú mláku: štyri sekundy jedu pre každého, kto v nej stojí.|Beim Fall bleibt eine Pestlache: vier Sekunden Gift für jeden darin.|Padając, zostawia zarazę: cztery sekundy trucizny dla stojących w kałuży.|Упав, оставляет чумную лужу: четыре секунды яда для стоящих в ней.
elite.pull|Každých šesť sekúnd ťa hákom pritiahne o kus bližšie.|Alle sechs Sekunden hakt sie dich ein Stück näher.|Co sześć sekund hakiem przyciąga cię bliżej.|Каждые шесть секунд крюком подтягивает тебя ближе.
elite.stun|Každých sedem sekúnd udrie hromom do okolia. Zasiahnutý pol sekundy stojí.|Alle sieben Sekunden schlägt ein Donner ringsum ein. Wer getroffen wird, steht eine halbe Sekunde.|Co siedem sekund razi gromem wokół. Trafiony stoi pół sekundy.|Каждые семь секунд бьёт громом вокруг. Задетый замирает на полсекунды.
elite.haste|Má o štvrtinu menej života, ale beží o polovicu rýchlejšie.|Ein Viertel weniger Leben, aber halb so schnell dazu.|Ma o ćwierć mniej życia, ale biega o połowę szybciej.|На четверть меньше жизни, зато в полтора раза быстрее.
elite.armour|Kým má viac než polovicu života, berie polovičné rany.|Solange sie über halbes Leben hat, nimmt sie halben Schaden.|Póki ma ponad połowę życia, otrzymuje połowę obrażeń.|Пока жизни больше половины, получает половину урона.
elite.bounty|Za padlú elitu je trikrát viac skúseností. Na tvoje kryštály má spadeno.|Dreifache XP, wenn sie fällt. Sie schielt auf deine Kristalle.|Za powaloną elitę trzy razy więcej doświadczenia. Ma chrapkę na twoje kryształy.|За павшую — втрое больше опыта. Она зарится на твои кристаллы.
elite.dash|Každých šesť sekúnd sa na pol sekundy rozbehne na teba trikrát rýchlejšie.|Alle sechs Sekunden stürmt sie eine halbe Sekunde dreimal so schnell auf dich.|Co sześć sekund przez pół sekundy szarżuje trzy razy szybciej.|Каждые шесть секунд полсекунды несётся на тебя втрое быстрее.
elite.guard|Ak má okolo seba dve a viac príšer, berie polovičné zásahy.|Mit zwei oder mehr Monstern um sich nimmt sie halben Schaden.|Mając wokół co najmniej dwa potwory, otrzymuje połowę obrażeń.|Если рядом два чудища и больше, получает половину урона.
elite.healer|Lieči každú príšeru do 120 px o jedno percento života za sekundu.|Heilt alle Monster in 120 px um ein Prozent Leben je Sekunde.|Leczy każdego potwora w promieniu 120 px o jeden procent życia na sekundę.|Лечит всех чудищ в 120 px на один процент жизни в секунду.
elite.rage|Každý zásah ju zrýchli o štyri percentá, najviac o šesťdesiat.|Jeder Treffer macht sie vier Prozent schneller, höchstens sechzig.|Każde trafienie przyspiesza ją o cztery procent, najwyżej o sześćdziesiąt.|Каждый удар ускоряет её на четыре процента, до шестидесяти.
elite.ghost|Každý tretí zásah ňou prejde.|Jeder dritte Treffer geht durch sie hindurch.|Co trzeci cios przez nią przenika.|Каждый третий удар проходит сквозь неё.
elite.thorn|Kto stojí blízko, dostáva každú pol sekundu bodec.|Wer nah steht, bekommt jede halbe Sekunde einen Dornstich.|Kto stoi blisko, co pół sekundy dostaje kolcem.|Кто стоит рядом, каждые полсекунды получает укол шипом.
elite.spitter|Každé štyri sekundy vychrlí okolo seba šesť pľuvancov.|Alle vier Sekunden spuckt sie sechs Klumpen ringsum.|Co cztery sekundy pluje wokół sześcioma glutami.|Каждые четыре секунды выплёвывает вокруг шесть комков.
elite.storm|Každých päť sekúnd privolá blesk na miesto, kde stojíš.|Alle fünf Sekunden ruft sie einen Blitz auf deinen Standort.|Co pięć sekund ściąga piorun tam, gdzie stoisz.|Каждые пять секунд вызывает молнию туда, где ты стоишь.
elite.frost|Každých šesť sekúnd zmrazí zem pod tebou na tri sekundy a spomalí ťa na polovicu.|Alle sechs Sekunden vereist sie drei Sekunden den Boden unter dir: halbes Tempo.|Co sześć sekund na trzy sekundy zamraża ziemię pod tobą i spowalnia o połowę.|Каждые шесть секунд на три секунды морозит землю под тобой: скорость вдвое ниже.
EVENT_LORE.storm|Perúnova búrka|Peruns Sturm|Burza Peruna|Буря Перуна
EVENT_LOREl.storm|Perún metá blesky. Najprv sa na zemi ukáže kruh, potom udrie. Príšery zasiahne tvrdšie než teba.|Perun schleudert Blitze. Erst zeigt sich ein Kreis am Boden, dann schlägt es ein. Monster trifft es härter als dich.|Perun ciska piorunami. Najpierw na ziemi pojawia się krąg, potem uderza. Potwory rani mocniej niż ciebie.|Перун мечет молнии. Сперва на земле виден круг, потом удар. Чудищ бьёт сильнее, чем тебя.
EVENT_LORE.rocks|Padajúce kamene|Steinschlag|Spadające głazy|Камнепад
EVENT_LOREl.rocks|Pod zemou sa sype strop. Kruh ukáže, kam kameň dopadne.|Unter der Erde bröckelt die Decke. Ein Kreis zeigt, wo der Fels landet.|Pod ziemią sypie się strop. Krąg pokazuje, gdzie spadnie głaz.|Под землёй сыплется свод. Круг покажет, куда упадёт камень.
EVENT_LORE.hunt|Divoký hon|Wilde Jagd|Dziki Gon|Дикая охота
EVENT_LOREl.hunt|Prízrační jazdci sa ženú v pruhoch cez kraj. Pruh sa ukáže vopred.|Geisterreiter jagen in Bahnen übers Land. Jede Bahn zeigt sich vorher.|Widmowi jeźdźcy pędzą pasami przez krainę. Pas widać z wyprzedzeniem.|Призрачные всадники несутся полосами по краю. Полоса видна заранее.
EVENT_LORE.moon|Krvavý mesiac|Blutmond|Krwawy księżyc|Кровавая луна
EVENT_LOREl.moon|Príšery sú o pätinu rýchlejšie, ale ich kryštály majú o polovicu viac.|Monster sind ein Fünftel schneller, ihre Kristalle aber die Hälfte mehr wert.|Potwory są o jedną piątą szybsze, ale ich kryształy dają o połowę więcej.|Чудища на пятую часть быстрее, но их кристаллы дают в полтора раза больше.
EVENT_LORE.fog|Hmla|Nebel|Mgła|Туман
EVENT_LOREl.fog|Nevidno ďaleko. Vzdialené príšery v hmle nestrieľajú.|Die Sicht ist kurz. Ferne Monster schießen im Nebel nicht.|Widać niedaleko. Odległe potwory we mgle nie strzelają.|Далеко не видно. Дальние чудища в тумане не стреляют.
EVENT_LORE.star|Padajúce hviezdy|Stern­schnuppen|Spadające gwiazdy|Падающие звёзды
EVENT_LOREl.star|Z neba spadne hviezda. Kto pri nej chvíľu postojí, získa zdravie a skúsenosti.|Ein Stern fällt vom Himmel. Wer kurz bei ihm steht, erhält Leben und XP.|Z nieba spada gwiazda. Kto chwilę przy niej postoi, zyska zdrowie i doświadczenie.|С неба падает звезда. Постой возле неё — получишь здоровье и опыт.
LAND_LORE.hill|Kopec|Hügel|Wzgórze|Холм
LAND_LOREl.hill|Z kopca dostrelíš o 25 % ďalej a nepriateľa pod sebou udrieš silnejšie. Do kopca sa ide pomaly.|Vom Hügel schießt du 25 % weiter und triffst Feinde darunter härter. Bergauf geht es langsam.|Ze wzgórza strzelasz o 25 % dalej i mocniej bijesz wrogów niżej. Pod górę idzie się wolno.|С холма стреляешь на 25 % дальше и бьёшь нижних сильнее. В гору идти медленно.
LAND_LORE.hollow|Úvoz|Hohlweg|Wąwóz|Лощина
LAND_LOREl.hollow|Nízko položená zem. Kto stojí vyššie, udrie do úvozu silnejšie a cesta von vedie do kopca.|Tiefes Gelände. Wer höher steht, trifft härter hinein, und hinaus geht es bergauf.|Niski teren. Kto stoi wyżej, mocniej bije w dół, a wyjście prowadzi pod górę.|Низина. Кто стоит выше, бьёт сюда сильнее, а выход идёт в гору.
LAND_LORE.water|Voda|Wasser|Woda|Вода
LAND_LOREl.water|Mláka spomaľuje hrdinu i príšery. Kto v nej stojí dlhšie než 2 s, topí sa. Blesk vo vode bolí príšery viac.|Ein Tümpel bremst Helden und Monster. Wer länger als 2 s darin steht, ertrinkt. Blitze tun Monstern im Wasser mehr weh.|Kałuża spowalnia bohatera i potwory. Kto stoi w niej ponad 2 s, tonie. Piorun w wodzie boli potwory bardziej.|Лужа замедляет героя и чудищ. Кто стоит в ней дольше 2 с, тонет. Молния в воде ранит чудищ сильнее.
LAND_LORE.lava|Láva|Lava|Lawa|Лава
LAND_LOREl.lava|Páli hrdinu i príšery a brnenie proti nej nepomôže. Z príšery v horúcej láve dlho nič nezostane.|Sie verbrennt Helden und Monster, keine Rüstung hilft. In heißer Lava hält kein Monster lange durch.|Pali bohatera i potwory, a pancerz nie pomaga. Potwór w gorącej lawie długo nie pociągnie.|Жжёт героя и чудищ, и броня не спасает. В горячей лаве чудище долго не протянет.
LAND_LORE.ice|Ľad|Eis|Lód|Лёд
LAND_LOREl.ice|Po ľade sa ide pomaly a po 1,5 s prídu omrzliny. Rany zblízka na ňom bolia viac.|Auf Eis läuft es sich langsam, nach 1,5 s kommen Erfrierungen. Nahkampftreffer tun mehr weh.|Po lodzie idzie się wolno, a po 1,5 s przychodzą odmrożenia. Ciosy z bliska bolą bardziej.|По льду идти медленно, а через 1,5 с начинается обморожение. Удары вблизи на нём больнее.
LAND_LORE.bog|Močiar|Sumpf|Bagno|Болото
LAND_LOREl.bog|Husté blato, čo drží za nohy. Spomaľuje viac než ktorákoľvek voda a po sekunde ťa otrávi.|Dicker Schlamm, der die Füße festhält. Kein Wasser bremst so stark, und nach einer Sekunde vergiftet er dich.|Gęste błoto trzyma za nogi. Żadna woda nie spowalnia tak mocno, a po sekundzie cię zatruwa.|Густая грязь держит за ноги. Никакая вода так не замедляет, а через секунду она отравляет.
LAND_LORE.tar|Decht|Teer|Smoła|Дёготь
LAND_LOREl.tar|Čierna lepkavá mláka. Kto do nej stúpi, sotva sa vlečie a po sekunde sa dusí.|Eine schwarze klebrige Lache. Wer hineintritt, schleppt sich nur noch und erstickt nach einer Sekunde.|Czarna lepka kałuża. Kto w nią wejdzie, ledwo się wlecze i po sekundzie się dusi.|Чёрная липкая лужа. Кто ступит — еле тащится и через секунду задыхается.
LAND_LORE.bones|Kosti|Knochenfeld|Pole kości|Костяное поле
LAND_LOREl.bones|Rozsypané kosti spomaľujú teba, ale príšery ešte viac. Po sekunde ťa začnú driapať kostnaté ruky.|Verstreute Knochen bremsen dich, Monster noch mehr. Nach einer Sekunde krallen Knochenhände nach dir.|Rozsypane kości spowalniają ciebie, a potwory jeszcze bardziej. Po sekundzie drapią cię kościste ręce.|Разбро­санные кости замедляют тебя, а чудищ ещё сильнее. Через секунду тебя царапают костлявые руки.
LAND_LORE.bridge|Lávka|Steg|Kładka|Мостки
LAND_LOREl.bridge|Dosky cez širokú vodu. Po lávke prejdeš suchou nohou a blesk tu nemá výhodu.|Bretter über breites Wasser. Du bleibst trocken, und Blitze haben hier keinen Bonus.|Deski nad szeroką wodą. Przejdziesz suchą stopą, a piorun nie ma tu premii.|Доски над широкой водой. Пройдёшь посуху, и молния тут без бонуса.
LAND_LORE.wood|Les|Wald|Las|Лес
LAND_LOREl.wood|Stromy zastavia strely príšer, ale brzdia ťa. Po niekoľkých ranách strom padne.|Bäume stoppen Monsterschüsse, bremsen dich aber. Ein paar Treffer fällen einen Baum.|Drzewa zatrzymują pociski potworów, ale spowalniają. Kilka ciosów powala drzewo.|Деревья останав­ливают выстрелы чудищ, но тормозят тебя. Несколько ударов валят дерево.
LAND_LORE.skulls|Hromada lebiek|Schädelhaufen|Stos czaszek|Груда черепов
LAND_LOREl.skulls|Kryje pred strelami a brzdí v chôdzi. Po dosť ranách sa celá rozsype.|Er deckt vor Schüssen und bremst den Schritt. Genug Treffer bringen ihn zum Einsturz.|Chroni przed pociskami i spowalnia. Po wielu ciosach cały się rozsypuje.|Укрывает от выстрелов и замедляет. От многих ударов рассыпается целиком.
LAND_LORE.spring|Prameň|Quelle|Źródło|Родник
LAND_LOREl.spring|Živá voda lieči toho, kto v nej stojí, ale len do polovice zdravia.|Lebenswasser heilt, wer darin steht, aber nur bis zur Hälfte.|Żywa woda leczy stojącego w niej, ale tylko do połowy zdrowia.|Живая вода лечит стоящего в ней, но лишь до половины здоровья.
LAND_LORE.circle|Kamenný kruh|Steinkreis|Kamienny krąg|Круг камней
LAND_LOREl.circle|Staré kamene dávajú silu: v kruhu spôsobuješ o 20 % väčšie poškodenie.|Alte Steine leihen Kraft: im Kreis machst du 20 % mehr Schaden.|Stare kamienie dają siłę: w kręgu zadajesz o 20 % więcej obrażeń.|Древние камни дают силу: в круге урон на 20 % больше.
LAND_LORE.ring|Hubový kruh|Hexenring|Czarci krąg|Ведьмин круг
LAND_LOREl.ring|Kruh húb, kde tancujú víly. Kryštály zozbierané vnútri dajú o 30 % viac skúseností.|Ein Pilzring, in dem Feen tanzen. Darin gesammelte Kristalle geben 30 % mehr XP.|Krąg grzybów, gdzie tańczą wiły. Kryształy zebrane w środku dają 30 % więcej doświadczenia.|Круг грибов, где пляшут феи. Кристаллы, взятые внутри, дают на 30 % больше опыта.
LAND_LORE.holy|Svätá pôda|Geweihter Boden|Święta ziemia|Святая земля
LAND_LOREl.holy|Posvätené miesto páli nemŕtvych, čo naň vstúpia.|Geweihte Erde verbrennt Untote, die sie betreten.|Poświęcone miejsce pali nieumarłych, którzy na nie wejdą.|Освящённое место жжёт нежить, ступившую на него.
LAND_LORE.road|Cesta|Weg|Droga|Дорога
LAND_LOREl.road|Vyšliapaná cesta: hrdina po nej ide o 20 % rýchlejšie.|Ein ausgetretener Weg: Helden laufen darauf 20 % schneller.|Wydeptana droga: bohater idzie nią o 20 % szybciej.|Протоп­танная дорога: герой идёт по ней на 20 % быстрее.
pas.srdce|Srdce|Herz|Serce|Сердце
pasd.srdce|+12 % max HP|+12 % max. HP|+12 % maks. HP|+12 % макс. HP
pas.boty|Topánky|Stiefel|Buty|Сапоги
pasd.boty|+6 % rýchlosť|+6 % Tempo|+6 % szybkości|+6 % скорости
pas.sila|Sila|Macht|Siła|Мощь
pasd.sila|+10 % poškodenia|+10 % Schaden|+10 % obrażeń|+10 % урона
pas.spech|Zhon|Eile|Pośpiech|Спешка
pasd.spech|−6 % čakanie zbraní|−6 % Waffen-Abklingzeit|−6 % odnowienia broni|−6 % перезарядка
pas.magnet|Magnet|Magnet|Magnes|Магнит
pasd.magnet|+25 % dosah zberu|+25 % Sammelradius|+25 % zasięgu zbierania|+25 % радиуса сбора
pas.moudrost|Múdrosť|Weisheit|Mądrość|Мудрость
pasd.moudrost|+10 % skúseností|+10 % XP|+10 % doświadczenia|+10 % опыта
pas.rytina|Zbroj|Panzer|Pancerz|Панцирь
pasd.rytina|−6 % prijatého poškodenia|−6 % erlittener Schaden|−6 % otrzymanych obrażeń|−6 % получаемого урона
pas.klic|Kľúč|Schlüssel|Klucz|Ключ
pasd.klic|+8 % zlata|+8 % Gold|+8 % złota|+8 % золота
pas.plast|Plášť|Mantel|Płaszcz|Плащ
pasd.plast|+3 % šanca na úhyb|+3 % Ausweichchance|+3 % szansy na unik|+3 % шанс уклонения
pas.jitr|Ostrosť|Schneide|Ostrość|Заточка
pasd.jitr|+4 % šanca na kritický zásah|+4 % Krit-Chance|+4 % szansy na kryt|+4 % шанс крита
skin.zlaty|Zlatý|Golden|Złoty|Золотой
skind.zlaty|Zlatá tunika. Kúpiš za 400 mincí.|Goldene Tunika. Kostet 400 Münzen.|Złota tunika. Kupisz za 400 monet.|Золотая туника. Цена 400 монет.
skin.mesicni|Mesačný|Mond|Księżycowy|Лунный
skind.mesicni|Mesačná modrá. Odomkne úspech Tisícka.|Mondblau. Durch den Erfolg „Tausend“.|Księżycowy błękit. Odblokuje osiągnięcie Tysiąc.|Лунная синева. За достижение «Тысяча».
skin.ohnivy|Ohnivý|Feurig|Ognisty|Огненный
skind.ohnivy|Ohnivá oranžová. Odomkne úspech Vývoj.|Feuerorange. Durch den Erfolg „Evolution“.|Ognisty pomarańcz. Odblokuje osiągnięcie Ewolucja.|Огненно-оранжевый. За достижение «Эволюция».
skin.lesni|Lesný|Wald|Leśny|Лесной
skind.lesni|Lesná zelená. Odomkne úspech Pútnik.|Waldgrün. Durch den Erfolg „Pilger“.|Leśna zieleń. Odblokuje osiągnięcie Pielgrzym.|Лесная зелень. За достижение «Странник».
w.hul|Palica|Stab|Kij|Палка
wd.hul|Rotujúca palica okolo teba.|Ein Stab, der um dich wirbelt.|Kij wirujący wokół ciebie.|Палка, крутящаяся вокруг тебя.
w.valaska|Valaška|Beil|Ciupaga|Валашка
wd.valaska|Hádže valašky na najbližších nepriateľov.|Wirft Beile auf die nächsten Gegner.|Rzuca ciupagami w najbliższych wrogów.|Бросает топорики в ближайших врагов.
w.blesk|Blesk|Blitz|Piorun|Молния
wd.blesk|Reťazový blesk skáče medzi nepriateľmi.|Ein Kettenblitz springt zwischen Gegnern.|Łańcuch piorunów skacze między wrogami.|Цепная молния скачет между врагами.
w.peklo|Pekelná bomba|Höllenbombe|Piekielna bomba|Адская бомба
wd.peklo|Bomba vybuchne a podpáli.|Eine Bombe, die explodiert und entzündet.|Bomba wybucha i podpala.|Бомба взрывается и поджигает.
w.kyj|Kyjak|Keule|Maczuga|Дубина
wd.kyj|Úder do okolia odhodí nepriateľov.|Eine Druckwelle, die Gegner zurückwirft.|Fala uderzeniowa odrzuca wrogów.|Ударная волна отбрасывает врагов.
w.jed|Jedový oblak|Giftwolke|Trująca chmura|Ядовитое облако
wd.jed|Oblak jedu zostáva na zemi.|Eine Giftwolke bleibt am Boden.|Chmura trucizny zostaje na ziemi.|Облако яда остаётся на земле.
w.louze|Vodná mláka|Pfütze|Kałuża|Лужа
wd.louze|Mláka spomaľuje nepriateľov.|Eine Pfütze, die Gegner bremst.|Kałuża spowalnia wrogów.|Лужа замедляет врагов.
w.poledne|Poludňajší kruh|Mittagsring|Południowy krąg|Полуденный круг
wd.poledne|Pálivý kruh okolo teba.|Ein sengender Ring um dich.|Palący krąg wokół ciebie.|Палящий круг вокруг тебя.
w.pest|Kamenná päsť|Steinfaust|Kamienna pięść|Каменный кулак
wd.pest|Ťažký úder, čo odhadzuje.|Ein schwerer Hieb, der Gegner wegschleudert.|Ciężki cios, który odrzuca wrogów.|Тяжёлый удар, отбрасывающий врагов.
w.cepice|Čarovná čiapka|Zaubermütze|Czarodziejska czapka|Волшебная шапка
wd.cepice|Čiapka letí a vracia sa.|Eine Mütze, die fliegt und zurückkehrt.|Czapka leci i wraca.|Шапка летит и возвращается.
w.led|Ľadová triešť|Eissplitter|Lodowe odłamki|Ледяные осколки
wd.led|Črepy ľadu spomaľujú.|Eissplitter, die verlangsamen.|Odłamki lodu spowalniają.|Осколки льда замедляют.
w.chaloupka|Chalúpka|Hütte|Chatka|Избушка
wd.chaloupka|Chalúpka na kuracích nôžkach strieľa na nepriateľov.|Eine Hütte auf Hühnerbeinen, die auf Gegner schießt.|Chatka na kurzej nóżce strzela do wrogów.|Избушка на курьих ножках стреляет по врагам.
w.kosa|Kosa|Sense|Kosa|Коса
wd.kosa|Seknutie v polkruhu pred tebou odhodí nepriateľov.|Ein Halbkreishieb vor dir, der Gegner zurückwirft.|Zamach w półkręgu przed tobą odrzuca wrogów.|Взмах полукругом перед тобой отбрасывает врагов.
w.luk|Luk|Bogen|Łuk|Лук
wd.luk|Šíp preletí až troch nepriateľov.|Ein Pfeil, der bis zu drei Gegner durchbohrt.|Strzała przebija do trzech wrogów.|Стрела пробивает до трёх врагов.
w.duch|Duch|Geist|Duch|Дух
wd.duch|Ohnivé duše, čo prenasledujú najbližších nepriateľov.|Geisterlichter, die die nächsten Gegner verfolgen.|Ogniste duszki ścigające najbliższych wrogów.|Огненные духи, преследующие ближайших врагов.
w.kopi|Kopija|Speer|Włócznia|Копьё
wd.kopi|Dlhá kopija prepichne celý rad nepriateľov.|Ein langer Speer, der alles in einer Linie durchstößt.|Długa włócznia przebija cały szereg wrogów.|Длинное копьё пронзает весь ряд врагов.
w.zvon|Zvon|Glocke|Dzwon|Колокол
wd.zvon|Zazvonenie zmrazí nepriateľov v okolí.|Ein Glockenschlag lässt nahe Gegner erstarren.|Bicie dzwonu zamraża pobliskich wrogów.|Удар колокола замораживает врагов вокруг.
w.prak|Prak|Schleuder|Proca|Праща
wd.prak|Tri kamene letia na najbližších nepriateľov.|Drei Steine fliegen auf die nächsten Gegner.|Trzy kamienie lecą w najbliższych wrogów.|Три камня летят в ближайших врагов.
w.boure|Búrka|Sturmflut|Nawałnica|Буря
wd.boure|Vodné gule spomaľujú zasiahnutých.|Wasserkugeln, die Getroffene bremsen.|Kule wody spowalniają trafionych.|Водяные шары замедляют задетых.
w.krvavylist|Krvavý list|Blutblatt|Krwawy liść|Кровавый лист
wd.krvavylist|Krvavý list pri zásahu lieči.|Das Blutblatt heilt beim Treffen.|Krwawy liść leczy przy trafieniu.|Кровавый лист лечит при попадании.
w.h_sword|Seknutie|Schwerthieb|Cięcie|Рубка
wd.h_sword|Rýchly sek mečom v polkruhu pred tebou.|Schneller Schwerthieb im Halbkreis vor dir.|Szybkie cięcie mieczem w półkręgu przed tobą.|Быстрый взмах мечом полукругом перед тобой.
w.h_dagger|Bodnutie|Dolchstich|Pchnięcie|Укол
wd.h_dagger|Veľmi rýchle bodanie zblízka, slabé údery.|Sehr schnelle Nahstiche, leichte Treffer.|Bardzo szybkie dźgnięcia z bliska, słabe ciosy.|Очень быстрые уколы вблизи, удары слабые.
w.h_axe|Úder sekerou|Axthieb|Cios toporem|Удар топором
wd.h_axe|Pomalý, ale ťažký sek, odhadzuje.|Langsamer, schwerer Hieb mit Rückstoß.|Wolny, ciężki cios, który odrzuca.|Медленный тяжёлый удар, отбрасывает.
w.h_hammer|Rana kladivom|Hammerschlag|Uderzenie młotem|Удар молотом
wd.h_hammer|Dopad kladiva okolo teba silno odhadzuje.|Ein Schlag ringsum, der Gegner wegschleudert.|Uderzenie wokół ciebie mocno odrzuca wrogów.|Удар вокруг тебя далеко отшвыривает врагов.
w.h_mace|Rana buzogáňom|Kolbenschlag|Cios buławą|Удар булавой
wd.h_mace|Úder okolo teba, krátko omráči.|Schlag ringsum, der kurz betäubt.|Cios wokół ciebie, na krótko ogłusza.|Удар вокруг тебя, ненадолго оглушает.
w.h_spear|Bodnutie kopijou|Speerstoß|Pchnięcie włócznią|Выпад копьём
wd.h_spear|Krátky výpad prepichne celý rad nepriateľov.|Kurzer Stoß, der eine ganze Reihe durchbohrt.|Krótki wypad przebija cały szereg wrogów.|Короткий выпад пронзает целый ряд.
w.h_staff|Magický šíp|Zaubergeschoss|Magiczny pocisk|Волшебный заряд
wd.h_staff|Pomalá čarovná strela, trochu spomalí.|Ein Zaubergeschoss, das etwas verlangsamt.|Czarodziejski pocisk, który trochę spowalnia.|Волшебный заряд, чуть замедляет.
w.h_wand|Iskry|Funken|Iskry|Искры
wd.h_wand|Dve iskry, čo samy hľadajú cieľ.|Zwei Funken, die ihr Ziel selbst suchen.|Dwie iskry, które same szukają celu.|Две искры, сами ищущие цель.
w.h_scythe|Žatva|Ernte|Żniwa|Жатва
wd.h_scythe|Široké seknutie s veľkým dosahom.|Weiter Schwung mit großer Reichweite.|Szeroki zamach o dużym zasięgu.|Широкий взмах с большой дальностью.
w.h_club|Rana kyjakom|Knüppelschlag|Cios pałką|Удар дубиной
wd.h_club|Úder okolo teba odhodí nepriateľov.|Schlag ringsum, der Gegner zurückwirft.|Cios wokół ciebie odrzuca wrogów.|Удар вокруг тебя отбрасывает врагов.
w.h_bow|Šíp|Pfeil|Strzała|Стрела
wd.h_bow|Šíp z diaľky preletí dvoma nepriateľmi.|Ein Fernpfeil, der zwei Gegner durchbohrt.|Daleka strzała przebija dwóch wrogów.|Дальняя стрела пробивает двух врагов.
w.h_flail|Švih cepom|Flegelschwung|Zamach cepem|Взмах цепом
wd.h_flail|Cep krúži okolo teba.|Ein Flegel kreist um dich.|Cep krąży wokół ciebie.|Цеп кружит вокруг тебя.
w.h_sabre|Sek šabľou|Säbelhieb|Cięcie szablą|Удар саблей
wd.h_sabre|Rýchle seknutia strednej dĺžky.|Schnelle Hiebe mittlerer Reichweite.|Szybkie cięcia o średnim zasięgu.|Быстрые удары средней дальности.
w.h_halberd|Seknutie halapartňou|Hellebardenhieb|Zamach halabardą|Взмах алебардой
wd.h_halberd|Dlhé seknutie, najväčší dosah zbraní na blízko.|Langer Schwung, die größte Nahkampfreichweite.|Długi zamach, największy zasięg w zwarciu.|Длинный взмах, самая большая дальность ближнего боя.
w.h_gusle|Zvuk gúsľ|Gusle-Weise|Ton gęśli|Напев гуслей
wd.h_gusle|Zvuková vlna skáče medzi tromi nepriateľmi.|Eine Klangwelle springt zwischen drei Gegnern.|Fala dźwięku skacze między trzema wrogami.|Звуковая волна скачет между тремя врагами.
w.h_whip|Bič|Peitschenhieb|Smagnięcie|Удар кнутом
wd.h_whip|Slabé, ale veľmi dlhé šľahnutie.|Schwacher Hieb mit sehr großer Reichweite.|Słabe, ale bardzo długie smagnięcie.|Слабый, но очень длинный хлёст.
w.h_trident|Trojzubec|Dreizack|Trójząb|Трезубец
wd.h_trident|Tri krátke hody na najbližších nepriateľov.|Drei kurze Würfe auf die nächsten Gegner.|Trzy krótkie rzuty w najbliższych wrogów.|Три коротких броска в ближайших врагов.
w.h_pick|Úder perlíkom|Pickenschlag|Cios czekanem|Удар чеканом
wd.h_pick|Veľmi silný, ale krátky úder.|Sehr starker, aber kurzer Schlag.|Bardzo mocny, lecz krótki cios.|Очень сильный, но короткий удар.
w.h_glaive|Seknutie glejtom|Glefenhieb|Cięcie glewią|Удар глефой
wd.h_glaive|Vyvážené seknutie s dobrým dosahom.|Ausgewogener Schwung mit guter Reichweite.|Wyważony zamach o dobrym zasięgu.|Ровный взмах с хорошей дальностью.
w.h_javelin|Oštep|Wurfspeer|Oszczep|Дротик
wd.h_javelin|Vrhnutý oštep s veľkým dosahom a prierazom.|Ein Wurfspeer mit großer Reichweite und Durchschlag.|Rzucany oszczep o dużym zasięgu i przebiciu.|Брошенный дротик с большой дальностью и пробитием.
w.pisen|Pieseň|Lied|Pieśń|Песня
wd.pisen|Zvuková vlna v polkruhu pred tebou, ľahko odhodí nepriateľov.|Eine Liedwelle im Halbkreis vor dir, die leicht zurückstößt.|Fala dźwięku w półkręgu przed tobą lekko odpycha wrogów.|Волна песни полукругом перед тобой слегка отталкивает врагов.
w.kovadlo|Nákova|Amboss|Kowadło|Наковальня
wd.kovadlo|Ťažký úder kladivom v polkruhu pred tebou odhodí nepriateľov.|Schwerer Hammerschlag im Halbkreis vor dir, der Gegner zurückwirft.|Ciężki cios młotem w półkręgu przed tobą odrzuca wrogów.|Тяжёлый удар молотом полукругом перед тобой отбрасывает врагов.
w.stopa|Stopa|Fährte|Trop|След
wd.stopa|Lesná strela, čo pomaly zatáča za najbližším nepriateľom.|Ein Waldgeschoss, das langsam zum nächsten Gegner lenkt.|Leśny pocisk, który powoli skręca ku najbliższemu wrogowi.|Лесной снаряд медленно поворачивает к ближайшему врагу.
w.vreteno|Vreteno|Spindel|Wrzeciono|Веретено
wd.vreteno|Dve vretená krúžia okolo teba a zasahujú nepriateľov.|Zwei Spindeln kreisen um dich und treffen Gegner.|Dwa wrzeciona krążą wokół ciebie i ranią wrogów.|Два веретена кружат вокруг тебя и разят врагов.
w.kotel|Kotol|Kessel|Kocioł|Котёл
wd.kotel|Elixír z kotla, čo sa rozbije o nepriateľa.|Gebräu aus dem Kessel, das am Gegner zerplatzt.|Wywar z kotła rozbija się o wroga.|Варево из котла разбивается о врага.
wk.kills150|Zabi 150 príšer|Besiege 150 Monster|Zabij 150 potworów|Убей 150 чудищ
wk.clears3|Vyčisti 3 dungeony|Räume 3 Dungeons|Przejdź 3 lochy|Пройди 3 подземелья
wk.clear_s3|Vyčisti Sopku|Räume den Vulkan|Przejdź Wulkan|Пройди Вулкан
wk.fast8|Vyčisti dungeon do 8 minút|Räume einen Dungeon in unter 8 Minuten|Przejdź loch poniżej 8 minut|Пройди подземелье за 8 минут
wk.level10|Dosiahni level 10|Erreiche Level 10|Osiągnij 10. poziom|Достигни 10 уровня
wk.level20|Dosiahni level 20|Erreiche Level 20|Osiągnij 20. poziom|Достигни 20 уровня
wk.coins1500|Zarob 1 500 mincí v behoch|Verdiene 1 500 Münzen in Läufen|Zdobądź 1 500 monet w biegach|Заработай 1 500 монет в забегах
wk.bosses3|Poraz 3 bossov|Besiege 3 Bosse|Pokonaj 3 bossów|Победи 3 боссов
wk.coop2|Dokonči 2 výpravy v spoločnej hre|Beende 2 Koop-Läufe|Ukończ 2 wyprawy w kooperacji|Заверши 2 похода в коопе
wk.coopclear|Vyčisti dungeon v spoločnej hre|Räume einen Dungeon im Koop|Przejdź loch w kooperacji|Пройди подземелье в коопе
wk.runs5|Dokonči 5 výprav|Beende 5 Läufe|Ukończ 5 wypraw|Заверши 5 походов
wk.types6|Zabi 6 druhov príšer v jednom behu|Besiege 6 Monsterarten in einem Lauf|Zabij 6 rodzajów potworów w jednym biegu|Убей 6 видов чудищ за один забег
evo.kosa|: Žatva|: Ernte|: Żniwa|: Жатва
evo.valaska|: Krovie|: Gestrüpp|: Gąszcz|: Заросли
evo.hul|: Duch|: Geist|: Duch|: Дух
evo.blesk|: Búrka|: Sturm|: Burza|: Буря
evo.peklo|: Žeravý popol|: Glutasche|: Żar popiołu|: Горячий пепел
evo.kyj|: Hromobitie|: Donnerschlag|: Grzmot|: Громобой
evo.jed|: Mor|: Pest|: Zaraza|: Мор
evo.cepice|: Víchor|: Wirbel|: Wicher|: Вихрь
evo.chaloupka|: Baba Jaga|: Baba Jaga|: Baba Jaga|: Баба-яга
evo.duch|: Zúriace duše|: Wilde Seelen|: Wściekłe dusze|: Буйные души
evo.zvon|: Umieračik|: Totenglocke|: Podzwonne|: Погребальный звон
evo.led|: Morozko|: Morozko|: Morozko|: Морозко
`;

// the bonus sentence of a held weapon is built from its numbers (vs, procN, proc)
const VS = {
  swarm: ['bežným príšerám', 'gewöhnliche Monster', 'zwykłym potworom', 'обычных чудищ'],
  big: ['elitám a veľkým príšerám', 'Eliten und große Monster', 'elitom i dużym potworom', 'элиты и крупных чудищ'],
  boss: ['bossom', 'Bosse', 'bossom', 'боссов'],
  hurt: ['zraneným (pod 40 % života)', 'Verwundete (unter 40 % HP)', 'rannym (poniżej 40 % HP)', 'раненых (меньше 40 % HP)'],
  full: ['zdravým (nad 70 % života)', 'Gesunde (über 70 % HP)', 'zdrowym (powyżej 70 % HP)', 'здоровых (больше 70 % HP)'],
  slowed: ['spomaleným a omráčeným', 'Verlangsamte und Betäubte', 'spowolnionym i ogłuszonym', 'замедленных и оглушённых'],
};
const PROC = {
  crit: ['kritický zásah (×2,5)', 'kritischer Treffer (×2,5)', 'trafienie krytyczne (×2,5)', 'крит (×2,5)'],
  bleed: ['krvácanie', 'Blutung', 'krwawienie', 'кровотечение'],
  stun: ['omráčenie', 'Betäubung', 'ogłuszenie', 'оглушение'],
  heal: ['lieči 3 % života', 'heilt 3 % HP', 'leczy 3 % HP', 'лечит 3 % HP'],
};
const BONUS = [
  (v, n, p) => `Bonus: +50 % proti ${v}; každý ${n}. zásah: ${p}.`,
  (v, n, p) => `Bonus: +50 % gegen ${v}; jeder ${n}. Treffer: ${p}.`,
  (v, n, p) => `Premia: +50 % przeciw ${v}; co ${n}. trafienie: ${p}.`,
  (v, n, p) => `Бонус: +50 % против ${v}; каждый ${n}-й удар: ${p}.`,
];

export function localize(M) {
  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  const ach = byId(M.ACHIEVEMENTS), weekly = byId(M.WEEKLY);
  const name = (o) => (i, v) => { o[LANGS[i]] = v; };
  const desc = (o) => (i, v) => { o[`${LANGS[i]}_d`] = v; };         // read by ds()
  const short = (o) => (i, v) => { o[`d_${LANGS[i]}`] = v; };        // read by dd()
  const to = {
    ach: (id) => name(ach[id]), achd: (id) => desc(ach[id]), arm: (id) => name(M.ARM[id]),
    bes: (id) => name(M.BESTIARY[id]), besl: (id) => name(M.BESTIARY[id].lore), boss: (id) => name(M.BOSS_LORE[id]),
    cls: (id) => name(M.CLASS[id]), clsd: (id) => desc(M.CLASS[id]), comp: (id) => name(M.COMPANION[id]), compd: (id) => desc(M.COMPANION[id]),
    dun: (id) => name(M.DUNGEON[id]), elite: (id) => name(M.ELITE_LORE[id]),
    EVENT_LORE: (id) => name(M.EVENT_LORE[id]), EVENT_LOREl: (id) => name(M.EVENT_LORE[id].lore),
    LAND_LORE: (id) => name(M.LAND_LORE[id]), LAND_LOREl: (id) => name(M.LAND_LORE[id].lore),
    pas: (id) => name(M.PASSIVE[id]), pasd: (id) => short(M.PASSIVE[id]),
    skin: (id) => name(M.SKIN[id]), skind: (id) => desc(M.SKIN[id]), w: (id) => name(M.WEAPON[id]),
    wd: (id) => (i, v) => {
      const w = M.WEAPON[id];
      short(w)(i, w.held ? `${v} ${BONUS[i](VS[w.vs][i], w.procN, PROC[w.proc][i])}` : v);
    },
    wk: (id) => name(weekly[id]),
    evo: (id) => { const c = M.EVOLUTION_CONFIG[id]; c.suffix ??= { cs: c.nameSuffix, en: c.nameSuffixEn }; return name(c.suffix); },
  };
  for (const line of CONTENT.trim().split('\n')) {
    const [key, ...texts] = line.split('|');
    const dot = key.indexOf('.'), set = to[key.slice(0, dot)](key.slice(dot + 1));
    texts.forEach((v, i) => set(i, v));
  }
}
