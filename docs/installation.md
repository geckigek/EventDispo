# Installation

Diese Anleitung führt vom leeren Linux-Server bis zur ersten Anmeldung. Ersetze `dispo.example.org` überall durch deine eigene Domain.

1. [Voraussetzungen prüfen](#1-voraussetzungen-prüfen)
2. [Domain einrichten](#2-domain-einrichten)
3. [Ports öffnen](#3-ports-öffnen)
4. [Dateien anlegen](#4-dateien-anlegen)
5. [Starten](#5-starten)
6. [Einrichtung abschließen](#6-einrichtung-abschließen)

Du willst EventDispo nur kurz ansehen? Dann reicht der [Test auf dem eigenen Rechner](#test-auf-dem-eigenen-rechner).

## 1. Voraussetzungen prüfen

| | Benötigt |
|---|---|
| Server | Linux mit amd64-Prozessor (Intel oder AMD). Raspberry Pi und andere ARM-Geräte werden nicht unterstützt. |
| Ausstattung | Richtwert: 1 GB Arbeitsspeicher und 5 GB freier Speicherplatz |
| Software | Docker mit dem Compose-Plugin |
| Netzwerk | eine Domain oder Subdomain, Ports 80 und 443 aus dem Internet erreichbar |
| E-Mail | Zugangsdaten eines Postfachs mit SMTP, für Anfragen an Helfer |

Docker installierst du nach der [offiziellen Anleitung](https://docs.docker.com/engine/install/) für deine Distribution. Prüfe danach, ob beide Befehle eine Version ausgeben:

```bash
docker --version
docker compose version
```

Meldet Docker `permission denied`, stell den `docker`-Befehlen in dieser Anleitung `sudo` voran.

Auf dem Server läuft schon ein Webserver oder Reverse Proxy, der die Ports 80 und 443 belegt? Dann lies zuerst [Eigener Reverse Proxy](https.md#eigener-reverse-proxy).

## 2. Domain einrichten

Leg bei deinem Domain-Anbieter einen DNS-Eintrag an:

| Typ | Name | Wert |
|---|---|---|
| A | `dispo` | öffentliche IPv4-Adresse des Servers |

Ein AAAA-Eintrag ist nur nötig, wenn der Server auch über IPv6 erreichbar ist. Entferne einen vorhandenen AAAA-Eintrag, der auf einen anderen Server zeigt, sonst schlägt die Ausstellung des Zertifikats fehl.

Prüfe, ob der Eintrag schon gilt. Das kann einige Minuten bis Stunden dauern:

```bash
getent ahosts dispo.example.org
```

Mach erst weiter, wenn hier die Adresse deines Servers erscheint.

## 3. Ports öffnen

Gib die Ports **80 und 443 (TCP)** frei, je nach Umgebung an einer oder mehreren Stellen:

- in der Firewall des Hosting-Anbieters, meist in dessen Kundenbereich
- im Router, falls der Server im Vereinsheim oder zu Hause steht (Portweiterleitung zum Server)
- in der Firewall des Servers, falls eine aktiv ist

Port 80 wird auch gebraucht, wenn später alles über HTTPS läuft: Er dient dem Nachweis der Domain und der Weiterleitung auf HTTPS. Port 443 über UDP ist optional und ermöglicht HTTP/3.

Die Ports 3000 (Anwendung) und 5432 (Datenbank) dürfen **nicht** geöffnet werden. Die Anwendung ist dort nur vom Server selbst aus erreichbar, die Datenbank nur innerhalb von Docker.

## 4. Dateien anlegen

Leg einen Ordner an und lade die Compose-Datei des neuesten Releases herunter:

```bash
mkdir eventdispo && cd eventdispo
curl -fLO https://github.com/geckigek/EventDispo/releases/latest/download/docker-compose.prod.yml
```

Erzeuge die Datei `.env` mit zufälligen Geheimnissen:

```bash
cat > .env <<EOF
# Erspart die Angabe der Compose-Datei bei jedem Befehl
COMPOSE_FILE=docker-compose.prod.yml

# HTTPS mit Let's Encrypt
COMPOSE_PROFILES=https
DOMAIN=dispo.example.org
APP_URL=https://\${DOMAIN}

# Geheimnisse, automatisch erzeugt
POSTGRES_PASSWORD=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 32)

# Erster Administrator
ADMIN_EMAIL=admin@example.org
ADMIN_PASSWORD='bitte-aendern'
EOF
chmod 600 .env
```

Öffne die Datei, zum Beispiel mit `nano .env`, und passe drei Werte an:

- `DOMAIN`: deine Domain ohne `https://`
- `ADMIN_EMAIL`: die E-Mail-Adresse, mit der du dich anmeldest
- `ADMIN_PASSWORD`: ein eigenes Passwort mit mindestens 10 Zeichen. Lass die einfachen Anführungszeichen stehen, dann sind auch Sonderzeichen wie `$` und `#` möglich. Das Passwort selbst darf kein `'` enthalten.

Alle Werte erklärt die [Konfiguration](konfiguration.md#die-datei-env).

> [!IMPORTANT]
> `POSTGRES_PASSWORD` gilt ab dem ersten Start für die Datenbank. Ändere den Wert danach nicht mehr, sonst kann sich die Anwendung nicht mehr verbinden.

## 5. Starten

```bash
docker compose up -d
docker compose ps
```

`docker compose ps` sollte drei laufende Dienste zeigen: `app`, `db` und `caddy`. Beim ersten Start richtet EventDispo die Datenbank ein, legt den Administrator an, und Caddy holt das Zertifikat. Das dauert etwa eine Minute.

Öffne dann `https://dispo.example.org` und melde dich an.

Klappt etwas nicht, zeigen die Protokolle die Ursache:

```bash
docker compose logs app
docker compose logs caddy
```

Lösungen für häufige Meldungen stehen in der [Fehlerbehebung](fehlerbehebung.md).

## 6. Einrichtung abschließen

Nach der ersten Anmeldung:

- [ ] **HTTPS prüfen:** *Administration → Domain & HTTPS* sollte „HTTPS ist aktiv“ melden. Öffne die Adresse zusätzlich mit dem Handy über das Mobilfunknetz.
- [ ] **E-Mail einrichten:** unter *Administration → E-Mail (SMTP)* die Zugangsdaten eintragen und eine [Testmail senden](konfiguration.md#e-mail-versand).
- [ ] **Passwort aus der `.env` entfernen:** `ADMIN_EMAIL` und `ADMIN_PASSWORD` werden nach der ersten Anmeldung nicht mehr gebraucht. Lösch beide Zeilen.
- [ ] **Datensicherung einrichten:** siehe [Betrieb](betrieb.md#daten-sichern).
- [ ] **Logo hinterlegen:** unter *Administration → Branding*, falls gewünscht.
- [ ] **Konten anlegen:** unter *Administration → Benutzer* für alle, die planen. Welche Rolle passt, steht unter [Rollen und Rechte](konfiguration.md#rollen-und-rechte).

Danach kann die Planung beginnen:

1. Unter *Helfer* Personen eintragen oder [aus Excel importieren](konfiguration.md#helfer-aus-excel-importieren).
2. Unter *Veranstaltungen* eine Veranstaltung anlegen und unter *Einstellungen* Bereiche, Stationen und Schichten festlegen.
3. Im *Schichtplan* Personen zuweisen und die [Anfragen verschicken](konfiguration.md#anfragen-verschicken).
4. Unter *Freigabe & Infomail* den fertigen Plan freigeben und die [Infomail](konfiguration.md#infomail-an-alle-eingeteilten) verschicken.

## Test auf dem eigenen Rechner

Zum Ausprobieren genügt ein Rechner mit Docker, ohne Domain und ohne HTTPS. Lade die Compose-Datei wie in [Schritt 4](#4-dateien-anlegen) herunter und verwende diese `.env`:

```env
COMPOSE_FILE=docker-compose.prod.yml
APP_URL=http://localhost:3000
POSTGRES_PASSWORD=nurzumtesten
SESSION_SECRET=nur-zum-testen-mindestens-32-zeichen
ADMIN_EMAIL=admin@example.org
ADMIN_PASSWORD='nur-zum-testen'
```

Starte mit `docker compose up -d` und öffne `http://localhost:3000`. Die Anmeldung funktioniert so nur auf diesem Rechner, nicht von anderen Geräten im Netzwerk. Nimm diese Werte nicht für den echten Betrieb.

Mit `docker compose down -v` entfernst du die Testinstallation samt allen Daten wieder.
