const { stickerSeconds } = require('../config/settings');

const USER_MENU = [
  '╭─「 *BOTSTICKERS* 」',
  '╰─ _Menú de comandos_',
  '',
  '*CREAR STICKERS*',
  '',
  '› *#s*',
  '   Imagen o video a sticker en 1:1.',
  '› *#s "hola"*',
  '   Sticker con texto inferior.',
  '› *#s+a*',
  '   Sticker de video con sonido.',
  '› *#s+a +a "nombre"*',
  '   Sticker con sonido y tu autor. También con `#s` y enlaces.',
  '   Agrega `+p "nombre"` para cambiar el paquete.',
  '› *#s <link>*',
  '   Sticker desde un enlace.',
  '› *#s <link> 0:15-0:25*',
  '   Solo ese tramo del video. También con `#s+a`.',
  '› *#s completo*',
  '   Sticker sin recortar. También con `#s+a` y enlaces.',
  '',
  '_Plataformas compatibles:_ TikTok, Facebook, X, YouTube, Instagram y Pinterest.',
  '',
  '*EDITAR Y CONVERTIR*',
  '',
  '› *#toimg*',
  '   Sticker a imagen.',
  '› *#tomp4*',
  '   Sticker animado a video.',
  '› *#cmp3*',
  '   Video a MP3.',
  '› *#recortar*',
  '   Video en formato 1:1.',
  '   Modos: `barras` y `blur`.',
  '› *#s-audio*',
  '   Agregar o cambiar el sonido de un sticker.',
  '   Solo una parte: `#s-audio 0:15-0:25`.',
  '› *#sr*',
  '   Reaccionar a un mensaje con un sticker.',
  '› *#s-name "paquete" "autor"*',
  '   Cambiar nombre y autor.',
  '',
  '*ⓘ ¿Cómo usarlo?*',
  'Envía el comando junto a una foto o video, o responde al archivo con el comando correspondiente.',
];

const handler = async (message, sock, reply, isGroup, body, owner = false) => {
  const lines = [...USER_MENU, '', `_Duración máxima del sticker de video: ${stickerSeconds(owner)} s._`];
  if (owner) lines.push('', '_Menú para el dueño:_ `#menu-owner`');
  await reply(`\n${lines.join('\n')}`);
};

module.exports = { command: '#menu', aliases: ['#ayuda', '#help', '#comandos'], handler };
