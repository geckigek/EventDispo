# EventDispo

Personaldisposition und Schichtplanung für Vereinsveranstaltungen: Schichten planen, Helfer per E-Mail anfragen, Zusagen einsammeln und den fertigen Plan verteilen. EventDispo läuft auf dem eigenen Server, die Daten bleiben beim Verein.

![Schichtplan mit Bereichen, Schichten und eingeteilten Helfern](docs/bilder/schichtplan.png)

## Funktionen

- **Schichtplan** mit Tagen, Bereichen, Stationen und Schichten, auch als PDF
- **Besetzung auf einen Blick:** verplante, bestätigte und offene Plätze je Veranstaltung und Tag
- **Plan vorschlagen:** passende Personen für freie Plätze nach Alter, Wünschen und Erfahrung, übernommen wird erst nach deiner Prüfung
- **KI-Anbindung** über MCP für Claude, ChatGPT oder lokale KI: lesen und vorschlagen, auf Wunsch auch übernehmen und Anfragen verschicken
- **Anfragen per E-Mail:** Helfer sagen über einen Link zu oder ab und brauchen dafür kein Konto
- **Nachrücken nach einer Absage:** auf Wunsch wird die nächste passende Person vorgemerkt oder gleich angefragt
- **Selbstanmeldung** für Helfer mit Konto, mit Freigabe durch die Planung
- **Meine Schichten und Benachrichtigungen:** Helfer sehen ihre nächsten Einsätze, die Glocke meldet offene Anfragen, Zusagen und Absagen
- **Helfer-Pool** für alle Veranstaltungen, mit Import aus Excel sowie Import und Export als YAML, auch mit Profil
- **Stationen und Profile:** Altersgrenzen, Wünsche und bisherige Einsätze helfen beim Einteilen
- **Vorlagen** für wiederkehrende Veranstaltungen
- **Freigabe und Infomail:** öffentlicher Link zum Plan und E-Mail im Vereinsdesign mit den eigenen Schichten, Kalenderdateien und PDF-Anhängen
- **Rollen und Rechte** für Administration, Planung und Helfer
- **Protokoll** je Veranstaltung und für die Administration: wer hat wann was angefragt, zugesagt oder geändert
- **HTTPS** mit automatischem Let's-Encrypt-Zertifikat

<img src="docs/bilder/anfrage-handy.png" alt="Anfrage auf dem Handy: Zu- und Absage für zwei Schichten" width="280">

## Schnellstart

Du brauchst einen Linux-Server (amd64) mit Docker, eine Domain, die auf ihn zeigt, und die offenen Ports 80 und 443. Jeden Schritt ausführlich erklärt die [Installationsanleitung](docs/installation.md).

```bash
mkdir eventdispo && cd eventdispo
curl -fLO https://github.com/geckigek/EventDispo/releases/latest/download/docker-compose.prod.yml

cat > .env <<EOF
COMPOSE_FILE=docker-compose.prod.yml
COMPOSE_PROFILES=https
DOMAIN=dispo.example.org
APP_URL=https://\${DOMAIN}
POSTGRES_PASSWORD=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 32)
ADMIN_EMAIL=admin@example.org
ADMIN_PASSWORD='bitte-aendern'
EOF
chmod 600 .env

nano .env               # DOMAIN, ADMIN_EMAIL und ADMIN_PASSWORD anpassen
docker compose up -d
```

Nach etwa einer Minute ist EventDispo unter deiner Domain erreichbar.

## Dokumentation

| Anleitung | Inhalt |
|---|---|
| [Installation](docs/installation.md) | Vom leeren Server bis zur ersten Anmeldung |
| [Konfiguration](docs/konfiguration.md) | Alle Einstellungen, E-Mail-Versand, Rollen und Rechte |
| [HTTPS und Reverse Proxy](docs/https.md) | Let's Encrypt, eigener Proxy, Betrieb ohne Internetzugang |
| [Betrieb](docs/betrieb.md) | Aktualisieren, sichern, wiederherstellen, umziehen, Passwort zurücksetzen |
| [Fehlerbehebung](docs/fehlerbehebung.md) | Häufige Probleme und ihre Lösung |
| [KI-Anbindung](docs/ki-anbindung.md) | Claude, ChatGPT oder eine lokale KI verbinden |
| [Entwicklung](docs/entwicklung.md) | Lokale Umgebung und Veröffentlichung neuer Versionen |

## Hilfe und Fehler melden

Schau zuerst in die [Fehlerbehebung](docs/fehlerbehebung.md). Hilft das nicht, eröffne ein [Issue](https://github.com/geckigek/EventDispo/issues) mit der verwendeten Version (steht unten in der Seitenleiste) und der Fehlermeldung. Entferne vorher Passwörter, E-Mail-Adressen und andere persönliche Daten aus Protokollen.

## Lizenz

[MIT](LICENSE)
