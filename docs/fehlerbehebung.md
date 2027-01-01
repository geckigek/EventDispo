# Fehlerbehebung

Verschaff dir zuerst einen Überblick, im Ordner mit der `docker-compose.prod.yml`:

```bash
docker compose ps -a
docker compose logs --tail 50 app
docker compose logs --tail 50 caddy
```

## Start

### „required variable … is missing a value: fehlt“

In der `.env` fehlt der genannte Wert, oder die Datei liegt nicht im aktuellen Ordner. Pflicht sind `APP_URL`, `POSTGRES_PASSWORD` und `SESSION_SECRET`.

### „no configuration file provided: not found“

Du bist nicht im richtigen Ordner, oder in der `.env` fehlt `COMPOSE_FILE=docker-compose.prod.yml`.

### „port is already allocated“ oder „address already in use“

Ein anderes Programm belegt den Port, bei 80 und 443 meist ein Webserver. Welches es ist, zeigt:

```bash
sudo ss -ltnp | grep -E ':(80|443|3000) '
```

Beende es oder nutze es als [eigenen Reverse Proxy](https.md#eigener-reverse-proxy).

### „exec format error“ oder „no matching manifest“

Der Server hat einen ARM-Prozessor. EventDispo gibt es derzeit nur für amd64.

### „Es gibt noch keinen Administrator“

Trag in der `.env` `ADMIN_EMAIL` und `ADMIN_PASSWORD` mit mindestens 10 Zeichen ein und führe `docker compose up -d` aus.

### „Authentication failed against database server“

`POSTGRES_PASSWORD` wurde nach dem ersten Start geändert. Trag den ursprünglichen Wert wieder ein und führe `docker compose up -d` aus.

### „DOMAIN fehlt in der .env“

Der Caddy-Dienst ist eingeschaltet, aber `DOMAIN` ist leer. Trag die Domain ein oder entferne `COMPOSE_PROFILES=https`, wenn du einen eigenen Proxy nutzt.

## HTTPS

### Die Seite ist nicht erreichbar

Prüfe der Reihe nach:

1. Zeigt die Domain auf den Server? `getent ahosts dispo.example.org`
2. Laufen `app` und `caddy`? `docker compose ps`
3. Sind die Ports 80 und 443 beim Hosting-Anbieter, im Router und in der Firewall freigegeben?

### Der Browser meldet ein ungültiges Zertifikat oder einen SSL-Fehler

Caddy hat noch kein Zertifikat erhalten. Direkt nach dem Start ist das für etwa eine Minute normal. Danach steht die Ursache in `docker compose logs caddy`:

| Hinweis im Protokoll | Ursache |
|---|---|
| `NXDOMAIN` oder `no valid A records` | Der DNS-Eintrag fehlt oder gilt noch nicht. |
| `timeout` oder `connection refused` | Port 80 oder 443 ist von außen nicht erreichbar. |
| `unauthorized` | Die Domain zeigt auf einen anderen Server, oft wegen eines alten AAAA-Eintrags. |
| `too many` oder `rateLimited` | Zu viele Fehlversuche. Behebe die Ursache und warte die genannte Zeit ab. |

### „502 Bad Gateway“ oder leere Seite mit Fehler 502

Der Proxy läuft, erreicht aber die Anwendung nicht. Kurz nach dem Start ist das normal. Bleibt es dabei, hilft `docker compose logs app`. Läuft dein eigener Proxy in einem Container, lies [Proxy in Docker](https.md#proxy-in-docker).

## Anmeldung

### Nach der Anmeldung erscheint wieder die Anmeldeseite

Die Seite wurde über `http://` geöffnet. Die Anmeldung funktioniert nur über `https://`. Ausnahme ist `http://localhost:3000` auf demselben Rechner.

### „E-Mail oder Passwort ungültig“

Der Wert von `ADMIN_PASSWORD` gilt nur beim allerersten Start, spätere Änderungen in der `.env` bleiben wirkungslos. Setz das Passwort wie unter [Passwort zurücksetzen](betrieb.md#passwort-zurücksetzen) beschrieben neu.

### „Zu viele Anmeldeversuche“

Nach 10 Fehlversuchen für ein Konto ist die Anmeldung von dieser Adresse aus gesperrt. Warte die angezeigte Zeit ab, höchstens 15 Minuten. Setzt ein Administrator das Passwort zurück, endet die Sperre sofort. Notfalls hebt `docker compose restart app` alle Sperren auf.

Sind viele Personen gleichzeitig betroffen, gibt ein eigener Reverse Proxy vermutlich die Adresse der Besucher nicht weiter. Er muss den Header `X-Forwarded-For` setzen, siehe [Beispiel für nginx](https.md#proxy-direkt-auf-dem-server).

## E-Mail

### Es kommen keine E-Mails an

1. Sende unter *Administration → E-Mail (SMTP)* eine Testmail. Die Seite zeigt die Fehlermeldung des Mailservers an.
2. Steht im Protokoll „SMTP nicht konfiguriert“, fehlen Server oder Benutzername in den Einstellungen.
3. Meldet die Testmail Erfolg, sieh im Spam-Ordner nach.

| Fehler | Mögliche Lösung |
|---|---|
| Zeitüberschreitung | Port und Verschlüsselung prüfen. Manche Hosting-Anbieter sperren ausgehende E-Mails und schalten sie nur auf Anfrage frei. |
| Anmeldung abgelehnt | Benutzername und Passwort prüfen, eventuell ist ein App-Passwort nötig. |
| Absender abgelehnt | Die Absenderadresse muss zum Postfach gehören. |

### „Das gespeicherte SMTP-Passwort ist nicht mehr lesbar“

`SESSION_SECRET` in der `.env` wurde geändert, zum Beispiel beim Umzug ohne die alte `.env`. Gib das Passwort unter *Administration → E-Mail (SMTP)* neu ein.

### „Passwort vergessen“ verschickt keine E-Mail

Die Seite verrät absichtlich nicht, ob es ein Konto zu der Adresse gibt. Prüfe unter *Administration → Benutzer*, ob die Adresse stimmt. Pro Adresse werden höchstens drei E-Mails in 15 Minuten verschickt. Kommt auch die Testmail nicht an, gelten die Hinweise unter [Es kommen keine E-Mails an](#es-kommen-keine-e-mails-an).

### Links in E-Mails führen zur falschen Adresse

`APP_URL` in der `.env` stimmt nicht. Korrigiere den Wert und führe `docker compose up -d` aus. Bereits verschickte E-Mails ändern sich dadurch nicht.

## Hilfe holen

Hilft das alles nicht, eröffne ein [Issue](https://github.com/geckigek/EventDispo/issues) und gib an:

- die verwendete Version (`docker compose images`)
- was du getan hast und was passiert ist
- die passenden Zeilen aus dem Protokoll

Entferne vorher Passwörter, E-Mail-Adressen, Domains und andere persönliche Angaben. Veröffentliche niemals deine `.env`.
