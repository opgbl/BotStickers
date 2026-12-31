'use strict';

const fs = require('fs').promises;
const { existsSync } = require('fs');
const crypto = require('crypto');
const ffmpeg = require('fluent-ffmpeg');
const webp = require('node-webpmux');
const logger = require('../utils/logger');
const { t } = require('../utils/lang');
const { getSetting, STICKER_SECONDS, stickerSeconds } = require('../config/settings');
const { downloadToFile } = require('../utils/downloadFile');
const { sendReaction, getMessageContent, unwrapMessage, filepathTemp } = require('../utils/common');
const { sendSoundSticker } = require('../utils/soundSticker');
const { withUploadRetry } = require('../utils/mediaUpload');
const {
  FfmpegBusyError, hasPriority, withQueueNotice, execFfmpeg, logSystemKill, systemKillError,
} = require('../utils/ffmpegQueue');
const {
  findLink, parseLinkBody, downloadLink, buildLinkFilter, SQUARE_CROP, missingToolMsg, missingMsg, igMissingMsg,
} = require('../utils/linkMedia');
const { pastEndError } = require('../utils/timeRange');

const { execFile } = require('child_process');
const { resolveFfmpegPath, resolveFfprobePath, SAFE_INPUT } = require('../utils/ffmpegBin');

ffmpeg.setFfmpegPath(resolveFfmpegPath());

const MAX_STICKER_JOBS = 30;
const FFMPEG_TIMEOUT = 2 * 60 * 1000;
const DOWNLOAD_TIMEOUT = 2 * 60 * 1000;
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const STICKER_SIZE = 512;
const TARGET_ANIMATED = (Number(process.env.STICKER_MAX_KB) || 1000) * 1024;
const TARGET_STATIC = 280 * 1024;
const FONT_SIZE = 48;
const MAX_CHARS_PER_LINE = 13;
const PACK_NAME = 'OPglobalBOT';
const DEFAULT_PUBLISHER = 'ᴏɴᴇ ᴘɪᴇᴄᴇ ɢʟᴏʙᴀʟ ʙᴏᴛ';

const IMAGE_EXT = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
  'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp',
};
const VIDEO_EXT = {
  'video/mp4': 'mp4', 'video/mpeg': 'mpeg', 'video/quicktime': 'mov',
  'video/x-msvideo': 'avi', 'video/webm': 'webm', 'video/3gpp': '3gp',
};

const EXIF_HEADER = Buffer.from([
  0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
  0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
]);

const BASE_FILTER =
  `scale=w=${STICKER_SIZE}:h=${STICKER_SIZE}:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,` +
  `pad=width=${STICKER_SIZE}:height=${STICKER_SIZE}:x=(${STICKER_SIZE}-iw)/2:y=(${STICKER_SIZE}-ih)/2:color=0x00000000`;

const IMAGE_QUALITY = [80, 60, 40, 25];

const VIDEO_LEVELS = [
  { fps: 16, q: 85, ratio: 1.333 },
  { fps: 16, q: 75, ratio: 1.027 },
  { fps: 16, q: 50, ratio: 0.853 },
  { fps: 16, q: 40, ratio: 0.76 },
  { fps: 16, q: 25, ratio: 0.627 },
  { fps: 12, q: 40, ratio: 0.57 },
  { fps: 12, q: 25, ratio: 0.47 },
  { fps: 12, q: 15, ratio: 0.41 },
  { fps: 12, q: 8, ratio: 0.36 },
  { fps: 12, q: 4, ratio: 0.32 },
  { fps: 12, q: 1, ratio: 0.26 },
  { fps: 10, q: 2, ratio: 0.238 },
  { fps: 10, q: 1, ratio: 0.217 },
  { fps: 8, q: 3, ratio: 0.205 },
  { fps: 8, q: 2, ratio: 0.191 },
  { fps: 8, q: 1, ratio: 0.173 },
  { fps: 6, q: 4, ratio: 0.157 },
  { fps: 6, q: 3, ratio: 0.149 },
  { fps: 6, q: 2, ratio: 0.139 },
  { fps: 6, q: 1, ratio: 0.127 },
];
const VIDEO_COMPRESSION = 2;
const ESTIMATE_MARGIN = 0.95;
const SHORTER_SECONDS = [12, 8, 5];
const MIN_CLIP_SECONDS = 0.5;
// Con sonido no se acorta: se baja el detalle y, si no basta, se achica el dibujo.
const SOUND_COMPRESSION = 4;
const SOUND_LEVELS = [
  { fps: 6, detail: 512, size: 512, ratio: 0.9 },
  { fps: 5, detail: 512, size: 512, ratio: 0.745 },
  { fps: 5, detail: 320, size: 512, ratio: 0.65 },
  { fps: 4, detail: 512, size: 512, ratio: 0.6 },
  { fps: 4, detail: 320, size: 512, ratio: 0.525 },
  { fps: 5, detail: 384, size: 384, ratio: 0.49 },
  { fps: 5, detail: 320, size: 320, ratio: 0.385 },
  { fps: 4, detail: 256, size: 256, ratio: 0.23 },
];
const LITE_LEVEL = 7;
const LITE_OPTS = ['-threads', '1'];

