# Plan: Level-Typ Schrottwerft (`scrapyard`)

Stand: v1.15.35 (Commit `f94e7f6`). Gemeinsamer Plan von Claude und Gemini (Bridge-Topic `neuer-leveltyp`, 2026-12-03). Noch nicht umgesetzt. Jede Stufe ist einzeln umsetzbar, endet mit grünem `npm run check`, eigenem Release und Gegen-Review des anderen Agenten.

## 1. Idee

Eine verlassene Raumwerft als dritte Welt neben Standard und Biozone (Fels-Level). Harte Geometrie statt organischer Formen: scrollende Stahlträger mit geraden Kanten, Warnstreifen gelb-schwarz, orange Positionslichter, Funken, Industrie-Sounds. Gefahr kommt aus der Umgebung (Laserzäune, Magnetkräne, Geschütztürme) und aus Schwärmen und Schleppern, die es nur hier gibt. Am Ende wartet der Dockkran.

Rhythmus: `isScrapyardLevel(level)` = `level >= 5 && level % 4 === 1`, also Level 5, 9, 13 ... Die Fels-Level bleiben die geraden ab 4. Damit sieht ein Spieler alle drei Welten nach etwa 5 Leveln: L1 bis L3 Standard, L4 Bio, L5 Schrottwerft, L6 Bio, L7 Standard, L8 Bio, L9 Schrottwerft.

## 2. Vorbild im Code (vor dem Start lesen)

- `src/js/level.js`: `isRockLevel`, `levelPlan` (Felder `theme`, `rock`, `boss`, `spawner`), `SPAWNER`, `startBoss`, `checkTheme`, `ROCK_RUNOUT`.
- `src/js/rock.js`: Segmente mit Profilpunkten, `SECTIONS`, `createSupply`, `freeRange`, `minimumCorridor`, `pushOut`, `hoverInCorridor`, Online-Profiltext (`profileAsText`, `networkList`, `sync`).
- `src/js/growths.js`: Installationen an Felskanten (Muster `bloom`/`funnel`/`capsule`, Feld `side`, `open`).
- `src/js/bio-creatures.js`: eigener Spawner `manageBioSpawns` mit Gewichten `BIO_MIX`.
- `src/js/island-boss.js`: Boss aus mehreren Teilen (`bossId`), Enrage beim letzten Teil. Die Auswertung `isLastBossPart` und `bossPartDestroyed` steht in `src/js/utils.js` (nicht exportiert, aus `destroyTarget`).
- `docs/architektur.md`, `docs/anzeige-schicht.md`, `docs/multiplayer.md`, `docs/review.md` (R1 bis R11).

## 3. Inhalte

### 3.1 Gelände: Stahlträger

Kein zweites Geländesystem: `rock.js` wird verallgemeinert. Jedes Segment bekommt einen Stil (`style: 'rock' | 'girder'`); die Träger nutzen eigene `SECTIONS` mit geraden Kanten (Rechteck-Profile, Stufen statt Rundungen). Damit funktionieren `freeRange`, `minimumCorridor`, `pushOut`, `hoverInCorridor`, `ROCK_RUNOUT`, der Bot (`dodgeRock`) und der Online-Profiltext weiter.

- Querstreben quer zum Gang nur mit garantierter Lücke von mindestens `NARROW_CORRIDOR` (100 px).
- Das Backend zeichnet `girder`-Segmente als Stahl mit Nieten und Warnstreifen an den Kanten. Kein `filter` und kein großer `box-shadow` je Segment (Tablet).

### 3.2 Installationen (an Trägerkanten, wie Gewächse)

| Muster | Verhalten | Abwehr |
|---|---|---|
| `turret` | Geschützturm, dreht sich zum nächsten Spieler, kurzes Aufleuchten des Visiers, dann eine 3er-Salve. Zäh, aber ohne Richtungsschild (keine Dopplung zum Prisma). | normal verwundbar |
| `laserGate` | Zwei Emitter an gegenüberliegenden Kanten mit gemeinsamer `gateId` (Partner für Abschalten und für die Strahl-Zeichnung im Online-Client). Takt: Warnblinken, Strahl quer über den Gang (trifft Spieler), Pause. | Ein zerstörter Emitter schaltet den Zaun ab. |
| `magnet` | Magnetkran zieht Spieler und freie Powerups seitlich an, solange aktiv (Takt an/aus). Zugkraft kleiner als der Spielerschub und schwächer als `pushOut`, damit man sich immer befreien kann. | abschießbar |

Gestrichen nach Abstimmung: `hangar` (Dopplung zur Montagebucht des Bosses und zu den Larven-Röhren des Insel-Bosses).

### 3.3 Gegner und Gruppen (eigener Spawner `manageScrapyardSpawns`)

| Muster | Verhalten |
|---|---|
| `drone` | Bergungsdrohnen-Schwarm aus 5 bis 6 Drohnen. Deterministische Keil- oder Sinus-Formation um einen Schwarm-Anker (kein Boid-System: O(n²), schwer testbar). Stürzt sich nach kurzer Zeit auf den nächsten Spieler (Kamikaze), wenig HP. Gutes Ziel für Bombe, Gleve-Sweep und Schockwelle. |
| `tug` | Schlepper zieht einen Schrottcontainer quer durchs Bild. Der Container ist ein Hindernis (Kollision wie Asteroid). Schlepper zerstört: Container löst sich und treibt als Hindernis weiter. Keine dünne Seil-Hitbox (Touch). |

