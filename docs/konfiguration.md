# Konfiguration

Grundlegende Einstellungen stehen in der Datei `.env` auf dem Server. Alles Weitere stellst du in der Anwendung unter *Administration* ein.

## Die Datei .env

Die Datei liegt im selben Ordner wie `docker-compose.prod.yml`. Nach einer Änderung übernimmt `docker compose up -d` die neuen Werte.

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `APP_URL` | ja | Vollständige öffentliche Adresse, z. B. `https://dispo.example.org`. Wird für Links in E-Mails verwendet. |
| `POSTGRES_PASSWORD` | ja | Passwort der Datenbank, nur Buchstaben und Ziffern. Nach dem ersten Start nicht mehr ändern. |
| `SESSION_SECRET` | ja | Zufälliger Wert mit mindestens 32 Zeichen, der Anmeldungen schützt. Verschlüsselt außerdem das gespeicherte SMTP-Passwort. Wird er geändert, müssen sich alle neu anmelden, und das SMTP-Passwort muss neu eingegeben werden. |
| `ADMIN_EMAIL` | beim ersten Start | E-Mail-Adresse des ersten Administrators |
| `ADMIN_PASSWORD` | beim ersten Start | Passwort dazu, mindestens 10 Zeichen |
| `COMPOSE_FILE` | empfohlen | `docker-compose.prod.yml`. Ohne diese Zeile musst du bei jedem Befehl `-f docker-compose.prod.yml` angeben. |
| `COMPOSE_PROFILES` | für Let's Encrypt | `https` schaltet den mitgelieferten Caddy-Dienst ein. |
| `DOMAIN` | für Let's Encrypt | Domain ohne `https://`, z. B. `dispo.example.org` |
| `EVENTDISPO_IMAGE` | nein | Legt die [verwendete Version](betrieb.md#version-festlegen) fest, z. B. `geckii/eventdispo:0.3`. Standard ist `latest`. |

`ADMIN_EMAIL` und `ADMIN_PASSWORD` wirken nur, solange es noch keinen Administrator gibt. Ein vorhandenes Passwort lässt sich damit nicht ändern, siehe [Passwort zurücksetzen](betrieb.md#passwort-zurücksetzen).

Die `.env` enthält Geheimnisse. Gib sie nicht weiter und schränke den Zugriff mit `chmod 600 .env` ein.

## E-Mail-Versand

Ohne SMTP-Einstellungen verschickt EventDispo keine E-Mails. Trag sie unter *Administration → E-Mail (SMTP)* ein:

| Feld | Beispiel |
|---|---|
| SMTP-Server | `smtp.example.org` |
| Port und Verschlüsselung | `587` mit STARTTLS oder `465` mit SSL |
| Absender | `Musterverein <dispo@example.org>` |
| Benutzername und Passwort | Zugangsdaten des Postfachs |

Die Werte nennt dein E-Mail-Anbieter, meist unter dem Stichwort „SMTP“ oder „E-Mail-Programm einrichten“. Ein Benutzername ist Pflicht. Manche Anbieter verlangen statt des normalen Passworts ein eigenes App-Passwort.

Speichere die Einstellungen und schick dir auf derselben Seite eine **Testmail**. Landet sie im Spam-Ordner, muss die Absenderadresse zum Postfach passen, und für die Domain sollten SPF und DKIM eingerichtet sein. Auch dabei hilft der E-Mail-Anbieter.

Hinweise:

- `SMTP_*`-Werte in der `.env` werden von `docker-compose.prod.yml` nicht an die Anwendung weitergegeben. Maßgeblich sind die Einstellungen in der Anwendung.
- Das SMTP-Passwort wird verschlüsselt gespeichert (ab Version 0.5). Der Schlüssel stammt aus `SESSION_SECRET` in der `.env`. Wer Datenbank und `.env` hat, kann es also lesen. Verwende am besten ein eigenes Postfach nur für EventDispo.
- Sicherungen aus Versionen vor 0.5 enthalten das Passwort noch im Klartext. Ändere es beim E-Mail-Anbieter, falls solche Sicherungen in fremde Hände gelangt sein könnten.

## Rollen und Rechte

Konten legst du unter *Administration → Benutzer* an. Teile das Passwort der Person auf sicherem Weg mit, sie kann es unter *Mein Konto* ändern. Vergessene Passwörter setzt du ebenfalls hier zurück.

| Recht | Administrator | Eventplaner | Event-Admin | Helfer |
|---|:---:|:---:|:---:|:---:|
| Helfer-Pool einsehen | ✓ | ✓ | – | – |
| Helfer-Pool bearbeiten | ✓ | ✓ | – | – |
| Helfer aus Excel importieren | ✓ | ✓ | – | – |
| Veranstaltungen anlegen | ✓ | ✓ | ✓ | – |
| Schichtplan eigener Veranstaltungen bearbeiten | ✓ | ✓ | ✓ | – |
| Status eigener Veranstaltungen weiterschalten | ✓ | – | ✓ | – |
| Status eigener Veranstaltungen zurücksetzen | ✓ | ✓ | ✓ | – |
| Eigene Veranstaltungen löschen | ✓ | – | ✓ | – |
| Benutzer, Rechte, E-Mail, HTTPS und Branding verwalten | ✓ | – | – | – |

Die Tabelle zeigt die Voreinstellung. Außer für Administratoren kannst du die Rechte unter *Administration → Rollen & Rechte* ändern. Administratoren dürfen immer alles, auch bei fremden Veranstaltungen. Das Weiterschalten des Status hängt fest an der Rolle, das Zurücksetzen am Recht, den Schichtplan zu bearbeiten.

**Beim Status verklickt?** In der Übersicht der Veranstaltung führt „Status zurücksetzen“ auf jeden früheren Status. Einteilungen und die Freigabe des Schichtplans bleiben dabei unverändert, bereits verschickte E-Mails werden nicht zurückgerufen.

**Brauchen Helfer ein Konto?** Nein. Wer nur angefragt wird, antwortet über den Link in der E-Mail. Ein Konto mit der Rolle Helfer ist sinnvoll, wenn sich jemand selbst für Schichten anmelden oder freigegebene Pläne in der Anwendung ansehen soll.

Für die Selbstanmeldung muss das Konto mit einem Eintrag im Helfer-Pool verknüpft sein. Das geschieht automatisch, wenn beide dieselbe E-Mail-Adresse haben, sonst verknüpfst du sie unter *Administration → Benutzer*. Anmelden können sich Helfer, solange die Veranstaltung den Status „Anmeldung offen“ hat.

## Helfer aus Excel importieren

Unter *Helfer* lassen sich Personen aus einer `.xlsx`- oder `.xls`-Datei übernehmen. Gelesen wird das erste Tabellenblatt, die erste Zeile enthält die Überschriften:

| Name | E-Mail | Telefon |
|---|---|---|
| Erika Mustermann | erika.mustermann@example.com | 030 23125001 |

- **Name und E-Mail sind Pflicht.** Unvollständige Zeilen werden übersprungen und nach dem Import gemeldet.
- Die Telefonnummer ist optional.
- Gibt es die E-Mail-Adresse schon, aktualisiert der Import den vorhandenen Eintrag.

Als Vorlage kannst du [HelferExample.xlsx](../HelferExample.xlsx) verwenden.

## Logo und Favicon

Unter *Administration → Branding* lädst du Logo und Favicon hoch, jeweils höchstens 2 MB. Für das Logo eignet sich PNG oder JPEG am besten: SVG und WebP werden in der Anwendung angezeigt, aber nicht in E-Mails eingebettet.
