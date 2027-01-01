# Betrieb

Alle Befehle führst du im Ordner mit der `docker-compose.prod.yml` aus. Sie setzen voraus, dass in der `.env` die Zeile `COMPOSE_FILE=docker-compose.prod.yml` steht.

- [Übersicht der Befehle](#übersicht-der-befehle)
- [Daten sichern](#daten-sichern)
- [Sicherung wiederherstellen](#sicherung-wiederherstellen)
- [Aktualisieren](#aktualisieren)
- [Auf einen anderen Server umziehen](#auf-einen-anderen-server-umziehen)
- [Passwort zurücksetzen](#passwort-zurücksetzen)
- [Sicherheit](#sicherheit)
- [Deinstallieren](#deinstallieren)

## Übersicht der Befehle

| Zweck | Befehl |
|---|---|
| Starten oder Änderungen übernehmen | `docker compose up -d` |
| Zustand anzeigen | `docker compose ps` |
| Protokoll der Anwendung verfolgen | `docker compose logs -f app` |
| Anwendung neu starten | `docker compose restart app` |
| Alles anhalten, Daten bleiben erhalten | `docker compose down` |

Nach einem Neustart des Servers starten die Dienste von selbst wieder, sofern Docker automatisch startet.

> [!CAUTION]
> `docker compose down -v` löscht zusätzlich **alle Daten**: Datenbank, Logos und Zertifikate.

## Daten sichern

Zu einer vollständigen Sicherung gehören die Datenbank, die hochgeladenen Logos und die Datei `.env`. Leg dafür im selben Ordner die Datei `sicherung.sh` an:

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"

ziel="sicherungen/$(date +%Y-%m-%d_%H-%M-%S)"
mkdir -p "$ziel"

docker compose exec -T db pg_dump -U eventdispo eventdispo > "$ziel/datenbank.sql"
docker compose cp app:/app/public/uploads/branding "$ziel/branding"
cp .env "$ziel/env"

# Sicherungen nach 30 Tagen löschen
find sicherungen -mindepth 1 -maxdepth 1 -type d -mtime +30 -exec rm -rf {} +

echo "Gesichert in $ziel"
```

Mach sie ausführbar und probier sie aus:

```bash
chmod +x sicherung.sh
./sicherung.sh
```

Für eine tägliche Sicherung um 3 Uhr öffne `crontab -e` und ergänze diese Zeile mit deinem Pfad. Der Benutzer muss Docker verwenden dürfen:

```cron
0 3 * * * /home/benutzer/eventdispo/sicherung.sh >> /home/benutzer/eventdispo/sicherung.log 2>&1
```

Kopiere die Sicherungen regelmäßig auf ein anderes Gerät, sonst sind sie bei einem Ausfall des Servers ebenfalls verloren. Sie enthalten persönliche Daten der Helfer und mit der `.env` auch alle Geheimnisse, bewahre sie deshalb geschützt auf.

## Sicherung wiederherstellen

> [!CAUTION]
> Der aktuelle Datenbestand wird dabei vollständig ersetzt. Sichere ihn vorher, falls du ihn noch brauchst.

Trag zuerst den Ordner der gewünschten Sicherung ein:

```bash
sicherung=sicherungen/2027-07-01_03-00-00
```

Dann:

```bash
# Anwendung anhalten, Datenbank muss laufen
docker compose stop app
docker compose up -d --wait db

# Datenbank leeren und einspielen
docker compose exec -T db psql -U eventdispo -d postgres \
  -c 'DROP DATABASE eventdispo WITH (FORCE)' -c 'CREATE DATABASE eventdispo'
docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -U eventdispo eventdispo < "$sicherung/datenbank.sql"

# Anwendung starten und Logos zurückkopieren
docker compose up -d
docker compose cp "$sicherung/branding/." app:/app/public/uploads/branding/
```

Probier die Wiederherstellung am besten einmal aus, bevor du sie im Ernstfall brauchst.

## Aktualisieren

Neue Versionen und ihre Änderungen stehen auf der [Release-Seite](https://github.com/geckigek/EventDispo/releases). Welche Version bei dir läuft, steht nach dem Anmelden unten in der Seitenleiste.

```bash
# 1. Sichern
./sicherung.sh

# 2. Aktuelle Compose-Datei holen
curl -fLO https://github.com/geckigek/EventDispo/releases/latest/download/docker-compose.prod.yml

# 3. Neue Version laden und starten
docker compose pull
docker compose up -d
```

Schritt 2 überschreibt die Compose-Datei. Eigene Anpassungen gehören deshalb in eine zusätzliche Datei, wie im Beispiel [Proxy in Docker](https.md#proxy-in-docker).

Änderungen an der Datenbank wendet EventDispo beim Start automatisch an. Ob alles geklappt hat, zeigt `docker compose logs app`. Nicht mehr benötigte alte Images entfernt `docker image prune`.

### Version festlegen

Ohne weitere Angabe wird immer die neueste Version geladen. Mit `EVENTDISPO_IMAGE` in der `.env` bestimmst du sie selbst:

```env
# Nur Korrekturen innerhalb von 0.3
EVENTDISPO_IMAGE=geckii/eventdispo:0.3
```

Alle Versionen stehen auf [Docker Hub](https://hub.docker.com/r/geckii/eventdispo/tags).

### Zu einer älteren Version zurückkehren

Eine aktualisierte Datenbank passt unter Umständen nicht mehr zur älteren Version. Trag die alte Version in `EVENTDISPO_IMAGE` ein und [stell die Sicherung wieder her](#sicherung-wiederherstellen), die du vor der Aktualisierung angelegt hast.

## Auf einen anderen Server umziehen

1. Auf dem alten Server `./sicherung.sh` ausführen und danach `docker compose down`, damit keine neuen Daten mehr entstehen.
2. Auf dem neuen Server Docker installieren und einen Ordner `eventdispo` anlegen.
3. `docker-compose.prod.yml`, `sicherung.sh` und den Ordner `sicherungen` dorthin kopieren. Die Datei `env` aus der Sicherung als `.env` in den neuen Ordner legen.
4. Den DNS-Eintrag auf den neuen Server umstellen und warten, bis er gilt.
5. Die [Sicherung wiederherstellen](#sicherung-wiederherstellen).

Lösch den alten Server erst, wenn auf dem neuen alles funktioniert.

## Passwort zurücksetzen

Wer sein Passwort kennt, ändert es unter *Mein Konto*. Für vergessene Passwörter gibt es zwei Wege:

- **Selbst per E-Mail:** Der Link „Passwort vergessen?“ auf der Anmeldeseite verschickt einen Link, der eine Stunde lang gilt (ab Version 0.5). Dafür muss der [E-Mail-Versand](konfiguration.md#e-mail-versand) eingerichtet sein.
- **Durch einen Administrator:** unter *Administration → Benutzer* (ab Version 0.4).

In beiden Fällen wird die Person auf allen Geräten abgemeldet.

Kommt kein Administrator mehr in die Anwendung, hilft der Zugang zum Server (ab Version 0.4):

```bash
read -rp  'E-Mail des Kontos: ' EMAIL
read -rsp 'Neues Passwort (mindestens 10 Zeichen): ' NEUES_PASSWORT; echo

docker compose exec -T -e EMAIL="$EMAIL" -e NEUES_PASSWORT="$NEUES_PASSWORT" app node - <<'EOF'
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { EMAIL, NEUES_PASSWORT } = process.env;
if (!EMAIL || (NEUES_PASSWORT ?? "").length < 10) throw new Error("E-Mail fehlt oder Passwort zu kurz (mindestens 10 Zeichen)");
new PrismaClient().user
  .update({ where: { email: EMAIL.toLowerCase() }, data: { passwordHash: bcrypt.hashSync(NEUES_PASSWORT, 12), sessionVersion: { increment: 1 } } })
  .then((u) => console.log("Passwort geändert für", u.email), () => console.log("Kein Konto mit dieser E-Mail gefunden"))
  .then(() => process.exit());
EOF
unset NEUES_PASSWORT
```

Gib ein neues Passwort immer auf sicherem Weg weiter und bitte die Person, es gleich zu ändern.

## Sicherheit

- **Aktuell bleiben:** EventDispo, Docker und das Betriebssystem regelmäßig aktualisieren.
- **Starke Passwörter verwenden,** vor allem für Administratoren. Nach 10 Fehlversuchen für ein Konto sperrt EventDispo weitere Versuche von derselben Adresse für bis zu 15 Minuten (ab Version 0.4).
- **Wenige Administratoren:** Für die Planung genügen die Rollen Eventplaner und Event-Admin.
- **Öffentliche Links:** Wer den öffentlichen Link zum Schichtplan hat, sieht die Namen der Eingeteilten. Gib ihn nur an die weiter, die ihn brauchen.
- **Datenschutz:** EventDispo speichert Namen, E-Mail-Adressen, Telefonnummern und Einsätze, auf Wunsch auch Altersstufe, Stationswünsche und mögliche Zeiten. Beim Löschen einer Person aus dem Helfer-Pool werden diese Angaben mit gelöscht. Der Verein ist dafür verantwortlich. Kläre, wen du darüber informieren musst und wann Daten gelöscht werden.

## Deinstallieren

Sichere vorher alle Daten, die du noch brauchst. Danach entfernt dieser Befehl die Anwendung **und alle Daten** unwiderruflich:

```bash
docker compose down -v
```

Anschließend kannst du den Ordner löschen. Darin liegen auch die Sicherungen aus `sicherung.sh`.
