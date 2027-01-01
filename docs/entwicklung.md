# Entwicklung

EventDispo ist eine Next.js-Anwendung in TypeScript mit Prisma und PostgreSQL. Oberfläche und API liegen gemeinsam unter `src/app`.

## Lokale Umgebung

Voraussetzungen sind Node.js 22 und Docker für die Datenbank.

```bash
git clone https://github.com/geckigek/EventDispo.git
cd EventDispo
cp .env.example .env
docker compose up -d        # startet nur PostgreSQL
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Die Anwendung läuft dann unter `http://localhost:3000`.

> [!WARNING]
> `npm run db:seed` legt Demo-Konten mit öffentlich bekannten Passwörtern an, z. B. `admin@example.com` / `admin123`. Führe den Befehl nie auf einem echten Server aus.

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Produktions-Build |
| `npm run lint` | Code prüfen |
| `npx tsc --noEmit` | Typen prüfen |
| `npm run db:migrate` | Migration nach einer Änderung an `prisma/schema.prisma` erzeugen |
| `npm run db:studio` | Datenbank im Browser ansehen |

## Docker-Image selbst bauen

```bash
docker build -t eventdispo:lokal .
```

Mit `EVENTDISPO_IMAGE=eventdispo:lokal` in der `.env` verwendet `docker-compose.prod.yml` dieses Image.

## Automatische Tests

Bei jedem Push auf `main` und jedem Pull Request baut GitHub Actions das Image, startet es und prüft Anmeldung und HTTPS. Der Ablauf steht in [docker.yml](../.github/workflows/docker.yml).

## Neue Version veröffentlichen

Sobald die Änderungen auf `main` liegen und der Test grün ist:

```bash
npm version minor          # oder patch / major: erzeugt Commit und Tag
git push --follow-tags
```

Für das Tag veröffentlicht GitHub Actions das Image auf Docker Hub und legt das GitHub-Release mit der Compose-Datei an. Dafür müssen im Repository das Secret `DOCKERHUB_TOKEN` und die Variable `DOCKERHUB_USERNAME` hinterlegt sein.
