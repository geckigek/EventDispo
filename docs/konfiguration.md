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
| Helfer importieren (Excel, YAML) | ✓ | ✓ | – | – |
| Veranstaltungen anlegen | ✓ | ✓ | ✓ | – |
| Schichtplan und Status aller Veranstaltungen bearbeiten | ✓ | ✓ | ✓ | – |
| Eigene Veranstaltungen löschen | ✓ | – | ✓ | – |
| Benutzer, Rechte, E-Mail, HTTPS und Branding verwalten | ✓ | – | – | – |

Die Tabelle zeigt die Voreinstellung. Außer für Administratoren kannst du die Rechte unter *Administration → Rollen & Rechte* ändern. Administratoren dürfen immer alles, auch fremde Veranstaltungen löschen. Wer den Schichtplan bearbeiten darf, darf auch den Status ändern.

**Wer sieht welche Veranstaltung?** Eventplaner und Event-Admins sehen alle Veranstaltungen und planen sie gemeinsam, auch solche, die es schon vor ihrem Konto gab. Die Mails zu Anfragen und Absagen bekommt weiterhin nur, wer die Veranstaltung angelegt hat.

**Beim Status verklickt?** In der Übersicht der Veranstaltung führt „Status zurücksetzen“ auf jeden früheren Status. Einteilungen und die Freigabe des Schichtplans bleiben dabei unverändert, bereits verschickte E-Mails werden nicht zurückgerufen.

**Brauchen Helfer ein Konto?** Nein. Wer nur angefragt wird, antwortet über den Link in der E-Mail. Ein Konto mit der Rolle Helfer ist sinnvoll, wenn sich jemand selbst für Schichten anmelden oder freigegebene Pläne in der Anwendung ansehen soll.

Für die Selbstanmeldung muss das Konto mit einem Eintrag im Helfer-Pool verknüpft sein. Das geschieht automatisch, wenn beide dieselbe E-Mail-Adresse haben, sonst verknüpfst du sie unter *Administration → Benutzer*. Anmelden können sich Helfer, solange die Veranstaltung den Status „Anmeldung offen“ hat.

Für den allgemeinen Auf- und Abbau wählst du in der Veranstaltung unter *Einstellungen → Tage & Modi* die passende Art des Tages. Dort legst du auch fest, ob sich Helfer selbst eintragen dürfen oder nur die Planung einteilt. Die Anmeldungen siehst du im Schichtplan.

**Was sehen Helfer im Schichtplan?** Freie Plätze und die eigenen Schichten. Plätze anderer erscheinen nur als „Belegt“, ohne Namen und ohne Unterschied zwischen angefragt und zugesagt, auch im PDF. Der öffentliche Link aus der Freigabe und der Schichtplan im Anhang der Infomail enthalten dagegen alle Namen.

**Mehrere Personen um einen Platz fragen:** Klicke im Schichtplan auf einen freien Platz und wähle *Mehrere Personen fragen*. Alle bekommen eine E-Mail, die erste Zusage bekommt den Platz. Bis dahin steht am Platz, wer gefragt ist. Die Links gelten sieben Tage. Der frühere Reiter *E-Mail-Vorschläge* entfällt, bereits verschickte Links daraus funktionieren weiter.

**Wer hat was gemacht?** Jede Veranstaltung hat einen Reiter *Protokoll*: Anfragen, Zu- und Absagen, Einteilungen und Änderungen mit Zeitpunkt und Person. Sehen können es alle, die den Schichtplan bearbeiten dürfen. Unter *Administration → Protokoll* sehen Administratoren zusätzlich Anmeldungen, Kontoänderungen und Einstellungen über alle Veranstaltungen. Beide lassen sich nach Text, Aktion und Zeitraum filtern.

Einträge werden nach einem Jahr gelöscht. IP-Adressen und Passwörter werden nicht gespeichert. Löschst du jemanden aus dem Helfer-Pool, steht im Protokoll statt des Namens „Gelöschte Person“. Informiere eure Mitglieder in der Datenschutzerklärung über das Protokoll.

