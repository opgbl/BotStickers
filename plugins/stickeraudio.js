'use strict';

const fs = require('fs').promises;
const crypto = require('crypto');
const webpmux = require('node-webpmux');
const logger = require('../utils/logger');
const { t } = require('../utils/lang');
const { downloadContentFromMessage } = require('../utils/baileys');
const { downloadToFile } = require('../utils/downloadFile');
const { sendReaction, unwrapMessage, filepathTemp } = require('../utils/common');
const { takeRange } = require('../utils/timeRange');
const { sendSoundSticker } = require('../utils/soundSticker');
const { withUploadRetry } = require('../utils/mediaUpload');
const { stickerSeconds } = require('../config/settings');
const { extractAudio, clipRange } = require('./stickers');

const WAIT_MS = 2 * 60 * 1000;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 60 * 1000;

const pending = new Map();

const senderOf = (message) => (message.key.participant || message.key.remoteJid).replace(/:\d+@/, '@');
const pendingKey = (message) => `${message.key.remoteJid}|${senderOf(message)}`;

function quotedTarget(message) {
  const m = unwrapMessage(message.message);
  const quoted = unwrapMessage(m?.extendedTextMessage?.contextInfo?.quotedMessage);
  if (!quoted) return null;
  if (quoted.stickerMessage) return { sticker: quoted.stickerMessage };
  if (quoted.audioMessage) return { audio: { content: quoted.audioMessage, type: 'audio' } };
  const doc = quoted.documentMessage;
  if (doc && /^audio\//i.test(doc.mimetype || '')) return { audio: { content: doc, type: 'document' } };
  return null;
}

async function downloadSticker(stickerMsg) {
  const chunks = [];
  for await (const chunk of await downloadContentFromMessage(stickerMsg, 'sticker')) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const isWebp = (buf) => buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';

const EXIF_HEADER = Buffer.from([
  0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
  0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
]);

function readExifJson(exif) {
  const start = exif?.indexOf('{') ?? -1;
  const end = exif?.lastIndexOf('}') ?? -1;
  if (start < 0 || end < start) return {};
  try {
    return JSON.parse(exif.slice(start, end + 1).toString('utf8')) || {};
  } catch {
    return {};
  }
}

const KEPT_EXIF_FIELDS = ['sticker-pack-name', 'sticker-pack-publisher', 'emojis'];

// Un sticker con sonido trae en su EXIF el sound-sha256 del audio original, y WhatsApp
// no reproduce un audio distinto a ese.
// La copia conserva solo nombre, autor y emojis, con un id de paquete nuevo y sin XMP.
async function freshCopy(buf) {
  const img = new webpmux.Image();
  await img.load(buf);
  const old = readExifJson(img.exif);
  const data = { 'sticker-pack-id': crypto.randomBytes(32).toString('hex') };
  for (const k of KEPT_EXIF_FIELDS) if (old[k] !== undefined) data[k] = old[k];
  const json = Buffer.from(JSON.stringify(data), 'utf8');
  img.exif = Buffer.concat([EXIF_HEADER, json]);
  img.exif.writeUInt32LE(json.length, 14);
  img.xmp = undefined;
  return img.save(null);
}

function takePending(key) {
  const job = pending.get(key);
  if (!job) return {};
  clearTimeout(job.timer);
  pending.delete(key);
  return job;
}

function savePending(key, part, reply) {
  const timer = setTimeout(() => {
    pending.delete(key);
    reply(t('*⌛ Tiempo agotado*\n\nVuelve a usar `#s-audio`.', '*⌛ Time is up*\n\nUse `#s-audio` again.'));
  }, WAIT_MS);
  timer.unref?.();
  pending.set(key, { ...part, timer });
}

async function buildSoundSticker(sock, message, reply, { sticker, audio, range }, maxSeconds) {
  const input = filepathTemp('saud_in', '.audio');
  sendReaction(sock, message, '⏳');
  try {
    await downloadToFile(audio.content, audio.type, input, { maxBytes: MAX_AUDIO_BYTES, timeoutMs: DOWNLOAD_TIMEOUT });
    const clip = await clipRange(input, range, maxSeconds);
    const sound = await extractAudio(input, clip.maxSeconds, clip.start);
    if (!sound) {
      await sendReaction(sock, message, '❌');
      return reply(t('*❌ No se pudo leer el audio*\n\nPrueba con otra nota de voz o audio.', '*❌ The audio could not be read*\n\nTry another voice note or audio.'));
    }
    await withUploadRetry(sock, () => sendSoundSticker(sock, message.key.remoteJid, { sticker, ...sound }, { quoted: message }));
    await sendReaction(sock, message, '✅');
  } catch (e) {
    if (!e.userMsg) logger.error(`[#s-audio] ${e?.stack || e}`);
    await sendReaction(sock, message, '❌');
    if (e.userMsg) return reply(e.userMsg);
    if (e.tooBig) return reply(t(`*⚠️ Audio demasiado grande*\n\nEl límite es de ${MAX_AUDIO_BYTES / 1048576} MB.`, `*⚠️ Audio too large*\n\nThe limit is ${MAX_AUDIO_BYTES / 1048576} MB.`));
    await reply(t('*❌ Error al agregar el sonido*\n\nInténtalo de nuevo.', '*❌ Error adding the sound*\n\nPlease try again.'));
  } finally {
    await fs.unlink(input).catch(() => {});
  }
}

const handler = async (message, sock, reply, _isGroup, body, owner = false) => {
  const target = quotedTarget(message);
  if (!target) {
    return reply(t('*Sonido para sticker*\n\nResponde al sticker y luego al audio con `#s-audio`.\n\n_Para usar solo una parte del audio:_ `#s-audio 0:15-0:25`', '*Sticker sound*\n\nReply to the sticker and then to the audio with `#s-audio`.\n\n_To use only part of the audio:_ `#s-audio 0:15-0:25`'));
  }
  let range;
  try {
    ({ range } = takeRange(body, '#s-audio'));
  } catch (e) {
    return reply(e.userMsg);
  }

  const key = pendingKey(message);
  const part = { ...target };
  if (part.sticker) {
    try {
      part.sticker = await downloadSticker(part.sticker);
    } catch (e) {
      logger.error(t(`[#s-audio] No se pudo bajar el sticker: ${e.message}`, `[#s-audio] Couldn't download the sticker: ${e.message}`));
      return reply(t('*❌ Error de descarga*\n\nNo se pudo descargar el sticker.', '*❌ Download error*\n\nThe sticker could not be downloaded.'));
    }
    if (!isWebp(part.sticker)) return reply(t('*⚠️ Sticker no compatible*\n\nEste tipo de sticker no admite sonido.', '*⚠️ Unsupported sticker*\n\nThis type of sticker cannot have sound.'));
    try {
      part.sticker = await freshCopy(part.sticker);
    } catch (e) {
      logger.warn(t(`[#s-audio] No se pudo renovar el id del sticker: ${e.message}`, `[#s-audio] Couldn't renew the sticker id: ${e.message}`));
    }
  }

  const saved = takePending(key);
  const job = { sticker: part.sticker || saved.sticker, audio: part.audio || saved.audio, range: range || saved.range };
  if (job.sticker && job.audio) return buildSoundSticker(sock, message, reply, job, stickerSeconds(owner));

  savePending(key, job, reply);
  await sendReaction(sock, message, '☑️');
  await reply(job.sticker
    ? t(`*Sticker elegido*\n\nResponde al audio con \`#s-audio\`.\n\n_Máximo ${stickerSeconds(owner)} s. Para usar solo una parte:_ \`#s-audio 0:15-0:25\``, `*Sticker selected*\n\nReply to the audio with \`#s-audio\`.\n\n_Up to ${stickerSeconds(owner)} s. To use only part of it:_ \`#s-audio 0:15-0:25\``)
    : t('*Audio elegido*\n\nResponde al sticker con `#s-audio`.', '*Audio selected*\n\nReply to the sticker with `#s-audio`.'));
};

module.exports = {
  command: '#s-audio',
  aliases: ['#sonido'],
  handler,
};
