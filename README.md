# botstickers con sonido

**Español** | [English](README.en.md)

Bot de WhatsApp para hacer stickers. Funciona en Termux y en Windows.

<details>
<summary><b>¿Es seguro este bot? (toca para ver)</b></summary>

Sí, no es un virus. Todo lo que trae son archivos de texto con código,
así que puedes abrirlos y leer lo que hacen.

#### Qué hace

- Se conecta a tu WhatsApp como dispositivo vinculado, igual que
  WhatsApp Web.
- Responde solo cuando alguien manda un comando (#menu, #s, #s+a, #toimg,
  #tomp4, #cmp3, #recortar, #s-audio, #sr, #s-name y los del dueño).
  Nunca manda mensajes por su cuenta ni publica estados.
- Los comandos del dueño (#menu-owner, #grupos, #privado, #dueño, #limite, #s-links, #listagrupos,
  #permitir, #quitar, #paquete, #duracion e #idioma) solo funcionan con tu número personal. Si otra persona los
  manda, el bot no le contesta.
- Convierte en stickers las fotos y videos que le mandan, y borra solo
  los archivos temporales.

#### Qué no hace

- No manda tus datos, fotos ni mensajes a otros servidores.
- No lee tus contactos ni los archivos del teléfono.
- No pide contraseñas ni datos de pago.

#### A qué se conecta

- Al instalarse, descarga lo que necesita de Termux (pkg) y de npm, que
  son los sitios oficiales. En Termux también instala python, y con pip
  instala yt-dlp e instaloader para los stickers desde links.
- En Windows y Linux, yt-dlp e instaloader no vienen con el bot. Si quieres
  stickers desde links, los instalas tú con winget, pip o pipx.
- Cuando arranca, consulta en GitHub cuál es la versión actual de
  WhatsApp Web. Después solo habla con WhatsApp.
- Al iniciarlo, revisa en GitHub si hay una versión nueva del bot. Solo
  la descarga si tú aceptas.
- Si alguien usa `#s <link>`, el bot baja ese video del sitio del link
  (TikTok, Facebook, X, YouTube o Pinterest con yt-dlp; Instagram con instaloader). Solo
  baja videos públicos y no pide tu cuenta de ninguno de esos sitios. Las
  fotos de Pinterest las baja el bot directo de los servidores de imágenes
  de Pinterest.

#### Dónde quedan tus datos

Tu sesión de WhatsApp se guarda en la carpeta `baileys_auth_info`, dentro
de la carpeta del bot, y no se sube a ningún lado.

Para borrarla en Android, detén el bot y escribe esto en Termux:

```bash
rm -rf ~/botstickers/baileys_auth_info
```

La carpeta está dentro del almacenamiento privado de Termux, así que no
aparece en el administrador de archivos y no se puede borrar desde ahí.
Si desinstalas Termux, también se borra.

En Windows, cierra el bot y borra la carpeta `baileys_auth_info` que está
dentro de la carpeta del bot.

También puedes cerrar la sesión desde WhatsApp, en Dispositivos
vinculados.

Tu número de dueño se guarda en `config/owners.json`, y lo que eliges con
#grupos, #privado, #dueño, #limite, #s-links, #permitir, #paquete y #duracion se guarda en `config/settings.json`. Los
dos archivos se quedan en tu teléfono o en tu PC.

#### Cosas a tener en cuenta

- WhatsApp no permite oficialmente bots en cuentas normales, así que
  hay un riesgo pequeño de que bloqueen el número. Si te preocupa, usa
  un número que no sea el principal.
- Lo mejor es que el bot lo uses solo tú o un grupo pequeño. Mientras
  menos gente mande comandos, menos riesgo hay. Con `#privado off` el
  bot deja de responder en chats privados, y con `#permitir` puedes
  dejarlo solo en los grupos que elijas.
- Escribe bien tu número de dueño. La persona que tenga ese número
  puede usar el bot sin límites y manejar sus comandos.
- Publicar el número del bot es un riesgo. Si mucha gente le escribe,
  el bot manda muchos mensajes seguidos, y WhatsApp puede tomarlo como
  spam y bloquear el número. Si además algunas personas lo reportan,
  el bloqueo es más probable. Por eso, si lo vas a publicar, usa un
  número aparte que no te importe perder.
- Descarga el bot solo de quien lo creó. Si alguien te pasa una copia
  modificada, ya no se puede asegurar que sea igual.
- Nunca compartas la carpeta `baileys_auth_info`: con ella alguien podría
  entrar a tu WhatsApp.

</details>

## Video tutorial que TikTok eliminó

https://github.com/user-attachments/assets/dbd03b35-76f3-4806-a1fa-f1958b2dbc60

## Comandos

| Comando | Qué hace |
| --- | --- |
| `#menu` | Muestra la lista de comandos |
| `#s` | Convierte una foto o video en sticker, recortado cuadrado (1:1) |
| `#s completo` o `#s c` | Igual, pero con la foto o el video entero (sin recortar) |
| `#s "hola"` | Sticker con el texto "hola" abajo |
| `#s <link>` | Sticker desde un link (TikTok, Facebook, X, YouTube, Instagram o Pinterest), recortado cuadrado y centrado |
| `#s <link> completo` o `#s <link> c` | Igual, pero con el video completo centrado (sin recortar) |
| `#s+a` | Sticker de video con sonido, recortado cuadrado (1:1) |
| `#s+a completo` o `#s+a c` | Igual, pero con el video entero (sin recortar) |
| `#s+a +a "nombre"` | Sticker con sonido y el autor que elijas. También con `#s` y con links |
| `#s+a +p "nombre" +a "nombre"` | Igual, y también cambia el nombre del paquete |
| `#s+a <link>` | Sticker con sonido desde un link |
| `#s+a <link> 0:15-0:25` | Igual, pero solo con ese tramo del video. También con `#s <link>` |
| `#toimg` | Sticker a imagen |
| `#tomp4` | Sticker animado a video |
| `#cmp3` | Video a MP3 |
| `#recortar` | Recorta las dimensiones de un video a 1:1 |
| `#s-audio` | Agrega o cambia el sonido de un sticker. Responde al sticker y luego al audio |
| `#s-audio 0:15-0:25` | Igual, pero solo con esa parte del audio |
| `#sr` | Reacciona a un mensaje con un sticker. Responde al sticker y luego al mensaje |
| `#s-name "paquete" "autor"` | Cambia el nombre y el autor de un sticker |
| `#s-name "paquete"` | Cambia el nombre de un sticker y lo deja sin autor |

Manda el comando junto con la foto o el video, o respondiendo a un mensaje.

### Comandos para el dueño

El dueño es tu número personal. El bot te lo pide la primera vez que lo
inicias, después de elegir cómo vincularlo, y lo guarda en
`config/owners.json`. Solo ese número puede usar estos comandos. Si otra
persona los manda, el bot no le contesta.

Al dueño el bot le funciona siempre, aunque esté apagado en grupos o en
chats privados. Con `#dueño off` solo le funciona donde esté permitido y
en su chat privado.

| Comando | Qué hace |
| --- | --- |
| `#menu-owner` | Muestra la lista de comandos del dueño |
| `#grupos on` / `#grupos off` | Deja que el bot funcione o no en grupos |
| `#privado on` / `#privado off` | Deja que el bot funcione o no en chats privados |
| `#dueño on` / `#dueño off` | Deja que el dueño use el bot en todos los chats o solo en los permitidos (viene encendido). También sirve `#owner` |
| `#idioma es` / `#idioma en` | Cambia el idioma del bot a español o inglés. También sirve `#language` |
| `#limite on` / `#limite off` | Activa o quita el límite de comandos para todos (viene apagado) |
| `#s-links on` / `#s-links off` | Deja que los usuarios hagan stickers desde links o no (viene encendido) |
| `#listagrupos` | Muestra los grupos donde está el bot |
| `#permitir <número>` | Hace que el bot solo funcione en los grupos que permitas |
| `#quitar <número>` | Quita un grupo de los permitidos |
| `#paquete "nombre" "autor"` | Cambia el paquete y el autor de los stickers que hace el bot |
| `#paquete "nombre" +n` | Cambia el paquete y deja como autor el nombre de quien hace el sticker |
| `#paquete "nombre"` | Cambia el paquete y deja los stickers sin autor |
| `#paquete reset` | Vuelve al paquete y al autor de siempre |
| `#duracion` | Muestra cuánto duran los stickers de video del dueño y de los usuarios |
| `#duracion <segundos>` | Cambia cuánto duran los stickers de video del dueño, de 5 a 30 s (vienen en 30) |
| `#duracion todos on` / `#duracion todos off` | Deja que los usuarios hagan stickers igual de largos que el dueño, o los regresa a 12 s |

El número de `#permitir` y `#quitar` es el que aparece en `#listagrupos`.
También puedes mandar `#permitir` o `#quitar` dentro del grupo, sin número.
Si no hay grupos permitidos, el bot funciona en todos.

Para que el bot solo funcione en un grupo y en tu chat privado, manda esto
en tu chat privado, con el número de tu grupo:

```
#permitir 1
#privado off
#dueño off
```

Tu chat privado es el chat contigo mismo, o el tuyo con el bot si el bot usa
otro número. Ahí el bot siempre te funciona.

#### Cambiar el idioma

El bot pregunta el idioma al abrirlo si todavía no has elegido uno. Si ya
tenías el bot, te lo pregunta después de actualizar. Si no respondes en 60
segundos, sigue en español y te lo vuelve a preguntar la próxima vez.

Para cambiarlo después, manda `#idioma en` o `#idioma es`. Las respuestas
cambian al momento, y los avisos de inicio, la próxima vez que abras el bot.
Los nombres de los comandos son los mismos en los dos idiomas.

Tu elección se guarda en `config/lang`.

#### Cambiar el número del dueño

El bot pide el número del dueño solo cuando lo vinculas por primera vez.
Para cambiarlo después, edita `config/owners.json` y reinicia el bot.

En Termux, detén el bot con Ctrl+C y escribe esta línea. Cambia
50212345678 por tu número nuevo, todo junto y con código de país:

```
cd ~/botstickers && echo '["50212345678"]' > config/owners.json && bash start.sh
```

En Windows, cierra el bot, abre `config\owners.json`, cambia el número que
está entre comillas, guarda el archivo y abre `iniciar.bat`.

Para tener más de un dueño, separa los números con comas:
`["50212345678", "50287654321"]`.

Si borras `config/owners.json`, el bot no te vuelve a pedir el número
hasta que lo vincules otra vez. Mientras tanto, los comandos del dueño solo
funcionan desde el mismo número del bot.

Si no usas `#paquete`, los stickers salen con el paquete OPglobalBOT y con el
nombre de quien los hizo como autor. Con `#paquete` todos salen con el
paquete y el autor que elijas. Los stickers que ya estaban hechos no cambian.

<details>
<summary><b>Límite de uso (toca para ver)</b></summary>

El bot limita cuántos comandos puede mandar cada persona y cada cuánto.
Así WhatsApp tiene menos motivos para tomarlo como spam y el teléfono no
se satura. También evita que una sola persona ocupe el bot todo el tiempo.

El de 10 comandos cada 10 s por persona siempre está activo para proteger
el número. Los demás vienen apagados. Sirven sobre todo si decides que más
personas usen el bot, por ejemplo en un grupo o si compartes su número.
Para activarlos, manda `#limite on`.

| Límite | Qué pasa si alguien se pasa |
| --- | --- |
| 1 s entre un comando y otro | El bot espera ese segundo y luego lo hace |
| 5 s entre conversiones pesadas (`#s+a`, `#tomp4`, `#cmp3`, `#recortar`, `#s <link>`) | El bot espera esos segundos y luego lo hace |
| 10 comandos cada 10 s por persona (siempre activo) | Avisa cuánto falta |
| 6 conversiones pesadas por minuto | Avisa cuánto falta |
| 15 stickers por hora por persona | Avisa en cuántos minutos puede hacer más |
| 25 comandos cada 10 s en un mismo grupo | Avisa en el grupo cuánto falta |

Los límites cuentan los últimos 10 s, 1 min o 1 hora desde ahora, así que
se van liberando poco a poco. El aviso sale como máximo una vez cada 30 s
por persona. Entre avisos, el bot ignora los comandos de esa persona sin
contestar. La misma persona cuenta igual aunque WhatsApp la mande con su
número o con un ID oculto (LID).

Al dueño no le aplica ningún límite, y sus comandos no cuentan para el
límite del grupo.

Con `#limite on` los activas para todos, y con `#limite off` los vuelves
a quitar. Aunque estén apagados, siguen activos el límite de 10 comandos
cada 10 s y una pausa corta entre cada mensaje y cada sticker que manda el
bot, que nunca envía más de 20 stickers por minuto. Eso no se puede apagar,
porque es lo que más protege el número de un bloqueo.

</details>

### Stickers desde links

Manda `#s` o `#s+a` seguido del link de un video, por ejemplo
`#s https://vm.tiktok.com/...`. El bot baja el video, le quita los bordes
negros y lo recorta en cuadrado. Si agregas `completo` o `c`, no lo recorta y el
video sale entero. Con `#s+a` el sticker lleva el sonido del video.

Para elegir qué parte usar, agrega el tiempo: `#s+a <link> 0:15-0:25` usa solo
ese tramo, y `#s+a <link> 0:15` empieza ahí y sigue hasta la duración máxima.
Si quieres escribir una hora como texto en el sticker, ponla entre comillas.

Solo acepta links de TikTok, Facebook, X (Twitter), YouTube, Instagram y Pinterest. Con
cualquier otro sitio responde que no está permitido.

De Instagram acepta posts y reels públicos. De un carrusel usa la
primera foto o video. Las historias y las cuentas privadas no funcionan
porque piden iniciar sesión.

De YouTube acepta videos y shorts, también los links `youtu.be`. Los canales
y las listas no.

De Pinterest acepta pines de video y de imagen, también los links cortos
`pin.it`. Los tableros completos no.

El video puede pesar hasta 50MB y durar hasta 2 minutos (en Instagram no
se revisa la duración). El sticker usa los primeros 12 segundos si lo
hace un usuario y 30 si lo hace el dueño (se cambia con `#duracion`). Entre más largo el
sticker, más se comprime para que no pase de 1 MB.

**Links:** `#s <link>` necesita [yt-dlp](https://github.com/yt-dlp/yt-dlp) para TikTok,
Facebook, X, YouTube y Pinterest, e [instaloader](https://instaloader.github.io/) para Instagram. Los dos son
opcionales: sin ellos, todo lo demás funciona igual.

En Termux, `bash start.sh` los instala si faltan.

Copia y pega cada línea por separado.

Windows (cmd o PowerShell):

```
winget install yt-dlp.yt-dlp
pip install instaloader
```

Linux (necesita `pipx`):

```
pipx install "yt-dlp[default]"
pipx install instaloader
```

También puedes poner los ejecutables en `bin/yt-dlp` y `bin/instaloader`,
o indicar sus rutas con las variables `YTDLP_PATH` e `INSTALOADER_PATH`.

## Rendimiento

<details>
<summary><b>Velocidad del bot (toca para ver)</b></summary>

El bot hace los stickers en el mismo teléfono o PC donde lo instalaste, así
que la velocidad depende de ese dispositivo. En un teléfono de gama baja los
stickers tardan más que en uno de gama alta o en una PC.

Las fotos salen rápido casi en cualquier dispositivo. Los videos tardan más,
porque el bot los convierte varias veces, bajando la calidad cada vez, hasta
que el sticker pesa lo que WhatsApp permite. `#s+a` tarda un poco más porque
también saca el audio. Con un link, primero tiene que bajar el video, así que
ahí también cuenta tu internet.

El bot convierte hasta 3 videos a la vez. Si llegan más, esperan su turno,
y el bot le avisa a cada uno cuántos archivos hay antes que el suyo.
Si una conversión tarda más de 2 minutos, el bot la cancela y avisa que
tardó demasiado. Si hay más de 30 esperando, reacciona con 🕐 y no hace ese sticker. Los
videos del dueño no hacen fila: pasan primero apenas se libera un espacio y
nunca reciben 🕐.

En Termux puedes cambiar cuántos convierte a la vez al iniciar el bot. En un
teléfono de gama alta puedes subirlo a 5:

```bash
cd ~/botstickers && FFMPEG_MAX_CONCURRENT=5 bash start.sh
```

Si tu teléfono es de gama baja y Termux se cierra solo mientras hace
stickers, bájalo a 1 con `FFMPEG_MAX_CONCURRENT=1`.

Para que vaya más rápido:

- Desactiva el ahorro de batería para Termux. Si está activado, Android
  puede frenar el bot o cerrarlo.

</details>

<details>
<summary><b>¿Por qué algunos stickers se ven con pocos fps o mala calidad? (toca para ver)</b></summary>

Porque todo el video tiene que caber en 1 MB, para respetar el límite de
WhatsApp. Mientras más largo sea o más movimiento tenga, más hay que
comprimirlo.

El bot baja primero la calidad y después los fps, de 16 hasta 6. Si aún pesa
mucho, acorta el sticker. Con `#s+a` no lo acorta, para no cortar el audio: baja
hasta 4 fps o hace la imagen más pequeña.

Si un sticker animado pasa de 1 MB, no se reproducirá en WhatsApp.

Para que se vea mejor, usa videos de 12 segundos o menos.
Si es de un link, puedes elegir solo una parte: `#s+a <link> 0:15-0:27`.

</details>

## Android (Termux)

### Instalar el bot

1. Instala la app Termux desde [F-Droid](https://f-droid.org/packages/com.termux/),
   [GitHub](https://github.com/termux/termux-app/releases) o la
   [Play Store](https://play.google.com/store/apps/details?id=com.termux).
2. Para instalar el bot, abre Termux, pega esta línea y presiona Enter:

   ```bash
   pkg update -y && pkg upgrade -y -o Dpkg::Options::="--force-confnew" && pkg install -y git && git clone https://github.com/opgbl/botstickers ~/botstickers && cd ~/botstickers && bash start.sh
   ```

   Primero elige el idioma: `1` español o `2` inglés. Después tarda unos
   minutos, porque descarga todo lo que el bot necesita.
3. Elige cómo vincular el bot: `1` con código o `2` con QR.
4. El bot te pide tu número personal, el del dueño. Si elegiste código, antes
   te pide también el número que vas a vincular. Escribe los números todo
   junto, con código de país y sin espacios: `+50212345678`, no `+502 1234 5678`.
   El código dura unos 2 minutos. Si vence, el bot muestra otro.

Si te sale `dpkg was interrupted, you must manually run 'dpkg --configure -a'`,
una instalación anterior de Termux se quedó a medias. Copia esto y luego
pega otra vez el comando de instalación:

```bash
dpkg --configure -a
```

Si te pregunta algo con `[Y/I/N/O/D/Z]`, escribe `Y` y presiona Enter.

Si sale `Mirror sync in progress?` o `Failed to fetch`, el servidor de
paquetes que eligió Termux se estaba actualizando. Escribe:

```bash
termux-change-repo
```

Elige un servidor de **North America** o **Europe** (no uno de China),
muévete con las flechas y presiona Enter. Después pega otra vez el
comando de instalación. Si `termux-change-repo` no existe, solo pega
otra vez el comando de instalación.

### Detener el bot

Presiona `CTRL` + `C` (la tecla `CTRL` está en la fila de teclas de
arriba del teclado). Si sale "Reiniciando en 5 s", presiona `CTRL` + `C`
otra vez antes de que vuelva a arrancar.

Si Android cerró Termux y el bot sigue respondiendo aunque ya no ves su
sesión, apágalo con:

```bash
pkill -f start.sh; pkill -f "node index.js"
```

Para cerrar Termux por completo, escribe `exit` o toca "Exit" en la
notificación de Termux.

### Volver a iniciar el bot

```bash
cd ~/botstickers && bash start.sh
```

No hace falta vincularlo de nuevo: la sesión queda guardada en la carpeta
`baileys_auth_info`.

Si el bot seguía abierto en segundo plano, `start.sh` cierra esa copia
antes de iniciar. Así nunca quedan dos copias a la vez.

### Actualizar el bot

Cada vez que inicias el bot con `bash start.sh`, revisa si hay una
versión nueva y te pregunta si quieres actualizar. Escribe `si` y Enter.

Para actualizar a mano, detén el bot y escribe:

```bash
cd ~/botstickers && git pull && bash start.sh
```

Si dice que no se pudo actualizar porque cambiaste archivos del bot,
descarta esos cambios y actualiza:

```bash
cd ~/botstickers && git checkout . && git pull && bash start.sh
```

No pierdes la sesión ni tus ajustes: la carpeta `baileys_auth_info`,
`config/owners.json` y `config/settings.json` no se tocan al actualizar.

### Si el bot deja de responder cuando sales de Termux

Android cierra las apps que están en segundo plano para ahorrar batería. Si
cierra Termux, el bot deja de responder, y cuando lo vuelves a abrir ya no
contesta los comandos de hace más de 2 minutos. Para evitarlo:

- Cuando Termux pregunte "¿Dejar de optimizar el uso de la batería?", toca
  "Aceptar". Si ya lo cancelaste, ve a Ajustes → Aplicaciones → Termux →
  Batería y elige "Sin restricciones".
- Deja la pestaña de Termux abierta. No la cierres desde las apps recientes.
- En las notificaciones debe aparecer Termux con "wake lock held". Si no
  aparece, toca "Acquire wakelock" en esa notificación.

### Problemas de conexión o volver a vincular

Si el bot no conecta, se desconecta todo el tiempo o cerraste la sesión
en WhatsApp, borra la sesión y vuelve a vincularlo:

```bash
rm -rf ~/botstickers/baileys_auth_info && cd ~/botstickers && bash start.sh
```

### Si el bot ya no responde tus comandos

Las versiones del bot anteriores al 3 de diciembre de 2026 dejaban de recibir
mensajes aunque dijeran "Bot Conectado". Pasaba porque WhatsApp cambió la
forma de enviar los estados de los contactos. Primero actualiza el bot (mira
[Actualizar el bot](#actualizar-el-bot)). Al iniciar después de actualizar,
el bot puede tardar unos minutos en ponerse al día con los mensajes que
quedaron pendientes. Los comandos que le mandaron mientras estaba trabado
se quedan sin respuesta.

Si el bot sigue sin contestar los comandos después de actualizar, y nada de
lo anterior funcionó, reinstala Termux desde cero:

1. Ve a Ajustes → Aplicaciones → Termux y toca "Forzar cierre" (en algunos
   teléfonos dice "Forzar detención").
2. Entra en "Almacenamiento" y toca "Borrar datos" y "Borrar caché".
3. Abre Termux y vuelve a instalar el bot con el comando de
   [Instalar el bot](#instalar-el-bot).

Esto borra todo lo que había en Termux, también el bot y su sesión, así que
tendrás que vincularlo otra vez. Antes de vincularlo, cierra en WhatsApp la
sesión vieja del bot (los pasos están más abajo, en "Cerrar la sesión del
dispositivo vinculado").

### Eliminar el bot por completo

1. Detén el bot.
2. Cierra la sesión en WhatsApp (los pasos están más abajo, en
   "Cerrar la sesión del dispositivo vinculado").
3. Borra la carpeta del bot:

   ```bash
   rm -rf ~/botstickers
   ```

4. Opcional: si no usas Node.js ni ffmpeg para otra cosa, también puedes
   quitarlos:

   ```bash
   pkg uninstall -y nodejs-lts ffmpeg
   ```


## Windows

### Instalar el bot

1. Instala [Node.js](https://nodejs.org) (versión 22 o más nueva).
2. Instala ffmpeg. En PowerShell o CMD:

   ```
   winget install Gyan.FFmpeg
   ```

3. Descarga el bot en Code > Download ZIP y descomprímelo.

   También puedes descargarlo con Git. Si no lo tienes, instálalo en
   PowerShell o CMD con `winget install Git.Git`, cierra la ventana y abre
   otra. Después escribe:

   ```
   git clone https://github.com/opgbl/botstickers
   ```

   El bot queda en la carpeta `botstickers`, dentro de la carpeta donde
   escribiste el comando. Si no cambiaste de carpeta, es
   `C:\Users\TuUsuario\botstickers`.

4. Abre `iniciar.bat`. La primera vez te pide el idioma (`1` español o `2`
   inglés) e instala las dependencias.
5. Elige cómo vincular el bot: `1` con código o `2` con QR.
6. El bot te pide tu número personal, el del dueño. Si elegiste código, antes
   te pide también el número que vas a vincular. Escribe los números todo
   junto, con código de país y sin espacios: `+50212345678`, no `+502 1234 5678`.
   El código dura unos 2 minutos. Si vence, el bot muestra otro.

### Detener el bot

Cierra la ventana de `iniciar.bat`. También puedes presionar `Ctrl` + `C`
y, cuando pregunte "¿Desea terminar el trabajo por lotes?", escribir `S`
y Enter.

### Volver a iniciar el bot

Abre `iniciar.bat` otra vez. No hace falta vincularlo de nuevo.

### Actualizar el bot

Cada vez que abres `iniciar.bat` revisa si hay una versión nueva y te
pregunta si quieres actualizar. Escribe `si` y Enter. No pierdes la sesión
ni tus ajustes.

Si `iniciar.bat` nunca dice "Buscando actualizaciones...", tienes una
versión vieja que no se actualiza sola. Actualízala a mano una vez:

1. Detén el bot.
2. Descarga otra vez el ZIP y descomprímelo en una carpeta nueva.
3. Copia de la carpeta vieja a la nueva la carpeta `baileys_auth_info` y
   los archivos `config/owners.json` y `config/settings.json`. Si
   `config/settings.json` no existe, es porque nunca usaste los comandos
   del dueño y no hace falta copiarlo.
4. Abre `iniciar.bat` en la carpeta nueva.

Si descargaste el bot con Git, basta con escribir `git pull` en la carpeta
del bot y abrir `iniciar.bat`.

### Si el bot ya no responde tus comandos

Las versiones del bot anteriores al 3 de diciembre de 2026 dejaban de recibir
mensajes aunque dijeran "Bot Conectado". Actualiza el bot como se explica
arriba. Al iniciar después de actualizar, el bot puede tardar unos minutos en
ponerse al día con los mensajes que quedaron pendientes. Los comandos que
le mandaron mientras estaba trabado se quedan sin respuesta.

### Problemas de conexión o volver a vincular

Si el bot no conecta, se desconecta todo el tiempo o cerraste la sesión
en WhatsApp, detén el bot, borra la carpeta `baileys_auth_info` y abre
`iniciar.bat` otra vez.

### Eliminar el bot por completo

1. Detén el bot.
2. Cierra la sesión en WhatsApp (los pasos están abajo).
3. Borra la carpeta donde descomprimiste el bot.
4. Opcional: si no usas Node.js ni ffmpeg para otra cosa, desinstala
   Node.js desde Configuración > Aplicaciones, y ffmpeg con:

   ```
   winget uninstall Gyan.FFmpeg
   ```

## Cerrar la sesión del dispositivo vinculado

Esto desconecta el bot de tu WhatsApp. Sirve si ya no lo vas a usar, si
crees que alguien más tiene tu sesión o si quieres vincular otro número.

1. Abre WhatsApp en tu teléfono.
2. En Android toca los tres puntos (⋮) arriba a la derecha. En iPhone
   ve a Configuración.
3. Entra en Dispositivos vinculados.
4. Toca el dispositivo del bot y luego Cerrar sesión.

Después de esto el bot ya no puede entrar. Si lo inicias, mostrará
"Sesión cerrada por WhatsApp". Para volver a usarlo, sigue los pasos de
"Problemas de conexión o volver a vincular" de Termux o de Windows.

Si cambias de teléfono o vuelves a vincular el bot, quita también el
dispositivo viejo desde Dispositivos vinculados.