**Was zeigt die Glocke?** Unter *Zu erledigen* stehen offene Anfragen, bis jemand sie beantwortet: für die Planung die Anfragen von Helfern, für Helfer die Anfragen der Planung. Unter *Neuigkeiten* stehen Zusagen, Ablehnungen und Absagen der letzten 90 Tage. Die Planungsmeldungen sehen alle, die den Schichtplan bearbeiten dürfen, nicht nur, wer die Veranstaltung angelegt hat. E-Mails werden unabhängig davon verschickt.

## Stationen und Helferprofile

Mit diesen Angaben findest du schneller die passende Person für eine Schicht. Sie sind freiwillig, ohne sie funktioniert die Planung wie gewohnt.

1. **Stationen anlegen:** Unter *Veranstaltungen → Stationen* stehen alle Stationsnamen aus deinen Schichtplänen und Vorlagen. Übernimm sie in den Katalog und ordne gleichbedeutende Namen derselben Station zu, zum Beispiel „Theke“ und „Ausschank“. Groß- und Kleinschreibung spielt keine Rolle.
2. **Altersgrenze setzen:** Je Station „Ab 16“ oder „Ab 18“, zum Beispiel für den Ausschank.
3. **Profile pflegen:** Unter *Helfer → Profil* trägst du Altersstufe und Wünsche ein („Gern“ oder „Bitte nicht“). Das Alter kannst du auch für mehrere Personen auf einmal setzen: in der Liste anhaken, dann „Alter setzen“.

**Tags für Vorlieben:** Im Profil kannst du frei gewählte Tags vergeben, zum Beispiel „Ofen“, „Teig“, „Bier“ oder „Kasse“. Trag denselben Tag unter *Veranstaltungen → Stationen* bei den passenden Stationen ein. Steht der Tag schon als ganzes Wort im Namen der Station, ist das nicht nötig: „Ofen“ passt von selbst zu „Ofen 2“, aber nicht zu „Ofenkartoffel“. Eine Station kann mehrere Tags haben, ein gemeinsamer reicht. Tags sind für Vorlieben und Fähigkeiten gedacht, Angaben zur Gesundheit gehören nicht hinein.

Beim Einteilen zeigt die Personensuche im Schichtplan passende Tags, Wünsche und bisherige Einsätze an der Station. Als Einsatz zählt jede zugesagte Schicht an einem vergangenen Tag.

**So wirkt die Altersgrenze:** Wer als zu jung eingetragen ist, lässt sich nicht einteilen oder anfragen und kann sich nicht selbst anmelden. Ist das Alter nicht bekannt, fragt EventDispo bei der Planung nach. Bereits eingeteilte Personen bleiben eingeteilt, wenn du eine Grenze nachträglich setzt. Die Altersstufe ändert sich nicht von selbst, passe sie nach einem Geburtstag an.

**Andere Zeiten nach einer Absage:** Wer über den Link in einer E-Mail absagt, kann danach freiwillig angeben, an welchen Tagen und zu welchen Uhrzeiten er oder sie stattdessen Zeit hätte. Du bekommst eine E-Mail, und die Angaben stehen im Schichtplan über dem jeweiligen Tag. Klickst du dort auf einen freien Platz, schlägt EventDispo die Personen vor, deren Zeit zur ganzen Schicht passt. Die Anfrage schickst du wie gewohnt selbst ab.

Altersstufe, Tags, Wünsche und Zeiten sehen nur Personen, die planen, nicht die Helfer.

## Plan vorschlagen lassen

