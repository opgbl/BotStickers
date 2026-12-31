'use strict';

const { wrapText } = require('./wrapText');
const { t } = require('./lang');

const MAX_WIDTH = 46;
const MIN_COLUMNS = 42;
const MIN_ROWS = 15;
const FRAME_ROWS = 12; // filas sin contar las novedades
const ENTER = '\x1b[?1049h\x1b[?1000h\x1b[?1006h\x1b[?25l'; // pantalla aparte, toques y sin cursor
const LEAVE = '\x1b[?1006l\x1b[?1000l\x1b[?25h\x1b[?1049l';

const fits = (columns, rows) => columns >= MIN_COLUMNS && rows >= MIN_ROWS;

function newsLines({ lines, count }, width, room) {
  const items = lines.map((l) => wrapText(l, width).map((part, i) => `${i ? ' ' : '•'} ${part}`));
  const shown = [];
  let used = 0;
  for (const item of items) {
    const left = count - shown.length - 1;
    if (used + item.length + (left > 0 ? 1 : 0) > room) break;
    shown.push(item);
    used += item.length;
  }
  const hidden = count - shown.length;
  if (!shown.length) return [`• ${count === 1 ? t('1 cambio', '1 change') : t(`${count} cambios`, `${count} changes`)}`];
  return [...shown.flat(), ...(hidden > 0 ? [t(`  y ${hidden} más`, `  and ${hidden} more`)] : [])];
}

function renderPoster(offer, columns, rows, paint) {
  const width = Math.max(MIN_COLUMNS - 2, Math.min(MAX_WIDTH, columns - 2)) & ~1;
  const button = (width - 10) / 2;
  const margin = Math.max(0, (columns - width - 2) >> 1);
  const edge = (text) => paint('2', text);
  const bar = '─'.repeat(width);
  const row = (text = '', length = text.length) => `${edge('│')}${text}${' '.repeat(Math.max(0, width - length))}${edge('│')}`;
  const pad = (text, size) => {
    const left = (size - text.length) >> 1;
    return [' '.repeat(left), ' '.repeat(size - text.length - left)];
  };
  const center = (text, code) => row(`${pad(text, width)[0]}${paint(code, text)}`, pad(text, width)[0].length + text.length);
  const pair = (a, b) => row(`  ${paint('1;32', a)}  ${paint('37', b)}`, width - 2);
  const face = (text) => `│${pad(text, button).join(text)}│`;
  const top = `╭${'─'.repeat(button)}╮`;
  const bottom = `╰${'─'.repeat(button)}╯`;

  const box = [
    edge(`╭${bar}╮`),
    center(t('ACTUALIZACIÓN DISPONIBLE', 'UPDATE AVAILABLE'), '1;32'),
    center([offer.versions, offer.date].filter(Boolean).join(' · '), '0'),
    edge(`├${bar}┤`),
    row(),
    ...newsLines(offer, width - 6, Math.max(1, rows - FRAME_ROWS)).map((line) => row(`  ${line}`)),
    row(),
  ];
  const y = box.length + 1;
  box.push(
    pair(top, top),
    pair(face(t('ACTUALIZAR', 'UPDATE')), face(t('AHORA NO', 'NOT NOW'))),
    pair(bottom, bottom),
    edge(`╰${bar}╯`),
  );
  const hint = t('Toca un botón o usa S / N', 'Tap a button or use Y / N');
  box.push(`${pad(hint, width + 2)[0]}${edge(hint)}`);

  const x = margin + 4;
  const area = (value, from) => ({ value, x1: from, x2: from + button + 1, y1: y, y2: y + 2 });
  return {
    lines: box.map((line) => ' '.repeat(margin) + line),
    areas: [area(true, x), area(false, x + button + 4)],
  };
}

function readAnswer(data, areas) {
  for (const [, x, y] of data.matchAll(/\x1b\[<0;(\d+);(\d+)M/g)) {
    const hit = areas.find((a) => x >= a.x1 && x <= a.x2 && y >= a.y1 && y <= a.y2);
    if (hit) return hit.value;
  }
  if (data.startsWith('\x1b')) return null;
  if (/^[sy]/i.test(data)) return true;
  if (/^n/i.test(data) || data === '\x03') return false;
  return null;
}

function askWithPoster(offer, paint) {
  const { stdin, stdout } = process;
  let areas = [];
  const draw = () => {
    const poster = renderPoster(offer, stdout.columns, stdout.rows, paint);
    areas = poster.areas;
    stdout.write(`\x1b[2J\x1b[H${poster.lines.join('\r\n')}`);
  };
  const restore = () => stdout.write(LEAVE);
  return new Promise((resolve, reject) => {
    const close = () => {
      stdin.off('data', onData);
      stdin.off('end', onEnd);
      stdout.off('resize', draw);
      process.off('exit', restore);
      stdin.setRawMode(false);
      stdin.pause();
      restore();
    };
    const finish = (value) => {
      close();
      resolve(value);
    };
    const onEnd = () => finish(false);
    const onData = (data) => {
      const answer = readAnswer(data.toString('latin1'), areas);
      if (answer !== null) finish(answer);
    };
    process.once('exit', restore);
    stdin.setRawMode(true);
    stdin.on('data', onData);
    stdin.once('end', onEnd);
    stdout.on('resize', draw);
    stdin.resume();
    stdout.write(ENTER);
    try {
      draw();
    } catch (e) {
      close();
      reject(e);
    }
  });
}

module.exports = { fits, renderPoster, readAnswer, askWithPoster };
