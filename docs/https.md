# HTTPS und Reverse Proxy

EventDispo braucht HTTPS. Ohne Verschlüsselung funktioniert die Anmeldung nicht, außer unter `http://localhost:3000` auf demselben Rechner. Ein Zertifikat schützt die gesamte Anwendung, also Oberfläche und Schnittstellen.

| Situation | Lösung |
|---|---|
| Ports 80 und 443 sind frei | [Mitgelieferter Caddy-Dienst](#lets-encrypt-mit-caddy) (empfohlen) |
| Es läuft schon nginx, Traefik oder ein anderer Proxy | [Eigener Reverse Proxy](#eigener-reverse-proxy) |
| Der Server ist nicht aus dem Internet erreichbar | [Nur im internen Netz](#nur-im-internen-netz) |

## Let's Encrypt mit Caddy

Trag in die `.env` ein:

```env
COMPOSE_PROFILES=https
DOMAIN=dispo.example.org
APP_URL=https://${DOMAIN}
```

Starte danach mit `docker compose up -d`. Caddy holt das Zertifikat von Let's Encrypt, erneuert es automatisch und leitet `http://` auf `https://` um.

Voraussetzungen:

- Der DNS-Eintrag der Domain zeigt auf den Server.
- Die Ports 80 und 443 sind aus dem Internet erreichbar und nicht von einem anderen Programm belegt.

Ob alles stimmt, zeigt *Administration → Domain & HTTPS*. Die Seite prüft DNS-Eintrag, Zertifikat und Weiterleitung vom Server aus. Ob die Adresse auch von außen erreichbar ist, siehst du am sichersten mit dem Handy über das Mobilfunknetz.

Kommst du nicht bis zur Anmeldung, hilft das Protokoll:

```bash
docker compose logs caddy
```

> [!WARNING]
> Let's Encrypt begrenzt Fehlversuche und sperrt die Domain dann zeitweise. Behebe erst die Ursache, bevor du neu startest. Lösch das Volume `caddy_data` nicht, darin liegen Zertifikat und Schlüssel.

## Eigener Reverse Proxy

Lass `COMPOSE_PROFILES` und `DOMAIN` in der `.env` weg und trag nur die vollständige Adresse ein:

```env
APP_URL=https://dispo.example.org
```

War der Caddy-Dienst vorher eingeschaltet, entferne ihn einmalig, **bevor** du `COMPOSE_PROFILES` löschst:

```bash
docker compose rm -sf caddy
```

### Proxy direkt auf dem Server

Die Anwendung ist unter `127.0.0.1:3000` erreichbar. Beispiel für **nginx**, mit einem bereits vorhandenen Zertifikat:

```nginx
server {
    listen 443 ssl;
    server_name dispo.example.org;

    ssl_certificate     /etc/letsencrypt/live/dispo.example.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/dispo.example.org/privkey.pem;

    # Für den Upload von Logos und Excel-Dateien
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name dispo.example.org;
    return 301 https://$host$request_uri;
}
```

Beispiel für ein vorhandenes **Caddy**:

```caddyfile
dispo.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

### Proxy in Docker

Läuft der Proxy selbst in einem Container, etwa Nginx Proxy Manager oder Traefik, erreicht er `127.0.0.1:3000` nicht. Verbinde EventDispo dann mit dem Docker-Netz des Proxys. Leg dazu neben der Compose-Datei die Datei `proxy-netz.yml` an:

```yaml
services:
  app:
    networks:
      default:
      proxy:
        aliases: [eventdispo]

networks:
  proxy:
    external: true
    # Name des Netzes, in dem dein Proxy läuft (siehe "docker network ls")
    name: proxy
```

Binde sie in der `.env` ein und starte neu:

```env
COMPOSE_FILE=docker-compose.prod.yml:proxy-netz.yml
```

```bash
docker compose up -d
```

Als Ziel trägst du im Proxy `http://eventdispo:3000` ein. Deine Anpassung bleibt erhalten, wenn du später die `docker-compose.prod.yml` aktualisierst.

## Nur im internen Netz

Der mitgelieferte Caddy-Dienst kann für rein interne Server kein Zertifikat holen, weil Let's Encrypt die Domain über das Internet prüft. Möglich ist ein eigener Reverse Proxy, der die Domain per DNS-Eintrag nachweist („DNS-Challenge“) oder ein Zertifikat einer internen Zertifizierungsstelle verwendet.

Bedenke dabei: Helfer öffnen die Links aus den E-Mails meist von zu Hause oder unterwegs. Ist der Server nur intern erreichbar, können sie nicht antworten.
