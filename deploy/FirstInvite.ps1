# PowerShell 7. Only for a new private installation.
param(
    [Parameter(Mandatory)][string]$Server,
    [Parameter(Mandatory)][string]$OutputPath
)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $OutputPath) { throw 'Zieldatei existiert bereits.' }
$code = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($code))).ToLowerInvariant()
$hid = [guid]::NewGuid().ToString("N")
$sql = @"
BEGIN;
LOCK TABLE households IN EXCLUSIVE MODE;
WITH fresh AS (
  INSERT INTO households (id, name)
  SELECT '$hid', 'Unsere Küche' WHERE NOT EXISTS (SELECT 1 FROM households)
  RETURNING id
)
INSERT INTO invitations(code,hid) SELECT '$hash',id FROM fresh RETURNING 'created';
COMMIT;
"@
$html = @"
<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pantrio · Erste Einladung</title>
<style>body{background:#f8f7ef;color:#204b3a;font:18px/1.5 system-ui;max-width:28em;margin:12vh auto;padding:24px}a{display:inline-block;background:#204b3a;color:white;text-decoration:none;padding:14px 22px;border-radius:20px}</style>
<h1>Willkommen bei Pantrio</h1><p>Lege dein Konto für „Unsere Küche“ an. Der Link gilt einmalig für sieben Tage. Behalte diese Datei für dich.</p>
<a href="https://pantrio.cb-sagen-ja.de/#join=$code" rel="noreferrer">Mein Konto einrichten</a>
<p>Danach kannst du über dein Profil ein weiteres Mitglied einladen.</p></html>
"@
$html | Set-Content -LiteralPath $OutputPath -Encoding utf8
$result = $sql | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes $Server 'docker exec -i pantrio_db_1 psql -X -qAt -v ON_ERROR_STOP=1 -U pantrio -d pantrio'
if ($LASTEXITCODE -ne 0 -or $result -ne 'created') { throw 'Keine neue Einladung bestätigt. Zieldatei vor Verwendung prüfen.' }
Write-Output 'Einladung erstellt.'
