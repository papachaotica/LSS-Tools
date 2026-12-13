# Fahrzeugzuweisung

Userscript für das Leitstellenspiel, das Personal einer Wache auf Fahrzeuge verteilt und anschließend deren FMS-Status auf 2 oder 6 setzt.


## Voraussetzungen

- Tampermonkey und das installierte Userscript.
- Eine Gebäudeseite mit Personalbereich und Fahrzeugen.

> ## ⚠️ Wichtiger Nutzungshinweis
>
> Dieses Script führt nach dem Start eine Sammelaktion für die aktuell geöffnete
> Wache aus. Es wird **keine Vorschau** der geplanten Personalzuweisungen oder
> FMS-Änderungen angezeigt und vor dem Start keine zusätzliche Bestätigung
> eingeholt.
>
> Das Script kann mehrere Personalzuweisungen ändern, bestehende Zuweisungen
> aufheben und den FMS-Status von Fahrzeugen anpassen. Prüfe deshalb vor dem
> Start, ob die aktuelle Wache, die importierten Einstellungen und die
> angezeigten Fahrzeugdaten korrekt sind.
>
> Ein Neuladen der Seite mit `F5` beendet in der Regel die weitere
> clientseitige Verarbeitung. Bereits an den Spielserver gesendete Anfragen
> werden dadurch jedoch nicht zurückgenommen und können weiterhin verarbeitet
> werden. Bereits ausgeführte Änderungen lassen sich durch `F5` nicht
> automatisch rückgängig machen.
>
> Die Nutzung erfolgt auf eigene Verantwortung. Lies vor der Verwendung die
> [Richtlinie für Scripte und Zusatzprogramme](../../docs/richtlinie-scripte-zusatzprogramme.md)
> sowie den
> [Nutzungs-, Daten- und Risikohinweis](../../docs/nutzungs-und-datenhinweis.md).


## Bedienung

Auf der Gebäudeseite erscheinen im Informationsbereich zwei Buttons:

- **Personal auf Fahrzeuge zuweisen** startet die Berechnung und überträgt die Änderungen ins Spiel.
- **Zahnrad** öffnet die Dateiauswahl für den Import eigener Einstellungen.

Vorhandene Personalzuweisungen werden neu bewertet. Das Script kann Personen auf andere Fahrzeuge verteilen und bisherige Zuweisungen von Personen aufheben, die in der neuen Verteilung keinem Fahrzeug zugeordnet sind.

## Ablauf der Personalverteilung

1. Fahrzeugtypen und die im HTML der aktuell geöffneten Wache angezeigten Fahrzeuge laden.
2. Personaldaten der aktuellen Wache laden.
3. Anforderungen aus Fahrzeugdaten und eigenen Einstellungen ermitteln.
4. Fahrzeuge nach der Anzahl ihrer Lehrgangsanforderungen absteigend sortieren.
5. Zuerst alle Fahrzeuge bis zur Mindestbesatzung bearbeiten.
6. Anschließend alle Fahrzeuge bis zur Maximalbesatzung bearbeiten.
7. Fahrzeuge ohne Lehrgangsanforderungen mit weiterem verfügbaren Personal auffüllen.
8. Geänderte Personalzuweisungen übertragen und nicht mehr benötigte Zuweisungen aufheben.
9. Den FMS-Status anhand der berechneten Besetzung anpassen.

Jede ausgewählte Person wird aus dem verfügbaren Personalpool entfernt. Die Fahrzeugsortierung gilt innerhalb der beiden Durchläufe: Auch das erste Fahrzeug wird zunächst nur bis zur Mindestbesatzung bearbeitet, bevor die anderen Fahrzeuge folgen.

Bei Fahrzeugen mit Lehrgangsanforderungen sucht das Script zuerst nach einer Person mit sämtlichen aufgeführten Lehrgängen. Im Fallback werden Personen nach der Anzahl passender Lehrgänge priorisiert. Fahrzeuge ohne Lehrgangsanforderungen erhalten zunächst bevorzugt Personal ohne Ausbildung.

