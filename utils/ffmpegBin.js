'use strict';

function resolveFfmpegPath() {
  return process.env.FFMPEG_PATH || 'ffmpeg';
}

function resolveFfprobePath() {
  if (process.env.FFPROBE_PATH) return process.env.FFPROBE_PATH;
  return resolveFfmpegPath().replace(/ffmpeg(\.exe)?$/i, (_, ext) => `ffprobe${ext || ''}`);
}

const MEDIA_FORMATS = [
  'mov', 'mp4', 'm4a', '3gp', '3g2', 'mj2', 'matroska', 'webm', 'avi', 'asf', 'flv', 'mpeg', 'mpegts', 'mpegvideo',
  'm4v', 'h264', 'hevc', 'ogg', 'gif', 'image2', 'jpeg_pipe', 'png_pipe', 'apng', 'webp', 'webp_pipe', 'webp_anim', 'bmp_pipe', 'tiff_pipe',
].join(',');

const SAFE_INPUT = ['-protocol_whitelist', 'file', '-format_whitelist', MEDIA_FORMATS];

module.exports = { resolveFfmpegPath, resolveFfprobePath, SAFE_INPUT };
