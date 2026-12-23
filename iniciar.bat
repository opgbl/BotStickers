@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js 22.18 o más nuevo. Descárgalo de https://nodejs.org
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo Falta ffmpeg. Instálalo con: winget install Gyan.FFmpeg
  echo Después cierra esta ventana y abre iniciar.bat otra vez.
  pause
  exit /b 1
)

where yt-dlp >nul 2>nul
if errorlevel 1 echo Opcional: para hacer stickers desde links instala yt-dlp con: winget install yt-dlp.yt-dlp
where instaloader >nul 2>nul
if errorlevel 1 if not defined INSTALOADER_PATH echo Opcional: para stickers desde links de Instagram instala instaloader con: pip install instaloader

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a*100+b<2218?1:0)"
if errorlevel 1 (
  echo Se necesita Node.js 22.18 o más nuevo. Descárgalo de https://nodejs.org
  pause
  exit /b 1
)

if defined BOT_NO_UPDATE_CHECK goto skipupdate
if exist ".git" (
  where git >nul 2>nul
  if errorlevel 1 goto skipupdate
)
(
  node utils\updater.js
  if errorlevel 2 (
    set "BOT_NO_UPDATE_CHECK=1"
    call "%~f0"
    exit /b
  )
)
:skipupdate

node utils\checkDeps.js
if not errorlevel 1 goto loop
if errorlevel 2 (set "DEPS_OLD=1") else set "DEPS_OLD="
echo Instalando dependencias...
call npm install --omit=dev --no-audit --no-fund
if not errorlevel 1 goto loop
if defined DEPS_OLD goto loop
echo No se pudieron instalar las dependencias. Revisa tu internet.
pause
exit /b 1

:loop
node index.js
echo El bot se cerró. Reiniciando en 5 s. Cierra la ventana para salir.
timeout /t 5 /nobreak >nul
goto loop
