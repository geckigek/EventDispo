# EventDispo

Personaldisposition und Schichtplanung für Vereinsveranstaltungen.

## Installation mit Docker

Voraussetzung: Docker mit Compose auf einem amd64-Server und ein Reverse Proxy mit HTTPS (z. B. Caddy, Traefik oder nginx), der auf `127.0.0.1:3000` weiterleitet. Ohne HTTPS funktioniert die Anmeldung nicht, außer beim Test über `http://localhost:3000`.

1. `docker-compose.prod.yml` aus dem [neuesten Release](https://github.com/geckigek/EventDispo/releases/latest) herunterladen.
2. Daneben eine Datei `.env` anlegen:

   ```env
   # Beide Werte z. B. mit "openssl rand -hex 32" erzeugen.
   # Das Datenbankpasswort darf nur Buchstaben und Ziffern enthalten.
   POSTGRES_PASSWORD=
   SESSION_SECRET=

   # Öffentliche Adresse, wird für Links in E-Mails verwendet
   APP_URL=https://dispo.example.org

   # Erster Administrator, wird nur angelegt, solange es noch keinen gibt (Passwort: mindestens 10 Zeichen)
   ADMIN_EMAIL=
   ADMIN_PASSWORD=
   ```

3. Starten:

   ```bash
   docker compose -f docker-compose.prod.yml up -d
   ```

Den E-Mail-Versand richtest du nach der Anmeldung unter Admin → SMTP / E-Mail ein.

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
