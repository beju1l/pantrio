# Pantrio

Dein Haushalt. Deine Küche. Deine Woche.

Mobile Web-App mit 40 deutschen Alltagsrezepten, gemeinsamem Vorrat, Abendessen für sieben Tage und einer offline nutzbaren Einkaufsliste. Das Projekt läuft unabhängig von Vowly.

## Auf diesem PC starten

1. **Start-Pantrio.cmd** öffnen, das Fenster offen lassen und [Pantrio öffnen](http://127.0.0.1:8788).
2. Vorname, Haushaltsname, E-Mail und ein eigenes Passwort mit mindestens acht Zeichen eingeben. „Mit Beispielvorrat und Wochenplan starten“ füllt einen neuen Haushalt mit Beispieldaten. Ohne Haken startet man mit leerem Vorrat. Es gibt keine voreingestellten Passwörter.
3. Über das Profil oben rechts **Mitglied einladen** wählen. Den Einladungslink für ein zweites Konto in einem privaten Fenster oder einem zweiten Browser öffnen. Er ist einmal verwendbar und sieben Tage gültig. Eine normale Registrierung legt einen eigenen Haushalt an.
4. Zum Beenden **Stop-Pantrio.cmd** öffnen. Das lokale Startprogramm hält die Datenbank im Projektordner unter .local. Den gesamten Ordner nur im gestoppten Zustand sichern.

Die lokale Adresse ist nur auf diesem PC erreichbar. Für zwei Handys gibt es die [private HTTPS-Installation](deploy/README.md). Für die Offline-Nutzung die Seite einmal online laden, den Service Worker fertig installieren lassen und sich anmelden. Die App speichert die zuletzt geladene Haushaltsansicht und Änderungen in IndexedDB. Auf gemeinsam genutzten Geräten nach abgeschlossener Synchronisierung abmelden.

## Alltag

- **Vorrat** speichert Lagerort, Kategorie, optionale Barcodes, MHD und Nachkauftermin. Auf den Status tippen wechselt zwischen Vorhanden, Knapp und Leer. Ein leerer Artikel steht unmittelbar auf der Einkaufsliste. Erinnerungen erscheinen in der App.
- **Rezepte** lassen sich nach Zutaten und Kategorien durchsuchen. Über „Eigenes“ ein privates Rezept anlegen. Im Kochmodus können Zutaten abgehakt und ein Timer gestartet werden. Der Timer gilt bei geöffneter Rezeptansicht. Am Ende nur geänderte Vorräte auswählen.
- **Wochenplan** berücksichtigt Bestandsstatus, baldiges MHD, Favoriten, die vergangenen drei Wochen und Wunschzeit mit den Gewichten 40/20/15/15/10. Die Filter arbeiten mit Zutatenbezeichnungen. Zusammengesetzte Produkte und Allergene selbst prüfen. Ein Gericht antippen, um es zu ändern, Reste einzuplanen oder die Portionszahl anzupassen. Zum Tauschen die Pfeile zweier freier Tage antippen.
- **Einkauf** führt die ausgewählte Woche mit leeren Artikeln und eigenen Einträgen zusammen. Die aktive Woche wird bei Planänderungen neu ausgewertet. Für volle Vorräte sind die exakten Bestände unbekannt. Mehrfach benötigte Zutaten vor der Übernahme prüfen. Abhaken setzt den Bestand auf vorhanden.
- **Im Supermarkt** einen Artikel antippen, um ihn abzuhaken. Unter „Gekauft“ lässt sich das rückgängig machen. Langes Drücken oder das Dreipunktmenü öffnet Einkaufsmenge und Notiz. Bei Gewürzen und kleinen Kochmaßen bleibt die Kachel ohne Mengenangabe. Details zeigen den Rezeptbedarf. Oben rechts kann man zur Listenansicht wechseln.
- **Offline** werden Änderungen als einzelne Vorgänge mit UUID und Version gespeichert. Nach Rückkehr der Verbindung werden sie erneut übertragen. Bei Konflikten lässt sich der gesamte betroffene Vorgang verwerfen oder gegen den aktuellen Stand erneut anwenden.

## Entwicklung

Für einen frischen Checkout ohne Docker werden Node.js 24 mit npm, Rust 1.94 mit Linker und unter Linux die OpenSSL-Entwicklungspakete benötigt. Unter Windows erledigt das Startskript die Erstinstallation. Nach Änderungen die Builds erneuern.

```powershell
npm.cmd ci
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
cargo build --manifest-path backend/Cargo.toml --release --locked
npm.cmd start
```

Der lokale Starter verwendet PostgreSQL 17 auf 127.0.0.1 Port 55439 mit einem zufällig generierten Passwort. Für Hot Reload bei laufendem Backend in einem zweiten Terminal `npm.cmd --prefix frontend run dev` starten. Ein eigener Datenbankserver kann über DATABASE_URL an das aus dem Repo-Stamm gestartete Rust-Programm angebunden werden. SQLx führt die Migrationen beim Start aus.

Alternativ mit Docker Compose vor dem ersten Start .env.example als .env kopieren und ein zufälliges alphanumerisches Passwort wählen. Dann `docker compose up --build` ausführen. Docker und der Windows-Starter verwenden verschiedene Datenbestände und denselben Webport. Mit `docker compose down` stoppen.

## Tests

```powershell
cargo test --manifest-path backend/Cargo.toml
npm.cmd --prefix frontend test
```

Für die End-to-End-Tests einen eigenen Server mit getrennter Datenbank und Build starten. Die Tests erzeugen Konten und Testdaten. In frontend die Umgebungsvariable TEST_URL auf dessen Basisadresse setzen und `npx.cmd playwright test` ausführen. Standardbrowser ist Edge. Für Playwright Chromium die Variable BROWSER_CHANNEL auf chromium setzen.

## Schnittstellen und Quellen

- [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) liefert Produkte nach Barcode. Datenbank unter ODbL, Inhalte unter DbCL und Produktbilder unter CC BY-SA. Quellenangaben bleiben bei erkannten Artikeln erhalten. Unbekannte Produkte können manuell erfasst werden.
- [TheMealDB](https://www.themealdb.com/api.php) ergänzt die deutschen Rezepte um englische Suchergebnisse. Der lokale Entwicklungszugang verwendet den Testschlüssel. Vor Veröffentlichung einen geeigneten Zugang über MEALDB_KEY einrichten und die Nutzungsbedingungen prüfen. Diese Importe bleiben privat.
- [Bring!](https://www.getbring.com/de/integration-prufen) liest freigegebene Rezeptseiten unter /r/{token} mit JSON-LD. Freigabe und Widerruf in der Rezeptansicht. Das Widget wird erst auf der Freigabeseite geladen. Die echte Übernahme erfordert eine öffentliche Adresse und die Prüfung durch Bring!. Keine bidirektionale Listensynchronisierung.
- Die Startrezepte sind im Projekt enthalten. Die 40 passenden Food-Motive sind KI-generierte Illustrationen der Gerichte. Schriftarten und App-Bilder werden lokal ausgeliefert.
- [Technische Hinweise](docs/architecture.md) beschreiben die API und das Datenmodell. Die lokale Demo ist für private Tests vorgesehen. Vor einem öffentlichen Betrieb sind HTTPS, Zugriffsbeschränkungen, Anfragelimits, Sicherungen und Datenschutz zu ergänzen.