Personen mit dem Status `Im Unterricht` werden über `data-education-key` als
aktuell nicht verfügbar erkannt. Bei der Auswahl werden verfügbare Personen
bevorzugt. Für die FMS-Prüfung werden nur verfügbare Personen als Besetzung
gezählt; eine bestehende Zuweisung kann bei der weiteren Berechnung trotzdem
berücksichtigt werden.

## Eigene Einstellungen importieren

Eine JSON-Datei erstellen und über das Zahnrad auswählen. Der Import speichert das gesamte Objekt in IndexedDB unter `settings-personalassign` in der Konfiguration `main`.

**Ein Import ersetzt die bisher gespeicherten Einstellungen vollständig.** Die Einstellungen werden beim nächsten Start der Personalzuweisung eingelesen.

Beispiel für ein WLF:

```json
{
  "reverse": false,
  "46": {
    "caption": "WLF",
    "staff": {
      "min": 1,
      "max": 3,
      "training": {
        "Feuerwehr": {
          "wechsellader": { "all": true },
          "elw2": { "min": 1 },
          "gw_hoehenrettung": { "min": 1 }
        }
      }
    }
  }
}
```

| Einstellung | Bedeutung |
| --- | --- |
| `"46"` | Fahrzeugtyp-ID; die Einstellung gilt für alle Fahrzeuge dieses Typs. |
| `caption` | Beschreibender Name; die Zuordnung erfolgt über die Fahrzeugtyp-ID. |
| `staff.min` | Mindestbesatzung des Fahrzeugs. |
| `staff.max` | Maximale Besatzung für die Berechnung. |
| `staff.training` | Lehrgänge, gruppiert nach Schulbereich. Die Schlüssel müssen den internen Lehrgangskennungen entsprechen. |
| `all: true` | Der Lehrgang soll für jede ausgewählte Person Pflicht sein. Einschränkung des aktuellen Max-Durchlaufs beachten. |
| `training.…min` | Hinterlegte Mindestanzahl für einen Lehrgang; derzeit noch keine Prüfung der tatsächlich erreichten Anzahl. |
| `reverse: true` | Kehrt die eingelesene Personalreihenfolge vor der Auswahl um. |
| `cache: true` | Prüft und aktualisiert den Fahrzeug-Cache. Fahrzeuge, die nicht mehr im aktuellen HTML gefunden werden, werden aus dem Cache entfernt. |
| `fmsTrailer: true` | Bezieht bei Anhängern die Besetzung des zugeordneten Zugfahrzeugs in die FMS-Prüfung ein. Funktioniert nur zusammen mit `cache: true`. |

Nicht angegebene Besatzungsgrenzen werden aus den Fahrzeugtypdaten übernommen. Ein eigenes `staff.training` ersetzt die Lehrgangsanforderungen des Fahrzeugtyps vollständig.

Für Importdateien wird gültiges JSON empfohlen.

Die Datei [`settings.json`](./settings.json) wird zusammen mit dem Script im
Repository veröffentlicht. Sie enthält die für den Autor passenden eigenen
Einstellungen und kann als Muster oder Ausgangspunkt für eine eigene
Konfiguration verwendet werden.

Die Einstellungen sind jedoch nicht uneingeschränkt für jeden Spieler
geeignet. Fahrzeugbestand, Wachen, verfügbare Lehrgänge und persönliche
Spielweise können abweichen. Prüfe und passe die Datei deshalb vor dem Import
an die eigenen Anforderungen an.

## FMS-Status

- Erreicht die berechnete Besetzung die Mindestbesatzung und steht das Fahrzeug auf FMS 6, wird FMS 2 gesetzt.
- Wird die Mindestbesatzung nicht erreicht und steht das Fahrzeug auf FMS 2, wird FMS 6 gesetzt.
- Bei aktivierter Einstellung `fmsTrailer` wird bei Anhängern die berechnete Besatzung des zugeordneten Zugfahrzeugs berücksichtigt, sofern dieses in den verarbeiteten Fahrzeugen gefunden wird. Dafür muss `cache: true` aktiviert sein.


## Aktuelle Grenzen des Entwicklungsstands

