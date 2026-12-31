@echo off
chcp 65001 >nul
cd /d "%~dp0"

if defined BOT_LANG goto langready
if exist config\lang goto langready
set "LANG_KEYS=/c 12"
if exist config\owners.json set "LANG_KEYS=/c 120 /t 60 /d 0"
if exist baileys_auth_info set "LANG_KEYS=/c 120 /t 60 /d 0"
echo.
echo Elige el idioma / Choose your language
echo.
echo   1 = Español
echo   2 = English
echo.
choice %LANG_KEYS% /n /m "Presiona 1 o 2 / Press 1 or 2: "
if errorlevel 3 goto langready
if errorlevel 2 (>config\lang echo en) else if errorlevel 1 >config\lang echo es
:langready
set "BOT_LANGUAGE=es"
if exist config\lang set /p BOT_LANGUAGE=<config\lang
if defined BOT_LANG set "BOT_LANGUAGE=%BOT_LANG%"

where node >nul 2>nul
if errorlevel 1 (
  call :say "Falta Node.js 22.18 o más nuevo. Descárgalo de https://nodejs.org" "Node.js 22.18 or newer is missing. Download it from https://nodejs.org"
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul
if errorlevel 1 (
  call :say "Falta ffmpeg. Instálalo con: winget install Gyan.FFmpeg" "ffmpeg is missing. Install it with: winget install Gyan.FFmpeg"
  call :say "Después cierra esta ventana y abre iniciar.bat otra vez." "Then close this window and open iniciar.bat again."
  pause
  exit /b 1
)

where yt-dlp >nul 2>nul
if errorlevel 1 call :say "Opcional: para hacer stickers desde links instala yt-dlp con: winget install yt-dlp.yt-dlp" "Optional: to make stickers from links install yt-dlp with: winget install yt-dlp.yt-dlp"
where instaloader >nul 2>nul
if errorlevel 1 if not defined INSTALOADER_PATH call :say "Opcional: para stickers desde links de Instagram instala instaloader con: pip install instaloader" "Optional: for stickers from Instagram links install instaloader with: pip install instaloader"

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a*100+b<2218?1:0)"
if errorlevel 1 (
  call :say "Se necesita Node.js 22.18 o más nuevo. Descárgalo de https://nodejs.org" "Node.js 22.18 or newer is required. Download it from https://nodejs.org"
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
call :say "Instalando dependencias..." "Installing dependencies..."
call npm install --omit=dev --no-audit --no-fund
if not errorlevel 1 goto loop
if defined DEPS_OLD goto loop
call :say "No se pudieron instalar las dependencias. Revisa tu internet." "The dependencies could not be installed. Check your internet."
pause
exit /b 1

:loop
node index.js
call :say "El bot se cerró. Reiniciando en 5 s. Cierra la ventana para salir." "The bot closed. Restarting in 5 s. Close the window to quit."
timeout /t 5 /nobreak >nul
goto loop

:say
if "%BOT_LANGUAGE%"=="en" (echo %~2) else echo %~1
exit /b 0
