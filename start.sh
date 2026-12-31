#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")" || exit 1

if [ -z "$BOT_LANG" ] && [ ! -s config/lang ] && [ -t 0 ]; then
  WAIT=""
  { [ -e config/owners.json ] || [ -d baileys_auth_info ]; } && WAIT="-t 60"
  printf '\nElige el idioma / Choose your language\n\n  1 = Español\n  2 = English\n\nEscribe 1 o 2 y toca Enter\n'
  while read -r $WAIT -p 'Type 1 or 2 and press Enter: ' ANSWER; do
    case "${ANSWER,,}" in
      1|es*|spanish) echo es > config/lang; break ;;
      2|en*|ing*) echo en > config/lang; break ;;
      *) printf '\nSolo escribe 1 o 2 / Just type 1 or 2\n' ;;
    esac
  done
  [ -s config/lang ] || echo
fi

BOT_LANGUAGE="${BOT_LANG:-$([ -f config/lang ] && tr -d "\r\n " < config/lang)}"
say() {
  if [ "$BOT_LANGUAGE" = en ]; then echo "$2"; else echo "$1"; fi
}

IS_TERMUX=0
[ -n "$PREFIX" ] && [ "${PREFIX#*com.termux}" != "$PREFIX" ] && IS_TERMUX=1

HERE=$(pwd -P)
if [ "$IS_TERMUX" = 1 ] && case "$HERE" in /storage/*|/sdcard/*|/mnt/*) true;; *) false;; esac; then
  DEST="$HOME/$(basename "$HERE")"
  if [ -e "$DEST" ]; then
    say "Ya existe $DEST. Usa: cd $DEST && bash start.sh" "$DEST already exists. Use: cd $DEST && bash start.sh"
    exit 1
  fi
  mkdir -p "$DEST" && cp -r . "$DEST"/ && rm -rf "$DEST/node_modules" || { say "No se pudo mover la carpeta." "The folder could not be moved."; exit 1; }
  say "La carpeta se movió a $DEST" "The folder was moved to $DEST"
  exec bash "$DEST/start.sh"
fi

start_time() {
  local stat
  stat=$(cat "/proc/$1/stat" 2>/dev/null) || return 1
  stat=${stat##*) }
  set -- $stat
  echo "${20}"
}

stop_old_copy() {
  [ -d /proc ] || return
  local here dir pid cmd cwd mine theirs found="" alive=""
  here=$(pwd -P)
  mine=$(start_time $$) || mine=""
  for dir in /proc/[0-9]*; do
    pid=${dir#/proc/}
    [ "$pid" = "$$" ] || [ "$pid" = "$PPID" ] && continue
    cwd=$(readlink "$dir/cwd" 2>/dev/null) || continue
    [ "${cwd% (deleted)}" = "$here" ] || continue
    if [ -n "$mine" ]; then
      theirs=$(start_time "$pid") || continue
      [ "$theirs" -gt "$mine" ] && continue
      [ "$theirs" -eq "$mine" ] && [ "$pid" -gt "$$" ] && continue
    fi
    cmd=$(tr '\0' ' ' < "$dir/cmdline" 2>/dev/null)
    case "$cmd" in
      *node*" index.js"*|*"bash "*"start.sh"*) found="$found $pid" ;;
    esac
  done
  [ -n "$found" ] || return
  say "El bot ya estaba abierto. Cerrando la copia anterior..." "The bot was already open. Closing the previous copy..."
  kill $found 2>/dev/null
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    alive=""
    for pid in $found; do kill -0 "$pid" 2>/dev/null && alive="$alive $pid"; done
    [ -z "$alive" ] && break
    sleep 1
  done
  [ -n "$alive" ] && kill -9 $alive 2>/dev/null
}
stop_old_copy

if [ "$IS_TERMUX" = 1 ]; then
  NEED=""
  command -v node >/dev/null || NEED="$NEED nodejs-lts"
  command -v ffmpeg >/dev/null || NEED="$NEED ffmpeg"
  [ -f "$PREFIX/share/fonts/TTF/DejaVuSans-Bold.ttf" ] || NEED="$NEED ttf-dejavu"
  command -v pip >/dev/null || NEED="$NEED python"
  if [ -n "$NEED" ]; then
    say "Instalando$NEED" "Installing$NEED"
    mkdir -p "${PREFIX%/files/usr}/cache/apt/archives/partial" 2>/dev/null
    pkg update -y && pkg upgrade -y && pkg install -y $NEED || { say "No se pudo instalar:$NEED" "Could not install:$NEED"; exit 1; }
  fi
else
  command -v node >/dev/null || { say "Falta Node.js 22.18 o más nuevo." "Node.js 22.18 or newer is missing."; exit 1; }
  command -v ffmpeg >/dev/null || { say "Falta ffmpeg." "ffmpeg is missing."; exit 1; }
fi

if ! node -v >/dev/null 2>&1; then
  say "Node.js está instalado pero no arranca." "Node.js is installed but doesn't start."
  if [ "$IS_TERMUX" = 1 ]; then
    say "Ejecuta: pkg update && pkg upgrade -y" "Run: pkg update && pkg upgrade -y"
    say "Después vuelve a abrir el bot con: bash start.sh" "Then open the bot again with: bash start.sh"
  fi
  exit 1
fi

if ! ffmpeg -version >/dev/null 2>&1; then
  say "ffmpeg está instalado pero no arranca." "ffmpeg is installed but doesn't start."
  [ "$IS_TERMUX" = 1 ] && say "Ejecuta: pkg update && pkg upgrade -y" "Run: pkg update && pkg upgrade -y"
  exit 1
fi

check_update() {
  [ -n "$BOT_NO_UPDATE_CHECK" ] && return
  [ -d .git ] && command -v git >/dev/null && [ -t 0 ] || return
  node utils/updater.js
  [ $? -eq 2 ] && BOT_NO_UPDATE_CHECK=1 exec bash start.sh
}
check_update

NODE_VERSION=$(node -p 'const [a, b] = process.versions.node.split(".").map(Number); a * 100 + b')
if [ "$NODE_VERSION" -lt 2218 ]; then
  say "Se necesita Node.js 22.18 o más nuevo." "Node.js 22.18 or newer is required."
  [ "$IS_TERMUX" = 1 ] && say "Usa: pkg upgrade -y nodejs-lts" "Use: pkg upgrade -y nodejs-lts"
  exit 1
fi

if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libwebp; then
  say "ffmpeg no tiene libwebp, los stickers no van a funcionar." "ffmpeg doesn't have libwebp, so stickers won't work."
fi

pip_install() {
  command -v "$1" >/dev/null && return
  say "Instalando $1..." "Installing $1..."
  rm -rf "$PREFIX"/lib/python3*/site-packages/~* 2>/dev/null
  pip install --disable-pip-version-check -U "$2"
  command -v "$1" >/dev/null && return
  pip install --disable-pip-version-check --force-reinstall --no-deps "$2"
  command -v "$1" >/dev/null || INSTALL_FAILED="$INSTALL_FAILED$1 "
}