- Der Status `Im Unterricht` wird anhand der von der Spielseite gelieferten
  `data-education-key`-Kennzeichnung erkannt. Änderungen an der serverseitigen
  HTML-Struktur können deshalb eine Anpassung des Scripts erforderlich machen.
- Die Fortschrittsanzeige bezieht sich auf einzelne Verarbeitungsschritte. Sie ist kein durchgehender Gesamtfortschritt und erreicht nicht in jeder Phase 100 Prozent.
- Fehler einzelner Zuweisungs- oder FMS-Requests werden in der Konsole protokolliert und innerhalb der jeweiligen Funktion abgefangen. Ein bis zum Ende laufender Durchgang bestätigt deshalb nicht, dass sämtliche Änderungen erfolgreich übertragen wurden. Die FMS-Entscheidung basiert auf der berechneten Besetzung.
- Es gibt derzeit keine Vorschau, keine Bestätigungsabfrage und keinen programminternen Abbruch während der Sammelaktion. `F5` kann die weitere Verarbeitung unterbrechen, garantiert aber nicht, dass bereits gesendete Anfragen gestoppt oder Rückgängig gemacht werden.

## Speicherung und verarbeitete Daten

Das Script verwendet die lokale IndexedDB-Datenbank `leitstellenspiel` im
Browserprofil. Es werden keine Daten auf einem Server des Script-Autors
gespeichert.

Lokal verwendet werden insbesondere:

- der Store `main` für importierte Einstellungen unter dem Schlüssel
  `settings-personalassign`,
- der Store `main` für zwischengespeicherte Fahrzeugtypdaten,
- der Store `vehicles` für Fahrzeugdaten und lokal aktualisierte Werte zur
  Besetzung und zum FMS-Status.

Die aus einer JSON-Datei importierten Einstellungen werden vollständig unter
`settings-personalassign` gespeichert. Ein späterer Import ersetzt diesen
Einstellungsdatensatz vollständig. Die Einstellungen können dadurch
benutzerdefinierte Fahrzeug-, Besetzungs- und Lehrgangsvorgaben enthalten.

Personal-, Ausbildungs- und aktuelle Zuweisungsdaten werden während der
Berechnung aus der geöffneten Spielseite gelesen und im Arbeitsspeicher
verarbeitet. Das Script speichert diese Personaldaten nicht dauerhaft in
seiner eigenen IndexedDB-Konfiguration. Verarbeitete Daten können zur
Fehleranalyse in der Browserkonsole erscheinen.

Die Fahrzeug- und Fahrzeugtypdaten können zur Wiederverwendung lokal
zwischengespeichert werden. Ist `cache` aktiviert, wird der Fahrzeug-Cache
gegen die im aktuellen HTML gefundenen Fahrzeuge geprüft. Nicht mehr
vorhandene Fahrzeuge werden aus dem Cache entfernt; fehlende Fahrzeugdaten
werden erneut über den API-Helper geladen. Ohne aktiviertes `cache` findet
keine Cache-Prüfung oder Cache-Aktualisierung statt.

Das Script fragt keine Passwörter oder E-Mail-Adressen ab und übermittelt
keine Login-Daten an den Script-Autor. Spielbezogene Anfragen werden im
angemeldeten Browserkontext an die Server des Leitstellenspiels gesendet.
Allgemeine Fahrzeugtypdaten können zusätzlich von
`api.lss-manager.de` abgerufen werden.

## Rückmeldung des LSS-Community-Teams

Das LSS-Community-Team hat auf eine kurze Anfrage zu diesem Script mit
„Ja, sieht gut aus.“ zurückgemeldet. Diese Rückmeldung stellt keine
verbindliche Auskunft des Betreibers dar und garantiert keine bestimmte
Auslegung der geltenden Regeln. Sie kann jedoch als Hinweis verstanden
werden, dass bei der beschriebenen Nutzung nach aktueller Einschätzung nur
ein geringes Risiko besteht.

Die Verantwortung für die Nutzung des Scripts und die Einhaltung der
geltenden Betreiberregeln bleibt beim Nutzer.

@ai assisted -- 13.12.2026
