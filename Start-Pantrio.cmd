@echo off
cd /d "%~dp0"
if not exist "backend\target\release\pantrio.exe" (
  echo Rust-Build erstellen ...
  cargo build --manifest-path backend/Cargo.toml --release --locked || goto fail
)
if not exist "frontend\dist\index.html" (
  call npm.cmd --prefix frontend ci || goto fail
  call npm.cmd --prefix frontend run build || goto fail
)
if not exist "node_modules\embedded-postgres" call npm.cmd ci || goto fail
call npm.cmd start
if errorlevel 1 goto fail
exit /b
:fail
echo Start fehlgeschlagen. Siehe README.md.
pause
exit /b 1