if [ "$IS_TERMUX" = 1 ]; then
  [ -x bin/yt-dlp ] || [ -n "$YTDLP_PATH" ] || pip_install yt-dlp 'yt-dlp[default]'
  [ -x bin/instaloader ] || [ -n "$INSTALOADER_PATH" ] || pip_install instaloader instaloader
elif ! command -v yt-dlp >/dev/null && [ ! -x bin/yt-dlp ] && [ -z "$YTDLP_PATH" ]; then
  say "Opcional: para hacer stickers desde links (#s <link>) instala yt-dlp." "Optional: to make stickers from links (#s <link>) install yt-dlp."
fi

YTDLP_BIN="${YTDLP_PATH:-$( [ -x bin/yt-dlp ] && echo bin/yt-dlp || command -v yt-dlp)}"
if [ -n "$YTDLP_BIN" ]; then
  YTDLP_VER=$("$YTDLP_BIN" --version 2>/dev/null | head -1)
  YTDLP_DATE=$(echo "$YTDLP_VER" | grep -oE '^[0-9]{4}\.[0-9]{2}\.[0-9]{2}' | tr -d .)
  if [ -n "$YTDLP_DATE" ]; then
    AGE_DAYS=$(node -e 'const d=process.argv[1];console.log(Math.floor((Date.now()-Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8)))/864e5))' "$YTDLP_DATE" 2>/dev/null)
    if [ "${AGE_DAYS:-0}" -gt 60 ]; then
      say "Tu yt-dlp ($YTDLP_VER) está viejo y YouTube puede bloquearlo." "Your yt-dlp ($YTDLP_VER) is old and YouTube may block it."
      if [ "$IS_TERMUX" = 1 ]; then
        say "Actualízalo con: pip install -U 'yt-dlp[default]'" "Update it with: pip install -U 'yt-dlp[default]'"
      else
        say "Actualízalo con: pipx upgrade yt-dlp" "Update it with: pipx upgrade yt-dlp"
      fi
    fi
  fi
fi

if [ "$IS_TERMUX" != 1 ] && ! command -v instaloader >/dev/null && [ ! -x bin/instaloader ] && [ -z "$INSTALOADER_PATH" ]; then
  say "Opcional: para stickers desde links de Instagram instala instaloader: pipx install instaloader" "Optional: for stickers from Instagram links install instaloader: pipx install instaloader"
fi

node utils/checkDeps.js
DEPS=$?
if [ "$DEPS" -ne 0 ]; then
  say "Instalando dependencias..." "Installing dependencies..."
  npm install --omit=dev --no-audit --no-fund || [ "$DEPS" -eq 2 ] || { say "No se pudieron instalar las dependencias. Revisa tu internet." "The dependencies could not be installed. Check your internet."; exit 1; }
fi

command -v termux-wake-lock >/dev/null && termux-wake-lock

export FFMPEG_MAX_CONCURRENT="${FFMPEG_MAX_CONCURRENT:-3}"

[ -t 1 ] && { clear 2>/dev/null || printf '\033c'; }

[ -n "$INSTALL_FAILED" ] && say "No se pudo instalar: ${INSTALL_FAILED% }. Los links que lo usan no van a funcionar. Revisa tu internet y vuelve a abrir el bot." "Could not install: ${INSTALL_FAILED% }. The links that use it won't work. Check your internet and open the bot again."

command -v termux-wake-lock >/dev/null && say "Para que el bot no se cierre al salir de Termux: si Android pregunta por la batería, toca Aceptar y deja la pestaña de Termux abierta." "To keep the bot from closing when you leave Termux: if Android asks about the battery, tap Allow and leave the Termux tab open."

while true; do
  node index.js
  say "El bot se cerró. Reiniciando en 5 s (Ctrl+C para salir)." "The bot closed. Restarting in 5 s (Ctrl+C to quit)."
  sleep 5
done
