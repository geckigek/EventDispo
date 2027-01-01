# EventDispo

Personaldisposition und Schichtplanung für Vereinsveranstaltungen.

## Installation mit Docker

Voraussetzungen:

- Docker mit Compose auf einem amd64-Server
- eine Domain oder Subdomain, deren DNS-Eintrag auf den Server zeigt
- die Ports 80 und 443 sind aus dem Internet erreichbar

Das HTTPS-Zertifikat holt und erneuert der mitgelieferte Caddy-Dienst automatisch über Let's Encrypt. Du hast schon einen Reverse Proxy? Dann siehe [Eigener Reverse Proxy](#eigener-reverse-proxy).

1. `docker-compose.prod.yml` aus dem [neuesten Release](https://github.com/geckigek/EventDispo/releases/latest) herunterladen.
2. Daneben eine Datei `.env` anlegen:

   ```env
   # Beide Werte z. B. mit "openssl rand -hex 32" erzeugen.
   # Das Datenbankpasswort darf nur Buchstaben und Ziffern enthalten.
   POSTGRES_PASSWORD=
   SESSION_SECRET=

   # Domain der Anwendung, ohne https://
   DOMAIN=dispo.example.org
   # HTTPS über den mitgelieferten Caddy-Dienst einschalten
   COMPOSE_PROFILES=https
   # Öffentliche Adresse, wird für Links in E-Mails verwendet
   APP_URL=https://${DOMAIN}

   # Erster Administrator, wird nur angelegt, solange es noch keinen gibt (Passwort: mindestens 10 Zeichen)
   ADMIN_EMAIL=
   ADMIN_PASSWORD=
   ```

3. Starten:

   ```bash
   docker compose -f docker-compose.prod.yml up -d
   ```

Nach etwa einer Minute ist die Anwendung unter `https://` und deiner Domain erreichbar. Den E-Mail-Versand richtest du nach der Anmeldung unter Admin → SMTP / E-Mail ein.

### Wenn HTTPS nicht funktioniert

Unter Admin → Domain & HTTPS siehst du, ob Domain, Zertifikat und Weiterleitung in Ordnung sind. Kommst du noch nicht auf die Seite, steht die Ursache im Protokoll von Caddy:

```bash
docker compose -f docker-compose.prod.yml logs caddy
```

Meist zeigt die Domain noch nicht auf den Server, oder Port 80 bzw. 443 ist durch eine Firewall, den Router oder einen anderen Webserver blockiert. Bei mehreren Fehlversuchen sperrt Let's Encrypt die Domain zeitweise. Behebe deshalb erst die Ursache, bevor du neu startest.

### Eigener Reverse Proxy

Lass `DOMAIN` und `COMPOSE_PROFILES` in der `.env` weg, trag die vollständige Adresse als `APP_URL` ein (z. B. `https://dispo.example.org`) und leite deinen Proxy auf `127.0.0.1:3000` weiter. Der Proxy muss HTTPS anbieten. Ohne HTTPS funktioniert die Anmeldung nicht, außer beim Test über `http://localhost:3000`.

### Aktualisieren

Vorher die Datenbank sichern. Änderungen am Datenbankschema werden beim Start automatisch angewendet.

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U eventdispo eventdispo > backup.sql
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## Entwicklung

Voraussetzung: Node.js 22 und Docker (für PostgreSQL).

```bash
cp .env.example .env
docker compose up -d
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Der Seed legt Demo-Konten mit bekannten Passwörtern an (z. B. `admin@example.com` / `admin123`) und ist nur für die Entwicklung gedacht.

## Release veröffentlichen

```bash
npm version minor   # erhöht die Version, erzeugt Commit und Tag vX.Y.Z
git push --follow-tags
```

GitHub Actions baut und testet das Image, veröffentlicht es auf Docker Hub und legt das GitHub-Release an.

## Lizenz

[MIT](LICENSE)
