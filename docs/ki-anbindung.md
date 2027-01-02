# KI-Anbindung

Über das offene Protokoll MCP lassen sich Claude, ChatGPT und lokale KI-Programme mit EventDispo verbinden. Du schreibst dann zum Beispiel: „Besetze den Samstag, am Ofen nur Leute mit Erfahrung.“ Die KI legt einen Vorschlag ab, du prüfst und übernimmst ihn.

## Was die KI kann

| Funktion | Zweck |
|---|---|
| Veranstaltungen auflisten | nur die, die du selbst planen darfst |
| Schichtplan lesen | Schichten, freie Plätze und wer eingeteilt ist |
| Passende Personen finden | je Schicht, mit Wünschen, Tags und Erfahrung |
| Plan berechnen | dieselben Regeln wie [„Plan vorschlagen“](konfiguration.md#plan-vorschlagen-lassen) |
| Vorschlag ablegen | wartet im Schichtplan auf deine Prüfung |
| Vorschlag ansehen | zeigt den abgelegten Vorschlag im Chat und was daran nicht mehr passt |
| Vorschlag übernehmen | nur [mit Erlaubnis](#übernehmen-und-verschicken-erlauben), trägt die Personen ein, ohne E-Mail |
| Offene Anfragen auflisten und verschicken | nur [mit Erlaubnis](#übernehmen-und-verschicken-erlauben), schickt echte E-Mails |

Welche Funktionen gerade verfügbar sind, zeigt *Administration → KI-Anbindung*.

Einzelne Einteilungen ändern, Helfer bearbeiten oder Einstellungen ändern kann sie nicht, dafür gibt es keine Funktion. Vorschläge, die gegen Altersgrenze, Zeiten oder Absagen verstoßen, nimmt EventDispo nicht an.

## Datenschutz

**Übertragen werden** Veranstaltungen, Schichtpläne und die Namen der Helfer, dazu Wünsche, Tags, Erfahrung, ob jemand eine Zeit angeboten hat und ob jemand für eine Schicht infrage kommt.

**Nicht übertragen werden** E-Mail-Adressen, Telefonnummern, die Altersstufe und Anmerkungen aus Absagen.

Alles, was die KI liest, geht an ihren Anbieter. Kläre vorher im Verein, ob das zulässig ist, welcher Vertrag mit dem Anbieter nötig ist und wie ihr die Helfer informiert. Bei einer KI, die vollständig auf dem eigenen Rechner läuft, bleiben die Daten dort.

## Einschalten

Die Anbindung ist ab Werk aus. Ein Administrator schaltet sie unter *Administration → KI-Anbindung* ein. Dort stehen auch alle verbundenen Programme und die Zugriffe der letzten 90 Tage.

Danach verbindet jede Person, die plant, ihr Programm selbst unter *Mein Konto → KI-Programme*. Das Programm darf höchstens, was das Konto darf. Es gibt zwei Wege:

- **Anmeldung (OAuth):** Du trägst nur die Adresse ein, das Programm öffnet EventDispo im Browser, und du stimmst zu.
- **Schlüssel:** Du erstellst unter *Mein Konto* einen Schlüssel und trägst ihn im Programm ein. Behandle ihn wie ein Passwort.

Die Adresse ist `APP_URL` mit `/mcp` am Ende, zum Beispiel `https://dispo.example.org/mcp`.

## Claude

Claude greift aus dem Internet zu. EventDispo muss deshalb öffentlich über [HTTPS](https.md) erreichbar sein.

1. Füge in den Einstellungen von Claude unter *Connectors* einen eigenen Connector hinzu und trag die Adresse ein.
2. Wähle als Anmeldung OAuth mit automatischer Registrierung. Klicke auf *Verbinden*, melde dich bei EventDispo an und stimme zu.

Statt OAuth geht auch ein Schlüssel: Trag ihn unter *Request headers* als `Authorization: Bearer` ein. Einzelheiten stehen in der [Hilfe von Claude](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors).

Claude Code verbindest du so:

```bash
claude mcp add --transport http eventdispo https://dispo.example.org/mcp --header "Authorization: Bearer DEIN_SCHLUESSEL"
```

## ChatGPT

Auch ChatGPT braucht eine öffentliche HTTPS-Adresse. Lege in den Einstellungen einen eigenen Connector (MCP-Server) mit der Adresse an und wähle OAuth als Anmeldung. Dafür muss unter Umständen der Entwicklermodus eingeschaltet sein.

Ob ChatGPT auch Vorschläge ablegen darf oder nur lesen, hängt vom Tarif ab. Den aktuellen Stand nennt die [Hilfe von OpenAI](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-connectors).

## Lokale KI

Du brauchst ein Programm, das MCP-Server über HTTP einbinden kann, und ein Modell, das Werkzeuge bedienen kann („Tool Use“). Viele Programme verwenden eine Konfiguration dieser Art:

```json
{
  "mcpServers": {
    "eventdispo": {
      "url": "https://dispo.example.org/mcp",
      "headers": { "Authorization": "Bearer DEIN_SCHLUESSEL" }
    }
  }
}
```

Kleine Modelle verlieren bei großen Plänen leicht den Überblick. Lass sie Tag für Tag planen.

## Vorschlag prüfen

Ein abgelegter Vorschlag erscheint über dem Schichtplan des jeweiligen Tages. Mit „Prüfen“ öffnest du ihn, kannst Personen austauschen und übernimmst ihn in den Plan. Danach verschickst du die [Anfragen](konfiguration.md#anfragen-verschicken). Legt die KI für denselben Tag einen neuen Vorschlag ab, ersetzt er den alten.

## Übernehmen und Verschicken erlauben

Ab Werk legt die KI nur Vorschläge ab. Ein Administrator kann ihr unter *Administration → KI-Anbindung* zwei Dinge zusätzlich erlauben, getrennt voneinander und für alle verbundenen Programme:

- **Vorschläge in den Schichtplan übernehmen:** Die KI zeigt dir den Vorschlag und trägt ihn nach deiner Zustimmung ein. Wurde er seit dem Anzeigen ersetzt, bricht sie ab. Was inzwischen nicht mehr passt, lässt sie aus. E-Mails gehen dabei keine raus.
- **Anfragen per E-Mail an Helfer verschicken:** Die KI ruft zuerst die Liste der offenen Anfragen ab. Verschickt wird nur genau diese Liste. Hat sich der Plan seitdem geändert, geht nichts raus, und sie muss neu nachsehen.

Jede Übernahme und jede Anfrage steht mit dem Zusatz „über KI-Anbindung“ im Protokoll der Veranstaltung.

> [!WARNING]
> Verschickte E-Mails lassen sich nicht zurückholen. Ob du im Chat wirklich zugestimmt hast, kann EventDispo nicht prüfen. Lass deshalb im KI-Programm die Nachfrage vor dem Verschicken eingeschaltet, und gib diese Funktion dort nicht dauerhaft frei.

Kennt dein Programm die neuen Funktionen noch nicht, trenne die Verbindung dort und richte sie neu ein oder starte das Programm neu.

## Zugriff beenden

- Ein einzelnes Programm trennst du unter *Mein Konto*, Administratoren auch unter *Administration → KI-Anbindung*.
- Änderst du dein Passwort, sind alle deine Programme getrennt.
- „Ausschalten“ unter *Administration → KI-Anbindung* sperrt sofort alle Programme.

## Wenn es nicht klappt

| Meldung | Ursache |
|---|---|
| 404 | Die KI-Anbindung ist ausgeschaltet, oder die Adresse ist falsch. |
| 401 | Der Schlüssel fehlt, ist abgelaufen oder wurde getrennt. |
| 429 | Zu viele Anfragen. Warte einige Minuten. |
| Programm erreicht EventDispo nicht | `APP_URL` muss die öffentliche HTTPS-Adresse sein. Prüfe sie unter *Administration → Domain & HTTPS*. |
