'use strict';

const fs = require('fs');
const { t } = require('./lang');
const path = require('path');
const { execFile } = require('child_process');
const { resolveFfmpegPath } = require('./ffmpegBin');
const { ytDlpPath } = require('./linkMedia');
const { getSetting } = require('../config/settings');
const { wrapText: wrap } = require('./wrapText');

const useColor = !!process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);

function toolStatus(file, args) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 15000 }, (err) => {
      if (!err) return resolve('OK');
      resolve(err.code === 'ENOENT' ? t('no instalado', 'not installed') : t('sin respuesta', 'no response'));
    });
  });
}

const ROOT = path.join(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').trim();

function commitSha() {
  try {
    const head = read('.git', 'HEAD');
    if (!head.startsWith('ref: ')) return head;
    const ref = head.slice(5);
    try { return read('.git', ref); } catch {}
    const line = read('.git', 'packed-refs').split('\n').find((l) => l.endsWith(` ${ref}`));
    if (line) return line.split(' ')[0];
  } catch {}
  try { return JSON.parse(read('config', 'update.json')).sha || ''; } catch {}
  return '';
}

function version() {
  const sha = commitSha();
  return sha ? ` · ${sha.slice(0, 7)}` : '';
}

function baileysVersion() {
  try {
    return JSON.parse(read('node_modules', '@whiskeysockets', 'baileys', 'package.json')).version;
  } catch {
    return t('no instalado', 'not installed');
  }
}

const ownerEverywhere = () => getSetting('ownerEverywhere') !== false;

function groupsText() {
  if (getSetting('groups') === false) return ownerEverywhere() ? t('Solo el dueño · Grupos desactivados', 'Owner only · Groups turned off') : t('Desactivados', 'Turned off');
  const n = (getSetting('allowedGroups') || []).length;
  if (!n) return t('Todos los grupos', 'All groups');
  return n === 1 ? t('1 grupo permitido', '1 allowed group') : t(`${n} grupos permitidos`, `${n} allowed groups`);
}

function privateText() {
  if (getSetting('private') !== false) return t('Todos los usuarios', 'All users');
  return ownerEverywhere() ? t('Solo el dueño · Privados desactivados', 'Owner only · Private chats turned off') : t('Solo el chat del dueño', 'Only the owner\'s chat');
}

function linksText() {
  return getSetting('links') === false ? t('Solo el dueño · Links desactivados', 'Owner only · Links turned off') : t('Todos los usuarios', 'All users');
}

function limitsText() {
  return getSetting('rateLimit') === false ? t('10 comandos / 10 s por persona', '10 commands / 10 s per person') : t('Activados', 'Turned on');
}

async function printBanner() {
  const [ffmpeg, ytDlp] = await Promise.all([
    toolStatus(resolveFfmpegPath(), ['-version']),
    toolStatus(ytDlpPath(), ['--version']),
  ]);
  const columns = process.stdout.isTTY ? process.stdout.columns - 1 : 0;
  const bar = (text) => paint('2', text);
  const status = (text) => text
    .replace(/\bOK\b/g, paint('32', 'OK'))
    .replace(/no instalado|sin respuesta|not installed|no response/g, (m) => paint('33', m));
  const row = (label, value) => wrap(value, columns && columns - 18)
    .map((part, i) => `${bar('│')} ${(i ? '' : label).padEnd(16)}${status(part)}`);
  const title = wrap(`BotStickers${version()}`, columns && columns - 3)
    .map((part, i) => `${bar(i ? '│ ' : '╭─')} ${part}`);
  console.log([
    ...title,
    ...row('Runtime', `Node ${process.versions.node}`),
    ...row('Baileys', baileysVersion()),
    ...row(t('Motores', 'Tools'), `ffmpeg: ${ffmpeg} · yt-dlp: ${ytDlp}`),
    `${bar('├─')} ${t('Configuración', 'Settings')}`,
    ...row(t('Grupos', 'Groups'), groupsText()),
    ...row(t('Privados', 'Private chats'), privateText()),
    ...row(t('Dueño', 'Owner'), ownerEverywhere() ? t('Todos los chats', 'All chats') : t('Solo chats permitidos', 'Only allowed chats')),
    ...row(t('Límites', 'Limits'), limitsText()),
    ...row(t('Stickers links', 'Link stickers'), linksText()),
    bar(`╰${'─'.repeat(Math.max(10, Math.min(38, (columns || 39) - 1)))}`),
    '',
  ].join('\n'));
}

module.exports = { printBanner };
