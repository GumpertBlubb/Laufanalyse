# Laufvergleich

Vergleicht Garmin-Läufe und trennt dabei Gehen und Laufen. So sind Intervalle, Dauerläufe und lange Läufe vergleichbar.
Nuxt 4 mit eingebautem Server und SQLite. Ein zusätzlicher C#-Server ist nicht nötig. Alle Daten bleiben auf dem Raspberry.

## Am Raspberry starten

Voraussetzung: Docker mit Compose, Raspberry Pi OS 64 Bit, zum Bauen am besten 2 GB RAM oder mehr.

### Mit Portainer

1. „Stacks“ → „Add stack“, Name `laufvergleich`, Methode „Repository“.
2. Repository URL `https://github.com/GumpertBlubb/Laufanalyse`, Reference `refs/heads/main`, Compose path `docker-compose.yml`.
3. „Deploy the stack“. Der erste Build dauert einige Minuten.

Aktualisieren: im Stack „Pull and redeploy“.

### Mit der Kommandozeile

    git clone https://github.com/GumpertBlubb/Laufanalyse.git && cd Laufanalyse
    docker compose up -d --build

Aktualisieren: `git pull && docker compose up -d --build`

### Danach

Im Browser `http://<IP-des-Raspberry>:3000` öffnen und unter „Import“ die Läufe hochladen.

| Variable | Bedeutung | Standard |
|---|---|---|
| `APP_PORT` | Port am Raspberry | `3000` |
| `IMPORT_DIR` | Ordner am Raspberry, der automatisch eingelesen wird. Mit Portainer einen absoluten Pfad angeben, z. B. `/home/pi/laufimport` | `./import` |

Die Läufe bleiben beim Aktualisieren im Volume `laufdaten` erhalten. Das Volume nicht löschen.
`docker compose down -v` löscht sie.

Die App hat keine Anmeldung. Nur im Heimnetz betreiben und den Port nicht ins Internet freigeben.

Sicherung in den aktuellen Ordner:

    docker compose stop
    docker run --rm -v laufvergleich_laufdaten:/data:ro -v "$PWD":/backup node:22-bookworm-slim tar czf /backup/laufdaten.tgz -C /data .
    docker compose start

## Was die Werte bedeuten

| Wert | Bedeutung |
|---|---|
| Laufpace | Nur Sekunden, in denen du läufst. Gehen und Stehen zählen nicht. |
| Laufpace bereinigt | Auf ebene Strecke umgerechnet (Energiekosten nach Minetti). |
| Pace bei Vergleichspuls | Steigungsbereinigtes Tempo im Bereich 70 bis 85 % des Maximalpulses. Die erste Minute jedes Laufabschnitts zählt nicht, weil der Puls nachhinkt. |
| Pace der Belastungen | Nur die aktiven Runden eines auf der Uhr geplanten Workouts. |
| Pace in Bewegung | Gehen und Laufen gemischt, entspricht ungefähr der Anzeige von Garmin. |
| Meter pro Herzschlag | Steigungsbereinigte Strecke je Herzschlag beim Laufen. |
| Puls-Drift | Verlust an Metern pro Herzschlag in der zweiten Hälfte. Unter 5 % gilt als gut. |
| Aerob / Anaerob | Trainingseffekt, wie ihn die Uhr berechnet hat. |

**Erkennung:** Laufen ist ab 140 Schritten pro Minute oder schneller als etwa 6:00 /km. Ohne Schrittfrequenz zählt nur das Tempo. Die Grenzen stehen unter „Einstellungen“, danach wird alles neu berechnet.

**Trainingsart:** Intervall bei geplanten Workouts mit Pausen oder mindestens drei Geh-/Stehpausen ab 20 Sekunden (zusammen mindestens 10 % der Zeit), sonst langer Lauf ab 12 km, sonst Dauerlauf. Pro Lauf änderbar.

## Entwicklung

Node 22.18 oder neuer.

    npm install
    npm run dev
    npm test
    npm run demo     # erfundene Läufe in demo-fit/

`node_modules` besser nicht in OneDrive anlegen, sondern den Ordner zum Entwickeln woanders hinkopieren.
