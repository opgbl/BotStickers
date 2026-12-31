'use strict';

const fs = require('fs').promises;
const logger = require('../utils/logger');
const { t } = require('../utils/lang');
const { downloadToFile } = require('../utils/downloadFile');
const { sendReaction, unwrapMessage, filepathTemp } = require('../utils/common');
const { execFfmpeg, FfmpegBusyError } = require('../utils/ffmpegQueue');
const { withUploadRetry } = require('../utils/mediaUpload');
const { resolveFfmpegPath, SAFE_INPUT } = require('../utils/ffmpegBin');

const ffmpegPath = resolveFfmpegPath();

const MAX_FILE_SIZE = 30 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 2 * 60 * 1000;
const FFMPEG_TIMEOUT = 2 * 60 * 1000;

const usage = () => t('Envía un video con `#cmp3` o responde a un video con `#cmp3`.', 'Send a video with `#cmp3` or reply to a video with `#cmp3`.');

function findVideo(message) {
  const own = unwrapMessage(message.message);
  const pick = (m) => {
    if (m?.videoMessage) return { content: m.videoMessage, type: 'video' };
    const doc = m?.documentMessage;
    if (doc && /^video\//i.test(doc.mimetype || '')) return { content: doc, type: 'document' };
    return null;
  };
  const direct = pick(own);
  if (direct) return direct;
  for (const v of Object.values(own || {})) {
    const quoted = v?.contextInfo?.quotedMessage;
    if (quoted) return pick(unwrapMessage(quoted)) || { invalid: true };
  }
  return null;
}

function toMp3(input, output) {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y', ...SAFE_INPUT, '-i', input,
    '-vn', '-map', '0:a:0', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', output,
  ];
  return new Promise((resolve, reject) => {
    execFfmpeg(ffmpegPath, args, { timeout: FFMPEG_TIMEOUT }, (err, _out, stderr) => {
      if (!err) return resolve();
      if (err instanceof FfmpegBusyError) return reject(err);
      const detail = String(stderr || '').trim();
      const error = new Error(`${err.message} ${detail.split('\n').slice(-2).join(' | ')}`);
      error.noAudio = /matches no streams|does not contain any stream/i.test(detail);
      error.timeout = !!err.killed;
      reject(error);
    });
  });
}

const handler = async (message, sock, reply) => {
  const video = findVideo(message);
  if (!video) return reply(`${t('*Video a MP3*', '*Video to MP3*')}\n\n${usage()}`);
  if (video.invalid) return reply(`${t('*⚠️ Se necesita un video*', '*⚠️ A video is needed*')}\n\n${usage()}`);

  const declared = Number(video.content.fileLength) || 0;
  const tooBig = (bytes) => reply(t(`*⚠️ Límite de tamaño excedido*\n\n› Tamaño del video: ${(bytes / 1048576).toFixed(1)} MB\n› Límite permitido: ${MAX_FILE_SIZE / 1048576} MB`, `*⚠️ Size limit exceeded*\n\n› Video size: ${(bytes / 1048576).toFixed(1)} MB\n› Allowed limit: ${MAX_FILE_SIZE / 1048576} MB`));
  if (declared > MAX_FILE_SIZE) return tooBig(declared);

  const input = filepathTemp('cmp3_in', '.mp4');
  const output = filepathTemp('cmp3_out', '.mp3');
  sendReaction(sock, message, '⏳');
  try {
    await downloadToFile(video.content, video.type, input, { maxBytes: MAX_FILE_SIZE, timeoutMs: DOWNLOAD_TIMEOUT });
    await toMp3(input, output);
    const audio = await fs.readFile(output);
    await withUploadRetry(sock, () => sock.sendMessage(message.key.remoteJid, {
      audio, mimetype: 'audio/mpeg',
    }, { quoted: message }));
    await sendReaction(sock, message, '✅');
  } catch (e) {
    if (e instanceof FfmpegBusyError) return sendReaction(sock, message, '🕐');
    await sendReaction(sock, message, '❌');
    if (e.tooBig) return tooBig(Math.max(e.bytes || 0, declared));
    if (e.noAudio) return reply(t('*ⓘ Video sin audio*\n\nEl video no contiene audio.', '*ⓘ Video without audio*\n\nThe video has no audio.'));
    logger.error(`[#cmp3] ${e?.stack || e}`);
    if (e.timeout) return reply(t('*❌ Tiempo de espera agotado*\n\nLa conversión tardó demasiado. Inténtalo de nuevo.', '*❌ Timed out*\n\nThe conversion took too long. Please try again.'));
    await reply(t('*❌ Conversión fallida*\n\nNo se pudo convertir el video a MP3.', '*❌ Conversion failed*\n\nThe video could not be converted to MP3.'));
  } finally {
    await Promise.all([fs.unlink(input).catch(() => {}), fs.unlink(output).catch(() => {})]);
  }
};

module.exports = { command: '#cmp3', handler };