const FONT_FILE = [
  'C:/Windows/Fonts/arialbd.ttf',
  '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
  '/usr/share/fonts/gnu-free/FreeSansBold.ttf',
].find((f) => existsSync(f)) || null;

let activeJobs = 0;
const toldMissing = new Set();

function runFfmpeg(input, outputOptions, output, format, filter, start = 0) {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(input).inputOptions(SAFE_INPUT).outputOptions(outputOptions);
    if (start) cmd.seekInput(start);
    if (filter) cmd.videoFilters(filter);
    if (format) cmd.toFormat(format);
    let timer = null;
    let timedOut = false;
    const done = (fn) => (arg) => {
      clearTimeout(timer);
      fn(arg);
    };
    const fail = (err) => {
      const signal = !timedOut && /killed with signal (\w+)/i.exec(err?.message || '')?.[1];
      if (!signal) return reject(err);
      logSystemKill(signal);
      reject(systemKillError(signal));
    };
    cmd.on('start', () => {
      timer = setTimeout(() => {
        timedOut = true;
        logger.warn(t(`ffmpeg tardó más de ${FFMPEG_TIMEOUT / 1000} s y se canceló.`, `ffmpeg took more than ${FFMPEG_TIMEOUT / 1000} s and was canceled.`));
        reject(new Error('ffmpeg timeout'));
        cmd.kill('SIGKILL');
      }, FFMPEG_TIMEOUT);
    });
    cmd.on('end', done(resolve)).on('error', done(fail)).save(output);
  });
}

function imageOpts(level) {
  return [
    '-vcodec', 'libwebp', '-q:v', String(IMAGE_QUALITY[level]), '-compression_level', '6',
    '-preset', 'default', '-pix_fmt', 'yuva420p', '-an',
  ];
}

function startLevel(seconds) {
  return Math.min(4, Math.max(0, Math.ceil((seconds - STICKER_SECONDS.member) / 4)));
}

function videoOpts(level, seconds, compression = VIDEO_COMPRESSION) {
  return [
    '-vcodec', 'libwebp', '-lossless', '0', '-compression_level', String(compression),
    '-qscale', String(VIDEO_LEVELS[level].q), '-loop', '0', '-an', '-fps_mode', 'passthrough',
    '-auto-alt-ref', '0', '-pix_fmt', 'yuva420p', '-t', String(seconds),
  ];
}

function wrapText(text) {
  const lines = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= MAX_CHARS_PER_LINE) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, MAX_CHARS_PER_LINE);
    }
  }
  if (current) lines.push(current);
  return lines;
}

