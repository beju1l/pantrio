# Architektur

Vue 3, Pinia und TypeScript bilden die Oberfläche. Vite generiert die PWA mit einem Service Worker für App-Shell, Bilder und Schriftarten. Authentifizierte API-Antworten und freigegebene Rezeptseiten werden vom Service Worker nicht als Seiten gespeichert. Der Rust-Prozess mit Axum liefert den gebauten Client, die API und die Rezeptseiten aus.

## API unter /api/v1

| Methode | Pfad | Zweck |
|---|---|---|
| POST | /auth/register, /auth/login, /auth/logout | Argon2id und serverseitige Sitzung über HttpOnly-Cookie |
| POST | /auth/invite | Einmaliger Einladungscode für ein neues Haushaltsmitglied |
| GET | /household | Versionierter Gesamtstand, Mitglieder und eigene Freigabelinks |
| GET | /events | SSE mit aktueller Haushaltsrevision und Keepalive |
| GET, POST | /inventory, /recipes, /ingredient_aliases, /favorites, /meal_entries, /shopping_items, /cooking_history, /settings | Sammlung lesen oder zusammengehörige Änderungen atomar speichern |
| POST | /recommendations | Sortierte Rezept-IDs für die vorgefilterte Auswahl |
| POST | /lookup/product, /lookup/meal | Produktcode oder Rezeptname im Feld q |
| POST | /share/{rid} | Freigabe mit publish und consent, Widerruf mit publish=false |

Eine Änderung enthält hid, op als UUID und changes mit kind, key, v und value. Der Pfad bezeichnet die erste geänderte Sammlung. v ist die zuletzt bekannte Version des Eintrags. value=null markiert eine Löschung. Die API vergleicht den Haushalt mit der aktiven Mitgliedschaft, sperrt die Haushaltszeile während des Schreibens und merkt sich erfolgreich übernommene Vorgänge. HTTP 409 signalisiert einen Versionskonflikt. Die SSE-Verbindung prüft alle zwei Sekunden die Revision und die aktive Sitzung. Bei Änderungen lädt der Client den aktuellen Stand.

## Datenhaltung

Benutzer, Mitgliedschaften, Haushalte, Sitzungen, Einladungen, Freigaben und Vorgänge liegen in PostgreSQL-Tabellen. Veränderliche Haushaltsdaten werden pro Eintrag als versioniertes JSONB in records gespeichert. SQL-Views liefern fachliche Sichten auf Produkte, Zutaten, Rezepte, Plan, Einkauf und Historie. Die Startrezepte liegen lokal im Client und werden per stabiler ID referenziert. Zusätzliche Rezepte enthalten ihre Zutaten und Schritte. Der Client berechnet den aktuellen Einkaufsbedarf aus der ausgewählten Woche, den gekauften und manuellen Artikeln sowie dem Vorrat. So kann er diese Berechnung auch offline durchführen.

Die öffentliche Freigabe speichert eine separate Projektion aus Titel, Mengen, Zutaten, Portionen, Kochzeit und Schritten. Der öffentliche Link enthält ein zufälliges Token. Jede erneute Freigabe ersetzt das vorherige Token. Eigene Fotos oder Haushaltsinformationen werden nicht mitgegeben.
