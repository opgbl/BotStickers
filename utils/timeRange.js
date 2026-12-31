'use strict';
const { t } = require('./lang');

const TIME = '\\d{1,3}(?::[0-5]\\d){1,2}';
const QUOTED_OR_RANGE = new RegExp(`["“”][^"“”]*["“”]|(?:^|\\s)(${TIME})(?:\\s*[-–—]\\s*(${TIME}))?(?=\\s|$)`, 'g');

const toSeconds = (time) => time.split(':').reduce((total, n) => total * 60 + Number(n), 0);

function rangeError(hint, command) {
  return Object.assign(new Error(t('tramo inválido', 'invalid time range')), {
    userMsg: `${t('*⚠️ Tramo inválido*', '*⚠️ Invalid time range*')}\n\n${hint}\n\n${t('_Ejemplo:_', '_Example:_')} \`${command} 0:15-0:25\``,
  });
}

// Tiempos mal escritos, como 0:0-1-00 o 15-25. Un número solo es texto.
function looksLikeRange(body) {
  const rest = body
    .replace(/^#\S+/, '')
    .replace(/["“”][^"“”]*["“”]/g, ' ')
    .replace(/(^|\s)completo(?=\s|$)/gi, ' ')
    .replace(/(^|\s)al?(?=\s|$)/gi, '-');
  return /^[\d:.\s–—-]+$/.test(rest) && /\d/.test(rest) && /[:.–—-]/.test(rest) && !/\d{4}/.test(rest);
}

// Separa el tramo del mensaje. Lo que va entre comillas no cuenta.
function takeRange(text, command) {
  let range = null;
  const body = String(text || '').replace(QUOTED_OR_RANGE, (match, start, end) => {
    if (!start || range) return match;
    range = { start: toSeconds(start), end: end ? toSeconds(end) : Infinity };
    return ' ';
  });
  if (looksLikeRange(body)) throw rangeError(t('Escribe los minutos y dos cifras para los segundos. Si es texto, ponlo entre comillas.', 'Type the minutes and two digits for the seconds. If it is text, put it in quotes.'), command);
  if (range && range.end <= range.start) throw rangeError(t('El final debe ser mayor que el inicio.', 'The end must be later than the start.'), command);
  return { body, range };
}

function pastEndError() {
  return Object.assign(new Error(t('el tramo empieza después del final', 'the time range starts after the end')), {
    userMsg: t('*⚠️ Tramo fuera de rango*\n\nEl inicio elegido está después del final del archivo.', '*⚠️ Time out of range*\n\nThe start you chose is after the end of the file.'),
  });
}

module.exports = { takeRange, pastEndError };