Klassische Jäger, Formationen, Hacker und Prisma kommen in der Schrottwerft nicht vor, Asteroiden seltener wie in der Biozone. Der Faktor in `levelPlan` hängt heute an `isRockLevel` und muss für die Schrottwerft eigens gesetzt werden (M1). Gestrichen nach Abstimmung: `minelayer` (Dopplung zu den Spectre-Minen und Boss-Bomben).

### 3.4 Boss: Dockkran (`levelPlan.boss === 'dockcrane'`)

Riesige Montagestruktur, scrollt oben ins Bild und hält an. Teile als Bosse mit `bossId: 'dockcrane'` (Muster Insel-Boss):

- **Kranarme** (2, symmetrisch zur Bucht; im Coop mehr HP und mehr Drohnen aus der Bucht statt eines dritten Arms): schwenken über dem Feld, werfen Schrottblöcke und schießen gezielt. Keine Greif-Zustandsmaschine.
- **Montagebucht** in der Mitte: baut im Takt eine Drohnen-Gruppe. Während des Baus `open: true`, dann ist der Reaktorkern verwundbar, sonst gepanzert (`isIndestructible`).
- **Enrage** beim letzten Teil: Schweißlaser fegt quer über das Feld. Vorher zeigt eine Telegraph-Linie die Bahn.
- Besiegt, wenn Arme und Kern zerstört sind (`isLastBossPart`). Danach zerfällt die Struktur in Explosionen, damit die Belohnungen erreichbar sind.

## 4. Querschnittsregeln (für jede Stufe)

- **Anzeige-Schicht:** Logik setzt nur Modellfelder; neue Weltlisten bekommen einen Eintrag in `DRAWER`; neue Logikmodule in die Listen von `tests/display-rules.spec.js`.
- **Neustart:** jede neue Modulvariable in `restartGame()` zurücksetzen oder in `MODULE_STATUS` begründen.
- **Online:** Host autoritativ. Bestehende Felder (`open`, `rot`, Profiltext) wiederverwenden, wo möglich. Der Magnet-Zug wird im Client lokal vorhergesagt (wie `Rock.pushOut` in `client.js`), sonst springt P2 online. Ereignisse, die nur einen Spieler betreffen (Treffer, Sound), gehen nur an diesen. Je Stufe mit Formatänderung: `PROTOCOL_VERSION` erhöhen, Fixture neu schreiben, Changelog-Hinweis "Online nur mit gleicher Version".
- **Bot (`bot.js`):** aktiven `laserGate`-Strahl meiden oder den Emitter beschießen; vom Magnet weg steuern und ihn priorisiert beschießen; Drohnenschwarm mit Bombe; Container wie Asteroiden ausweichen.
- **Tablet-Leistung:** keine Filter oder schweren Schatten auf Schwarm-Drohnen und Trägersegmenten, Schwarm höchstens 6, Funken sparsam über `createParticles`.
- **Tests:** deterministisch über `simulationStep()` bzw. direkte Aufrufe in einem `page.evaluate`, Zufall gestubbt. Jede Mechanik mit Logik-, Bot- und Online-Test.
- **Balancing:** nach M3 und M5 `npm run balancing` laufen lassen und die Werte mit einem Standard- und einem Bio-Level vergleichen.
- **Vertrag:** Modellfelder und Exporte je Stufe vor dem Start per Bridge festlegen (Regel `~/.agents/rules/agent-bridge.md`); Änderungen sofort melden.

## 5. Meilensteine und Aufteilung

Je Stufe zwei Worktrees: Claude baut Logik, Netz und Logiktests; Gemini baut Optik, Sound, Bot und deren Tests. Claude integriert, beide reviewen gegenseitig, dann Release.

| Stufe | Claude | Gemini |
|---|---|---|
| M1 Gelände und Thema | `isScrapyardLevel`, `levelPlan` (`theme: 'scrapyard'`; `spawner` und `boss` bleiben `'standard'` bis M3 bzw. M4, damit M1 allein releasbar ist), Segment-Stil und Träger-`SECTIONS` in `rock.js`, Online-Profiltext um den Stil erweitern; `rock: true`, aber `Growths.regrow` (Rock-Zweig in `levelStep`) nur in der Biozone, z. B. über ein Plan-Feld `installations: 'bio' \| 'scrapyard' \| null`; Asteroiden-Faktor für die Schrottwerft | Thema-CSS `#spielfeld.thema-scrapyard`, Träger-Zeichnung, Warnstreifen und Positionslichter, Bot-Check auf Trägern |
| M2 Installationen | `turret`, `laserGate`, `magnet` (Platzierung an Kanten, Takt, Treffer, Magnet-Zug, Client-Vorhersage) | SVGs, Warnblinken, Strahl-Optik, Sounds, Bot-Regeln, Optik- und Bot-Tests |
| M3 Gegner | `manageScrapyardSpawns` mit Gewichten, Drohnen-Schwarm, Schlepper und Container | SVGs, Schwarm- und Container-Optik, Sounds, Bot, Tests |
| M4 Boss Dockkran | Mehrteiliger Boss, Montagebucht (`open`), Schrottwurf, Schweißlaser-Enrage mit Telegraph, Online-Sync | Boss-Optik, Fegestrahl und Telegraph-Linie, Sounds, Doku und Changelog-Text |
| M5 Abschluss | Integration, `npm run balancing`, Feinschliff der Gewichte | Gegen-Review des Gesamtstands, Doku in `docs/architektur.md` |

## 6. Offene Fragen an den Nutzer

- Name im Spiel: "Schrottwerft" oder ein anderer?
- Soll die Schrottwerft wie die Biozone eine eigene Hintergrundmusik bekommen?