Im Schichtplan sucht „Plan vorschlagen“ für die freien Plätze des gewählten Tages passende Personen aus dem Helfer-Pool. Hast du einen Bereich ausgewählt, gilt der Vorschlag nur für diesen. Du kannst jede Person im Vorschlag austauschen oder den Platz frei lassen. Erst mit „In den Plan übernehmen“ wird gespeichert, und auch dann geht noch keine E-Mail raus: Die [Anfragen](#anfragen-verschicken) schickst du selbst ab.

**Nicht vorgeschlagen wird**, wer

- zur selben Zeit schon eine Schicht oder eine offene Anfrage bei dieser Veranstaltung hat,
- für die Station zu jung ist oder dessen Alter bei einer Station mit Altersgrenze nicht bekannt ist,
- für diese Schicht oder Uhrzeit abgesagt hat. Hat die Person danach andere Zeiten angegeben, gelten nur diese.

**Bevorzugt wird** in dieser Reihenfolge, wer die Zeit selbst angeboten hat, gern an der Station ist oder einen passenden Tag hat, oder dort schon eingesetzt war. Ein passender Tag zählt so viel wie „Gern“, ein „Bitte nicht“ für die Station geht aber vor. Bei gleicher Eignung kommt zuerst dran, wer bei dieser Veranstaltung weniger Schichten hat. Wer „Bitte nicht“ angegeben hat, wird nur vorgeschlagen, wenn sonst niemand bleibt. Besetzte Plätze gehen vor Wünschen: Bliebe sonst ein Platz leer, teilt der Vorschlag jemanden auch an einer weniger passenden Station ein. Eine Höchstzahl an Schichten gibt es nicht.

Ausgenommen sind Plätze mit offener Anfrage und die Bereiche „Allgemeiner Aufbau“ und „Allgemeiner Abbau“, die für die Selbstanmeldung gedacht sind. Der Vorschlag entsteht auf deinem Server nach festen Regeln, ohne KI und ohne Daten nach außen zu geben.

## Anfragen verschicken

Sind Personen eingeteilt, aber noch nicht angefragt, steht über dem Schichtplan **„Alle Anfragen verschicken“**. Du siehst zuerst, wer für welche Schichten angefragt wird, und bestätigst dann. Hast du einen Bereich ausgewählt, betrifft es nur die dort Eingeteilten.

Jede Person bekommt eine einzige E-Mail mit allen Schichten, für die sie bei dieser Veranstaltung noch nicht angefragt ist, auch an anderen Tagen. Einzelne Personen fragst du mit „Anfrage senden“ direkt am Platz an.

Kann eine E-Mail nicht verschickt werden, nennt EventDispo die Person, und ihr Platz bleibt als nicht angefragt stehen. Nach drei Fehlern hintereinander bricht der Versand ab, weil dann meist der Mailserver das Problem ist.

## Nachrücken nach einer Absage

Sagt jemand eine Schicht ab, kann EventDispo selbst die nächste passende Person suchen. Du stellst das für jede Veranstaltung einzeln unter „Einstellungen“, „Absagen“ ein:

| Einstellung | Was nach einer Absage passiert |
|---|---|
| **Aus** (Standard) | Der Platz wird frei, du suchst selbst Ersatz. |
| **Ersatz vormerken** | Die nächste Person wird eingetragen, aber nicht angefragt. Du prüfst sie im Schichtplan und verschickst die Anfrage oder wählst jemand anderen. |
| **Ersatz automatisch anfragen** | Die nächste Person wird eingetragen und sofort per E-Mail angefragt, ohne dass du zustimmst. Sagt auch sie ab, ist die nächste dran, bis jemand zusagt oder niemand mehr passt. |

Wer die Veranstaltung angelegt hat, bekommt wie bisher zu jeder Absage eine E-Mail. Darin steht jetzt auch, wer nachrückt oder dass niemand gefunden wurde.

Es gelten die Regeln von [„Plan vorschlagen“](#plan-vorschlagen-lassen), mit zwei Unterschieden: Wer „Bitte nicht“ für die Station angegeben hat, rückt nie nach. Und wer bei dieser Veranstaltung schon einmal abgesagt hat, kommt erst nach allen anderen dran, außer er oder sie hat genau diese Zeit angeboten.

**Kein Ersatz gesucht wird**, wenn

- der Platz noch bei jemand anderem angefragt ist,
- die Schicht schon begonnen hat oder die Veranstaltung abgeschlossen ist,
- jemand eine E-Mail mit mehreren Schichten zur Auswahl ablehnt, denn dort war noch kein Platz fest vergeben,
- der Platz zu „Allgemeiner Aufbau“ oder „Allgemeiner Abbau“ gehört,
- du selbst jemanden aus dem Plan nimmst.

Antwortet die angefragte Person gar nicht, rückt niemand nach. Der Platz bleibt für sie vorgemerkt, bis du ihn im Schichtplan neu besetzt. Ohne eingerichteten [E-Mail-Versand](#e-mail-versand) wird Ersatz nur vorgemerkt.

## Mündliche Zusagen eintragen

Wer persönlich oder am Telefon zugesagt hat, braucht keine Anfrage per E-Mail: Klicke im Schichtplan auf den Platz, wähle die Person aus und dann „Zusage eintragen“. Auf Wunsch geht eine Bestätigung mit Absage-Link per E-Mail raus. Das geht auch, wenn die Anfrage schon verschickt ist und die Antwort am Telefon kommt. Die Person muss im Helfer-Pool stehen.

## Infomail an alle Eingeteilten

Ist die Planung abgeschlossen, schickst du unter „Freigabe & Infomail“ allen die wichtigsten Infos. Die Mail geht an jede Person mit mindestens einer festen Zusage und enthält:

- die eigenen Schichten und zu jeder eine Kalenderdatei (.ics), mit der sie sich in den Kalender übernehmen lässt,
- den Ort der Veranstaltung, auch als Ort in den Kalenderdateien,
- deine Texte: Einleitung, Infos zur Veranstaltung, Gruß und Fußzeile,
- auf Wunsch den Schichtplan einzelner Tage und eigene PDF-Dateien als Anhang, zum Beispiel ein Infoschreiben,
- einen Link zum Schichtplan, sofern du ihn freigegeben hast.

**Ort:** Du gibst ihn beim Anlegen der Veranstaltung an oder trägst ihn später auf ihrer Übersicht ein. Mit einer vollständigen Adresse können viele Kalender den Ort auf der Karte öffnen. Ohne Ort steht in der Kalenderdatei der Bereich, zum Beispiel „Küche“.

**Vorschau:** Neben dem Formular siehst du die fertige Mail für eine zufällig ausgewählte eingeteilte Person. „Andere Person“ zeigt ein weiteres Beispiel.

**Farben:** Logo und Farben stammen aus dem Logo unter „Administration“, „Branding“. EventDispo nimmt daraus die zwei häufigsten Farben. Weiß, Schwarz und Grau zählen nicht.

**Versand:** Verschicken kannst du nur im Status „Planung abgeschlossen“, danach wechselt er auf „Pläne verschickt“. Konnte die Mail an einzelne Personen nicht zugestellt werden, zeigt die Seite die Namen und du kannst es nur bei ihnen erneut versuchen. Wer noch nicht zugesagt hat, steht über dem Formular und bekommt keine Infomail.

Deine Texte werden für die Veranstaltung gespeichert. Verein, Gruß und Fußzeile übernimmt die nächste Veranstaltung als Vorgabe. Eigene PDF-Dateien werden nicht gespeichert und müssen vor dem Versand ausgewählt werden.

## Schichtplan als PDF

Im PDF sind Plätze gelb hinterlegt, deren Person noch nicht zugesagt hat. Gelb mit Kreuz bedeutet wie bisher, dass der Platz nicht benötigt wird. Eine Legende oben im PDF erklärt beides.

## Helfer aus Excel importieren

Unter *Helfer* lassen sich Personen aus einer `.xlsx`- oder `.xls`-Datei übernehmen. Gelesen wird das erste Tabellenblatt, die erste Zeile enthält die Überschriften:

| Vorname | Nachname | E-Mail | Telefon |
|---|---|---|---|
| Erika | Mustermann | erika.mustermann@example.com | 030 23125001 |

- **Nachname und E-Mail sind Pflicht.** Unvollständige Zeilen werden übersprungen und nach dem Import gemeldet.
- Vorname und Telefonnummer sind optional.
- Gibt es statt Vor- und Nachname nur eine Spalte „Name“, wird das letzte Wort zum Nachnamen. Zusätze wie „von“ oder „van der“ gehören dazu. Bei Doppelnamen ohne Bindestrich solltest du nachsehen.
- Gibt es die E-Mail-Adresse schon, aktualisiert der Import den vorhandenen Eintrag.

Als Vorlage kannst du [HelferExample.xlsx](../HelferExample.xlsx) verwenden.

## Helfer als YAML exportieren und importieren

Mit einer YAML-Datei sicherst du den Helfer-Pool, bearbeitest viele Einträge im Texteditor oder überträgst sie in eine andere EventDispo-Installation. Die Datei kann auch das Profil enthalten, also Altersstufe, Tags und Stationswünsche.

**Exportieren:** Unter *Helfer* im Kasten *YAML-Datei*. Ohne Auswahl werden alle exportiert, sonst nur die angehakten Personen. Eine einzelne Person exportierst du auch unter *Profil → Als YAML exportieren*.

**Importieren:** Im selben Kasten die Datei auswählen. Du siehst zuerst, wer neu ist, was sich ändert und welche Einträge fehlerhaft sind. Gespeichert wird erst nach deiner Bestätigung. Unter *Profil → Aus YAML laden* übernimmst du nur das Profil einer Person in das Formular und speicherst dort.

```yaml
version: 1
helfer:
  - vorname: Erika
    nachname: Mustermann
    email: erika.mustermann@example.com
    telefon: 030 23125001
    profil:
      alter: Ab 18
      tags: [Ofen, Kasse]
      gern: [Grill]
      bitte_nicht: [Theke]
```

- **Zugeordnet wird über die E-Mail-Adresse.** Gibt es sie schon, wird der Eintrag geändert, sonst neu angelegt. Gelöscht wird beim Import niemand.
- **Nachname und E-Mail sind Pflicht.** Fehlt ein anderes Feld, bleibt die bisherige Angabe stehen. Mit `null` oder `[]` löschst du sie.
- **alter** ist „Unter 16“, „16 oder 17“, „Ab 18“ oder `null` für nicht bekannt.
- **gern** und **bitte_nicht** enthalten Namen aus dem Stationskatalog. Fehlen dort Stationen, fragt dich die Vorschau, welche davon mit angelegt werden sollen. Dafür brauchst du das Recht „Veranstaltungen anlegen“. Wünsche zu den übrigen Stationen werden ausgelassen. Altersgrenzen und Stations-Tags stehen nicht in der Datei, trag sie danach unter *Veranstaltungen → Stationen* ein.
- Ist ein Eintrag mit einem Benutzerkonto verknüpft, ändern sich Name und Telefonnummer auch dort. Passwörter, Rollen und bisherige Einsätze stehen nicht in der Datei.

Exportieren kann, wer den Helfer-Pool einsehen darf. Der Import braucht das Recht „Helfer importieren“, für Profile zusätzlich „Helfer-Pool bearbeiten“. Beides steht im Protokoll.

Die Datei enthält unverschlüsselte persönliche Daten. Bewahre sie geschützt auf und lösche sie, wenn du sie nicht mehr brauchst. Eine vollständige [Datensicherung](betrieb.md#daten-sichern) ersetzt sie nicht.

## Logo und Favicon

Unter *Administration → Branding* lädst du Logo und Favicon hoch, jeweils höchstens 2 MB. Für das Logo eignet sich PNG oder JPEG am besten: SVG und WebP werden in der Anwendung angezeigt, aber nicht in E-Mails eingebettet.