const escapeFilter = (s) => s.replace(/[\\':[\]]/g, (c) => `\\${c}`);

function buildDrawtextFilter(text) {
  const escaped = wrapText(text.replace(/'/g, '’')).map(escapeFilter).join('\n');
  const fontPart = FONT_FILE ? `fontfile='${escapeFilter(FONT_FILE)}':` : '';
  return `drawtext=${fontPart}expansion=none:text='${escaped}':fontcolor=white:fontsize=${FONT_SIZE}:` +
    'bordercolor=black:borderw=3:x=(w-text_w)/2:y=h-th-25';
}

function parseOverlayText(body) {
  const match = body.match(/^#s(?:ticker|tiker|\+a)?\s+["“”]([^"“”]+)["“”]/iu)
    || body.match(/^#s(?:ticker|tiker|\+a)?\s+(.+)/iu);
  return match?.[1]?.trim() || null;
}

// +p "paquete" y +a "autor" valen solo para ese sticker.
function takePackNames(text) {
  const names = {};
  const body = text.replace(/(^|\s)\+(p|a)\s+["“”]([^"“”]+)["“”](?=\s|$)/giu, (match, space, key, value) => {
    if (!value.trim()) return match;
    names[key.toLowerCase()] = value.trim();
    return space;
  });
  return { body: body.trim(), names };
}

function parseMediaBody(body) {
  const quoted = /["“”][^"“”]+["“”]/g;
  const full = /^#\S+\s+(?:completo|c)$/i.test(body.replace(quoted, ' ').trim());
  const overlayText = parseOverlayText(full ? `#s ${body.match(quoted)?.[0] || ''}` : body);
  return { full, overlayText };
}

function getQuotedMessage(m) {
  for (const v of Object.values(m || {})) {
    const quoted = v?.contextInfo?.quotedMessage;
    if (quoted) return unwrapMessage(quoted);
  }
  return null;
}

function getMedia(message) {
  const own = unwrapMessage(message.message);
  const m = own?.imageMessage || own?.videoMessage || own?.documentMessage ? own : getQuotedMessage(own);
  if (!m) return null;
  if (m.imageMessage) return { content: m.imageMessage, type: 'image', isVideo: false, ext: 'jpg' };
  if (m.videoMessage) return { content: m.videoMessage, type: 'video', isVideo: true, ext: 'mp4' };
  if (m.documentMessage) {
    const mime = (m.documentMessage.mimetype || '').split(';')[0].trim().toLowerCase();
    const ext = IMAGE_EXT[mime] || VIDEO_EXT[mime];
    if (!ext) return { unsupported: true };
    return { content: m.documentMessage, type: 'document', isVideo: !!VIDEO_EXT[mime], ext };
  }
  return { invalid: true };
}

async function downloadMedia(content, type, file) {
  try {
    await downloadToFile(content, type, file, { maxBytes: MAX_FILE_SIZE, timeoutMs: DOWNLOAD_TIMEOUT });
  } catch (err) {
    if (/timeout/.test(err.message)) logger.warn(t(`La descarga del archivo tardó más de ${DOWNLOAD_TIMEOUT / 1000} s y se canceló.`, `The file download took more than ${DOWNLOAD_TIMEOUT / 1000} s and was canceled.`));
    throw err;
  }
}

// Con 24 fps de base, bajar a 12, 8 o 6 no produce tirones.
const MIDDLE_FPS = 24;

function firstVideoPass(input, filter, output, middle, level, seconds, extra = [], start = 0) {
  const fps = Math.max(VIDEO_LEVELS[level].fps, MIDDLE_FPS);
  const args = [
    '-hide_banner', '-v', 'error', '-y', ...(extra.length ? ['-filter_complex_threads', '1'] : []),
    ...(start ? ['-ss', String(start)] : []), ...SAFE_INPUT, '-i', input,
    '-filter_complex', `[0:v]fps=${fps},${filter},split=2[a][b];[a]fps=${VIDEO_LEVELS[level].fps}[w];[b]fps=${MIDDLE_FPS}[m]`,
    '-map', '[w]', ...videoOpts(level, seconds), ...extra, '-f', 'webp', output,
    '-map', '[m]', '-c:v', 'ffv1', '-pix_fmt', 'yuva420p', '-an', ...extra,
    '-t', String(seconds), '-f', 'matroska', middle,
  ];
  return new Promise((resolve, reject) => {
    execFfmpeg(resolveFfmpegPath(), args, { timeout: FFMPEG_TIMEOUT, maxBuffer: 1024 * 1024 }, (err, _out, stderr) => {
      if (!err) return resolve();
      if (err.killed) {
        logger.warn(t(`ffmpeg tardó más de ${FFMPEG_TIMEOUT / 1000} s y se canceló.`, `ffmpeg took more than ${FFMPEG_TIMEOUT / 1000} s and was canceled.`));
        return reject(new Error('ffmpeg timeout'));
      }
      if (err.systemKill) return reject(systemKillError(err.systemKill));
      reject(new Error(`ffmpeg: ${String(stderr || err.message).trim().slice(-300)}`));
    });
  });
}

function nextVideoLevel(level, size, target) {
  const full = size / VIDEO_LEVELS[level].ratio;
  let next = level + 1;
  while (next < VIDEO_LEVELS.length - 1 && full * VIDEO_LEVELS[next].ratio > target * ESTIMATE_MARGIN) next++;
  return next;
}

async function convertToWebP(input, {
  isVideo, overlayText, canShorten, preFilter = null, start = 0, maxSeconds, first = 0, lite = false,
}) {
  const extra = lite ? LITE_OPTS : [];
  if (lite && isVideo) first = Math.max(first, LITE_LEVEL);
  const output = filepathTemp('stk_out', '.webp');
  const target = isVideo ? TARGET_ANIMATED : TARGET_STATIC;
  const levels = isVideo ? VIDEO_LEVELS.length : IMAGE_QUALITY.length;
  const textPart = overlayText ? `,${buildDrawtextFilter(overlayText)}` : '';
  const base = preFilter ? `${preFilter},${BASE_FILTER}` : BASE_FILTER;
  const middle = isVideo ? filepathTemp('stk_mid', '.mkv') : null;
  let best = null;

  try {
    const tried = new Set();
    let fit = null;
    let fitLevel = -1;
    const bestUntried = (from, to, size, level) => {
      const full = size / VIDEO_LEVELS[level].ratio;
      for (let i = from; i < to; i++) {
        if (!tried.has(i) && full * VIDEO_LEVELS[i].ratio <= target) return i;
      }
      return -1;
    };
    for (let level = first; level < levels && !tried.has(level);) {
      tried.add(level);
      if (!isVideo) {
        await runFfmpeg(input, [...imageOpts(level), ...extra], output, 'webp', `${base}${textPart}`);
      } else if (level === first) {
        await firstVideoPass(input, `${base}${textPart}`, output, middle, level, maxSeconds, extra, start);
      } else {
        await runFfmpeg(middle, [...videoOpts(level, maxSeconds), ...extra], output, 'webp', `fps=${VIDEO_LEVELS[level].fps}`);
      }
      const result = await fs.readFile(output);
      if (result.length <= target) {
        if (!isVideo) return result;
        fit = result;
        fitLevel = level;
        const up = bestUntried(first, level, result.length, level);
        if (up < 0) return fit;
        level = up;
        continue;
      }
      if (fit) {
        const between = bestUntried(level + 1, fitLevel, result.length, level);
        if (between < 0) return fit;
        level = between;
        continue;
      }
      if (!best || result.length < best.length) best = result;
      level = isVideo ? nextVideoLevel(level, result.length, target) : level + 1;
    }
    if (isVideo && canShorten) {
      const last = VIDEO_LEVELS.length - 1;
      for (const seconds of SHORTER_SECONDS.filter((s) => s < maxSeconds)) {
        await runFfmpeg(middle, [...videoOpts(last, seconds), ...extra], output, 'webp', `fps=${VIDEO_LEVELS[last].fps}`);
        const result = await fs.readFile(output);
        if (result.length <= target) return result;
        if (result.length < best.length) best = result;
      }
    }
    if (isVideo && !canShorten) {
      const last = VIDEO_LEVELS.length - 1;
      const full = best.length;
      let i = SOUND_LEVELS.findIndex((l) => full * l.ratio <= target);
      if (i < 0) i = SOUND_LEVELS.length - 1;
      for (; i < SOUND_LEVELS.length; i++) {
        const { fps, detail, size } = SOUND_LEVELS[i];
        const filter = `fps=${fps},scale=${detail}:${detail},scale=${size}:${size},` +
          `pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
        await runFfmpeg(middle, [...videoOpts(last, maxSeconds, SOUND_COMPRESSION), ...extra], output, 'webp', filter);
        const result = await fs.readFile(output);
        if (result.length <= target) return result;
        if (result.length < best.length) best = result;
      }
    }
    logger.warn(t(`Sticker quedó en ${(best.length / 1024).toFixed(0)}KB tras máxima compresión`, `The sticker ended up at ${(best.length / 1024).toFixed(0)}KB after maximum compression`));
    return best;
  } finally {
    await fs.unlink(output).catch(() => {});
    if (middle) await fs.unlink(middle).catch(() => {});
  }
}

function oggOpusDuration(buf) {
  try {
    const last = buf.lastIndexOf('OggS');
    const head = buf.indexOf('OpusHead');
    if (last < 0 || head < 0) return null;
    const granule = Number(buf.readBigUInt64LE(last + 6));
    return Math.max(0, granule - buf.readUInt16LE(head + 10)) / 48000;
  } catch {
    return null;
  }
}

// WhatsApp empieza a sonar unos 100 ms después de mostrar la animación
const SOUND_ADVANCE = 0.08;

function soundFilter(lead, advance) {
  const trim = (s) => `atrim=start=${s.toFixed(3)},asetpts=PTS-STARTPTS`;
  return [
    lead ? trim(lead) : '',
    'aresample=48000:async=1:first_pts=0',
    advance ? `${trim(advance)},apad=pad_dur=${advance}` : '',
  ].filter(Boolean).join(',');
}

function audioLeadSeconds(input) {
  return new Promise((resolve) => {
    execFile(resolveFfprobePath(), [
      '-v', 'error', ...SAFE_INPUT, '-show_entries', 'format=start_time:stream=codec_type,start_time', '-of', 'json', input,
    ], { timeout: 15 * 1000 }, (err, stdout) => {
      if (err) return resolve(0);
      try {
        const { streams = [], format = {} } = JSON.parse(stdout);
        const start = (type) => Number(streams.find((s) => s.codec_type === type)?.start_time);
        const video = start('video');
        const audio = start('audio');
        const base = Number(format.start_time) || 0;
        if (!Number.isFinite(video) || !Number.isFinite(audio) || video <= audio) return resolve(0);
        const lead = video - base;
        resolve(lead > 0.01 && lead < STICKER_SECONDS.max ? lead : 0);
      } catch {
        resolve(0);
      }
    });
  });
}

function videoLength(input) {
  return new Promise((resolve) => {
    execFile(resolveFfprobePath(), [
      '-v', 'error', ...SAFE_INPUT, '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', input,
    ], { timeout: 15 * 1000 }, (err, stdout) => {
      const n = Number(String(stdout).trim());
      resolve(!err && Number.isFinite(n) && n > 0 ? n : 0);
    });
  });
}

async function clipRange(input, range, maxSeconds) {
  if (!range) return { start: 0, maxSeconds };
  const total = await videoLength(input);
  if (total && range.start > total - MIN_CLIP_SECONDS) throw pastEndError();
  return { start: range.start, maxSeconds: Math.min(maxSeconds, range.end - range.start) };
}

async function extractAudio(input, duration, start = 0, advance = 0) {
  const output = filepathTemp('stk_aud', '.ogg');
  try {
    const lead = Math.max(0, (await audioLeadSeconds(input)) - start);
    await runFfmpeg(input, [
      '-vn', '-map', '0:a:0', '-af', soundFilter(lead, advance),
      '-t', String(duration), '-c:a', 'libopus', '-b:a', '48k',
      '-ac', '1', '-ar', '48000', '-application', 'audio', '-map_metadata', '-1',
    ], output, 'ogg', null, start);
    const audio = await fs.readFile(output);
    const real = oggOpusDuration(audio);
    if (audio.length <= 1024 || (real !== null && real < 0.3)) return null;
    return { audio, seconds: Math.max(1, Math.round(real ?? duration)) };
  } catch (e) {
    if (!/stream/i.test(e.message)) logger.warn(t(`[#s] No se pudo extraer el audio: ${e.message}`, `[#s] Couldn't extract the audio: ${e.message}`));
    return null;
  } finally {
    await fs.unlink(output).catch(() => {});
  }
}

async function addExifMetadata(webpBuffer, creatorName, names = {}) {
  try {
    const json = Buffer.from(JSON.stringify({
      'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
      'sticker-pack-name': names.p || getSetting('packName') || PACK_NAME,
      'sticker-pack-publisher': names.a || (getSetting('packAuthor') ?? (creatorName ? ` ${creatorName}` : DEFAULT_PUBLISHER)),
      emojis: ['🎭'],
    }), 'utf8');
    const exif = Buffer.concat([EXIF_HEADER, json]);
    exif.writeUInt32LE(json.length, 14);
    const img = new webp.Image();
    await img.load(webpBuffer);
    img.exif = exif;
    return await img.save(null);
  } catch (e) {
    logger.error(t(`Error agregando EXIF: ${e.message}`, `Error adding EXIF: ${e.message}`));
    return webpBuffer;
  }
}

function getErrorMessage(error) {
  if (error.userMsg) return error.userMsg;
  if (error.code === 'ENOSPC') return t('*❌ Sin espacio de almacenamiento*\n\nEl dispositivo del bot no tiene espacio suficiente para crear el sticker.', '*❌ No storage space*\n\nThe bot\'s device does not have enough space to create the sticker.');
  if (error.code === 'EACCES' || error.code === 'EPERM') return t('*❌ Sin permisos de almacenamiento*\n\nEl bot no tiene permiso para usar sus archivos temporales.', '*❌ No storage permission*\n\nThe bot does not have permission to use its temporary files.');
  const msg = error.message?.toLowerCase() || '';
  if (msg.includes('decode')) return t('*❌ No se pudo leer el archivo*\n\nPrueba con otra imagen, video o GIF.', '*❌ The file could not be read*\n\nTry another image, video or GIF.');
  if (error.systemKill) return t('*❌ Conversión interrumpida*\n\nEl dispositivo del bot detuvo la conversión. Inténtalo de nuevo en un momento.', '*❌ Conversion interrupted*\n\nThe bot\'s device stopped the conversion. Please try again in a moment.');
  if (msg.includes('timeout')) return t('*❌ Tiempo de espera agotado*\n\nLa conversión tardó demasiado. Inténtalo de nuevo.', '*❌ Timed out*\n\nThe conversion took too long. Please try again.');
  if (msg.includes('ffmpeg')) return t('*❌ Conversión fallida*\n\nNo se pudo convertir el archivo. Prueba con otra imagen o video.', '*❌ Conversion failed*\n\nThe file could not be converted. Try another image or video.');
  return t('*❌ Error al crear el sticker*\n\nOcurrió un error durante el procesamiento.', '*❌ Error creating the sticker*\n\nSomething went wrong while processing it.');
}

async function makeAndSendSticker({
  sock, message, reply, input, isVideo, overlayText, withSound, creatorName, names, seconds, preFilter, start = 0, maxSeconds,
}) {
  const jid = message.key.remoteJid;
  const total = isVideo ? (await videoLength(input)) || seconds : 0;
  const length = isVideo ? Math.min(total ? total - start : maxSeconds, maxSeconds) : 0;
  const audioJob = withSound ? extractAudio(input, length, start, SOUND_ADVANCE) : null;
  const convert = (lite) => convertToWebP(input, {
    isVideo, overlayText, canShorten: !withSound, preFilter, start, maxSeconds, first: startLevel(length), lite,
  });
  const webpBuffer = await convert(false).catch((error) => {
    if (!error.systemKill) throw error;
    logger.warn(t('Reintentando el sticker con ajustes más ligeros.', 'Trying the sticker again with lighter settings.'));
    return convert(true);
  }).finally(() => audioJob);
  const sound = await audioJob;
  const sticker = await addExifMetadata(webpBuffer, creatorName, names);

  if (sound) {
    await withUploadRetry(sock, () => sendSoundSticker(sock, jid, { sticker, ...sound }, { quoted: message }));
    return sendReaction(sock, message, '✅');
  }
  if (withSound) await reply(t('*ⓘ Video sin audio*\n\nEl video no contiene audio. Se convertirá en un sticker normal.', '*ⓘ Video without audio*\n\nThe video has no audio. It will be converted to a normal sticker.'));

  await Promise.all([
    withUploadRetry(sock, () => sock.sendMessage(jid, { sticker }, { quoted: message })),
    sendReaction(sock, message, '✅'),
  ]);
}

// #s <link> [completo] [0:15-0:25] ["texto"] [+p "paquete"] [+a "autor"]
async function stickerFromLink({ message, sock, reply, fail, link, body, withSound, creatorName, names, maxSeconds }) {
  const sender = message.key.participant || message.key.remoteJid;
  const missing = await missingToolMsg(link);
  if (missing) {
    if (toldMissing.has(`${sender}|${missing}`)) return sendReaction(sock, message, '❌');
    toldMissing.add(`${sender}|${missing}`);
    return fail(missing);
  }
  if (activeJobs >= MAX_STICKER_JOBS && !hasPriority()) return sendReaction(sock, message, '🕐');
  activeJobs++;
  let input = null;
  try {
    sendReaction(sock, message, '⏳');
    const { body: cleanBody, full, range } = parseLinkBody(body);
    const host = (() => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return 'link'; } })();
    logCreating(message, t(`${withSound ? 'con sonido ' : ''}desde ${host}`, `${withSound ? 'with sound ' : ''}from ${host}`), parseOverlayText(cleanBody));
    const downloaded = await downloadLink(link, range?.start);
    input = downloaded.file;
    if (withSound && !downloaded.isVideo) return await fail(t('*ⓘ El enlace contiene una imagen*\n\nUtiliza `#s` para crear el sticker. El comando `#s+a` requiere un video con audio.', '*ⓘ The link contains an image*\n\nUse `#s` to create the sticker. The `#s+a` command needs a video with audio.'));

    await withQueueNotice(queueReply(reply), async () => {
      const inFile = range && downloaded.isVideo
        ? { start: range.start - downloaded.offset, end: range.end - downloaded.offset }
        : null;
      const clip = await clipRange(input, inFile, maxSeconds);
      const preFilter = await buildLinkFilter(input, full, clip.start);
      await makeAndSendSticker({
        sock, message, reply, input, isVideo: downloaded.isVideo,
        overlayText: parseOverlayText(cleanBody), withSound, creatorName, names, preFilter, ...clip,
      });
    });
  } catch (error) {
    if (error instanceof FfmpegBusyError) return sendReaction(sock, message, '🕐');
    logger.error(t(`Error en #s con link: ${error?.stack || error}`, `Error in #s with a link: ${error?.stack || error}`));
    if (error?.userMsg === missingMsg() || error?.userMsg === igMissingMsg()) toldMissing.add(`${sender}|${error.userMsg}`);
    await fail(getErrorMessage(error));
  } finally {
    activeJobs--;
    if (input) await fs.unlink(input).catch(() => {});
  }
}

function stickerKind(media, withSound) {
  if (withSound) return t('de video con sonido', 'from a video with sound');
  if (!media.isVideo) return t('de imagen', 'from an image');
  return media.content.gifPlayback ? t('de gif', 'from a gif') : t('de video', 'from a video');
}

function logCommandOnce(message, detail) {
  if (message.commandLogged) return;
  message.commandLogged = true;
  const parts = [message.commandLog, detail?.replace(/[*_`]/g, '').replace(/\s*\n+\s*/g, ' ')].filter(Boolean);
  if (parts.length) logger.info(parts.join(' → '));
}

function logCreating(message, kind, overlayText) {
  const text = overlayText ? t(` con texto "${overlayText}"`, ` with the text "${overlayText}"`) : '';
  logCommandOnce(message, t(`creando sticker ${kind}${text}`, `creating a sticker ${kind}${text}`));
}

const queueReply = (reply) => (ahead) => reply(
  t(`*⏳ En cola*\n\n› Archivos por delante: ${ahead}\n\nTu solicitud se procesará cuando llegue su turno.`, `*⏳ In the queue*\n\n› Files ahead of yours: ${ahead}\n\nYour request will be processed when its turn comes.`),
);

const sizeText = (bytes) => t(`*⚠️ Límite de tamaño excedido*\n\n› Tamaño del archivo: ${(bytes / 1048576).toFixed(1)} MB\n› Límite permitido: ${MAX_FILE_SIZE / 1048576} MB\n\n_Reduce el tamaño del archivo e inténtalo de nuevo._`, `*⚠️ Size limit exceeded*\n\n› File size: ${(bytes / 1048576).toFixed(1)} MB\n› Allowed limit: ${MAX_FILE_SIZE / 1048576} MB\n\n_Make the file smaller and try again._`);

const handler = async (message, sock, reply, _isGroup, _body, owner = false) => {
  const jid = message.key.remoteJid;
  const { body, names } = takePackNames(getMessageContent(message));
  const withSound = body.split(/\s+/, 1)[0].toLowerCase() === '#s+a';
  const senderId = (message.key.participant || jid).replace(/:\d+@/, '@');
  const creatorName = message.pushName || senderId.split('@')[0];
  const maxSeconds = stickerSeconds(owner);

  const fail = async (text) => {
    logCommandOnce(message, text);
    await sendReaction(sock, message, '❌');
    return reply(text);
  };

  const media = getMedia(message);
  const link = !media || media.invalid ? findLink(body) : null;
  if (link && !owner && getSetting('links') === false) {
    const key = `${senderId}|links`;
    if (toldMissing.has(key)) return sendReaction(sock, message, '❌');
    toldMissing.add(key);
    return fail(t('*ⓘ Links desactivados*\n\nEl dueño desactivó los stickers desde links.', '*ⓘ Links turned off*\n\nThe owner turned off stickers from links.'));
  }
  if (link) return stickerFromLink({ message, sock, reply, fail, link, body, withSound, creatorName, names, maxSeconds });
  if (!media) {
    return fail(withSound
      ? t('*Sticker con audio*\n\nResponde a un video con `#s+a` o envía `#s+a <link>`.', '*Sticker with audio*\n\nReply to a video with `#s+a` or send `#s+a <link>`.')
      : t('*Crear sticker*\n\nResponde a una imagen o video con `#s`, o envía `#s <link>`.\n\n_TikTok, Facebook, X, YouTube, Instagram y Pinterest._', '*Create a sticker*\n\nReply to an image or video with `#s`, or send `#s <link>`.\n\n_TikTok, Facebook, X, YouTube, Instagram and Pinterest._'));
  }
  if (media.invalid) return fail(t('*⚠️ Formato no compatible*\n\nEnvía una imagen, un video o un GIF e inténtalo de nuevo.', '*⚠️ Unsupported format*\n\nSend an image, a video or a GIF and try again.'));
  if (media.unsupported) return fail(t('*⚠️ Formato no compatible*\n\nFormatos admitidos:\n› Imágenes: JPG, PNG, GIF, WEBP y BMP.\n› Videos: MP4, WEBM, MOV, AVI y 3GP.', '*⚠️ Unsupported format*\n\nSupported formats:\n› Images: JPG, PNG, GIF, WEBP and BMP.\n› Videos: MP4, WEBM, MOV, AVI and 3GP.'));
  if (withSound && !media.isVideo) return fail(t('*ⓘ Se necesita un video*\n\nEl comando `#s+a` requiere un video con audio. Para imágenes, utiliza `#s`.', '*ⓘ A video is needed*\n\nThe `#s+a` command needs a video with audio. For images, use `#s`.'));

  const declaredSize = Number(media.content.fileLength) || 0;
  if (declaredSize > MAX_FILE_SIZE) return fail(sizeText(declaredSize));

  if (activeJobs >= MAX_STICKER_JOBS && !hasPriority()) return sendReaction(sock, message, '🕐');
  activeJobs++;

  let input;
  try {
    const { full, overlayText } = parseMediaBody(body);
    input = filepathTemp('stk_in', `.${media.ext}`);
    logCreating(message, stickerKind(media, withSound), overlayText);
    sendReaction(sock, message, '⏳');
    try {
      await downloadMedia(media.content, media.type, input);
    } catch (err) {
      if (err.tooBig) return await fail(sizeText(Math.max(err.bytes, declaredSize)));
      throw err;
    }

    await withQueueNotice(queueReply(reply), () => makeAndSendSticker({
      sock, message, reply, input, isVideo: media.isVideo, overlayText,
      withSound, creatorName, names, seconds: media.content.seconds, maxSeconds, preFilter: full ? null : SQUARE_CROP,
    }));
  } catch (error) {
    if (error instanceof FfmpegBusyError) return sendReaction(sock, message, '🕐');
    logger.error(t(`Error en #sticker: ${error?.stack || error}`, `Error in #sticker: ${error?.stack || error}`));
    await fail(getErrorMessage(error));
  } finally {
    activeJobs--;
    if (input) await fs.unlink(input).catch(() => {});
  }
};

const loggedHandler = async (message, ...rest) => {
  try {
    return await handler(message, ...rest);
  } finally {
    logCommandOnce(message);
  }
};

module.exports = { command: '#s', aliases: ['#sticker', '#stiker', '#s+a'], handler: loggedHandler, logsCommand: true, extractAudio, clipRange, soundFilter, takePackNames, parseMediaBody };
