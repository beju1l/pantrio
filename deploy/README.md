# Private Installation

Die Serverversion läuft mit eigener Datenbank auf https://pantrio.cb-sagen-ja.de. Die lokale Demo bleibt unabhängig. Für eine andere Domain Caddyfile und FirstInvite.ps1 anpassen.

## Build und Start

1. Im Ordner frontend mit Node und PowerShell ausführen.

```powershell
npm.cmd ci
$env:VITE_PRIVATE = "1"
npm.cmd run build -- --outDir ../deploy/dist --emptyOutDir
Remove-Item Env:VITE_PRIVATE
```

2. Nur backend/src, backend/migrations, backend/Cargo.toml, backend/Cargo.lock und deploy inklusive dist nach ~/pantrio übertragen. Bei Updates die aktuellen Assets verwenden. Weder lokale Daten noch .env übertragen. Ein gültiger DNS-Eintrag, Docker und freie TCP-Ports 80 und 443 sind erforderlich.
3. Im Serverordner ~/pantrio mit Docker Compose v1.29 ausführen. Für v2 den Befehl docker compose verwenden.

```sh
umask 077
test -e .env || echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)" >.env
sh deploy/build.sh
cd deploy
docker-compose -p pantrio --env-file ../.env -f compose.yml up --build -d
```

Nur Caddy veröffentlicht Ports. Das Backend vertraut auf den vom Proxy gesetzten X-Real-IP-Header. Registrierung und Login teilen sich 12 Versuche je IP und Minute. Bei PANTRIO_PRIVATE=1 sind Einladungen und HTTPS zwingend. Für TheMealDB einen geeigneten MEALDB_KEY in der Serverdatei .env setzen und den App-Container neu erstellen.

## Erstes Konto

Nur einmal bei leerer Installation in PowerShell 7 auf dem eigenen PC aus dem Repo starten. Der SSH-Alias muss auf den Server mit geprüftem Hostschlüssel zeigen. Das Skript verwendet den Compose-v1-Containernamen pantrio_db_1.

```powershell
./deploy/FirstInvite.ps1 -Server <SSH-Alias> -OutputPath "$HOME/Pantrio.html"
```

Die private Datei im Browser öffnen und das Konto innerhalb von sieben Tagen anlegen. Weitere Einladungen im Profil erstellen. Keine Einladungsdateien einchecken.

## Betrieb

Vor Updates die Datenbank mit pg_dump sichern, Sicherungen verschlüsselt außerhalb des Servers aufbewahren und die Wiederherstellung testen. Der Stack legt keine automatischen Sicherungen an. PostgreSQL und die Zertifikate liegen in Docker-Volumes. Keine Volumes beim Update löschen. Die lokale Demo und die privaten Serverkonten teilen keine Daten.

Der Proxy bedient auch die Hochzeitsseite über das bestehende externe Docker-Netz wedding_edge. Für eine eigenständige Installation den Hochzeitsblock und dieses zusätzliche Netzwerk entfernen. Die bisherige Pantrio-Adresse leitet die Startseite und Rezeptlinks weiter. Ihre API bleibt für ausstehende Synchronisierungen erreichbar.
