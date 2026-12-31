'use strict';

process.env.BOT_LANG = 'es';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { Image } = require('node-webpmux');
const { checkRateLimit, shouldNotifyLimit, rateLimitMessage } = require('../utils/rateLimit');

function loadWith(file, dependencies) {
  const filename = require.resolve(file);
  const localRequire = createRequire(filename);
  const mod = { exports: {} };
  const load = vm.compileFunction(fs.readFileSync(filename, 'utf8'), ['require', 'module', '__dirname'], { filename });
  load(id => dependencies[id] ?? localRequire(id), mod, path.dirname(filename));
  return mod.exports;
}

test('la espera automática de #s+a conserva el aviso del límite de seis conversiones', t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const check = () => checkRateLimit('quota-test', { heavy: true, sticker: true });
  for (let i = 0; i < 6; i++) {
    assert.equal(check().limited, false);
    if (i < 5) now += 5000;
  }
  now += 2000;
  const wait = check();
  assert.equal(wait.reason, 'heavyCooldown');
  now += wait.remaining * 1000;
  const refusal = check();
  assert.equal(refusal.reason, 'heavy');
  assert.equal(shouldNotifyLimit(refusal), true);
  assert.match(rateLimitMessage(refusal), /6 conversiones por minuto/);
  assert.equal(shouldNotifyLimit(check()), false);
  now += 60000;
  assert.equal(check().limited, false);
});

test('un fallo al crear temporales avisa y libera el cupo de conversión en cada intento', async () => {
  let storageFull = true;
  const plugin = loadWith('../plugins/stickers', {
    '../utils/logger': { info() {}, error() {} },
    '../utils/linkMedia': {},
    '../utils/common': {
      ...require('../utils/common'),
      filepathTemp() {
        if (storageFull) throw Object.assign(new Error('disco lleno'), { code: 'ENOSPC' });
        return 'temporal-de-prueba';
      },
    },
    fs: { existsSync: () => false, promises: { unlink: async () => {} } },
    '../utils/downloadFile': {
      downloadToFile: async () => { throw Object.assign(new Error(), { userMsg: 'descarga iniciada' }); },
    },
    '../utils/soundSticker': {},
  });
  const replies = [];
  const sock = { sendMessage: async () => {} };
  const send = () => plugin.handler({ key: { remoteJid: 'chat' }, message: { videoMessage: { caption: '#s+a' } } },
    sock, text => replies.push(text));
  for (let i = 0; i < 30; i++) await send();
  assert.equal(replies.length, 30);
  assert.ok(replies.every(text => text.includes('espacio')));
  storageFull = false;
  await send();
  assert.equal(replies.at(-1), 'descarga iniciada');
});

test('el mensaje enviado contiene un sticker con sus dimensiones reales y su pista de audio', async () => {
  const { proto, generateWAMessageContent, normalizeMessageContent } = await import('@whiskeysockets/baileys');
  const { sendSoundSticker, findSoundStickerAudio } = loadWith('../utils/soundSticker', {
    fs: { readFileSync: () => '{}', promises: { writeFile: async () => {} } },
  });
  const img = await Image.getEmptyImage(true);
  img.convertToAnim();
  const frame = await Image.generateFrame({ img: await Image.getEmptyImage() });
  const sticker = await img.save(null, { width: 12, height: 8, frames: [frame, frame] });
  // Ogg Opus de 1 s en silencio, como el que sale de extractAudio
  const audio = Buffer.from('T2dnUwACAAAAAAAAAAAAAAAAAAAAAAIotXIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAAAAAAABAAAASZW+VAEuT3B1c1RhZ3MGAAAAZmZtcGVnAQAAABQAAABlbmNvZGVyPUxhdmMgbGlib3B1c09nZ1MAAIC7AAAAAAAAAAAAAAIAAAAKgBc+MgcGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGCAvmOyOrYAgIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxggIrLMOxk9nZ1MABLi8AAAAAAAAAAAAAAMAAADEnFduAQYICKyzDsY=', 'base64');
  const upload = async (_, { mediaType }) => ({ mediaUrl: 'https://example.invalid/' + mediaType, directPath: '/' + mediaType });
  const sock = {
    async sendMessage(jid, content) {
      const built = await generateWAMessageContent(content, { upload, jid });
      const message = proto.Message.decode(proto.Message.encode(built).finish());
      return { key: { remoteJid: jid, id: 'ENVIADO' }, message };
    },
  };
  const sent = await sendSoundSticker(sock, '200@s.whatsapp.net', { sticker, audio });
  assert.ok(sent.message.audioStickerMessage);
  assert.ok(!sent.message.stickerMessage);
  const visual = normalizeMessageContent(sent.message).stickerMessage;
  assert.equal(visual.directPath, '/sticker');
  assert.equal(visual.width, 12);
  assert.equal(visual.height, 8);
  assert.equal(visual.isAnimated, true);
  assert.equal(visual.audioMessage.directPath, '/audio');
  assert.equal(visual.audioMessage.seconds, 1);
  assert.equal(findSoundStickerAudio('ENVIADO').directPath, '/audio');
});

function loadSendLimiter() {
  delete global.__sendLimiter;
  delete global.__sendPause;
  const warnings = [];
  const mod = loadWith('../utils/sendLimiter', {
    './logger': { info() {}, warn: msg => warnings.push(msg) },
    './ffmpegQueue': { hasPriority: () => false },
  });
  return { ...mod, warnings };
}

const overlimit = () => Object.assign(new Error('rate-overlimit'), { data: 429 });

async function advance(t, ms) {
  for (let i = 0; i < 50; i++) await Promise.resolve();
  t.mock.timers.tick(ms);
  for (let i = 0; i < 50; i++) await Promise.resolve();
}

test('rate-overlimit pausa los envíos y reenvía el mismo sticker', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const { installSendLimiter, warnings } = loadSendLimiter();
  const calls = [];
  let failNext = true;
  const sock = {
    async sendMessage(jid, content) {
      calls.push({ at: Date.now(), content });
      if (failNext) { failNext = false; throw overlimit(); }
      return { key: { id: 'ok' } };
    },
    async relayMessage() {},
  };
  installSendLimiter(sock);

  const sticker = Buffer.from('webp');
  let result;
  sock.sendMessage('g@g.us', { sticker }).then(r => { result = r; });
  let text;
  await advance(t, 3000);
  sock.sendMessage('g@g.us', { text: 'hola' }).then(r => { text = r; });

  await advance(t, 3000);
  assert.equal(calls.length, 1);
  assert.equal(warnings.length, 1);
  assert.equal(result, undefined);

  await advance(t, 3 * 60 * 1000);
  await advance(t, 3000);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].content.sticker, sticker);
  assert.ok(calls[1].at >= 1_000_000 + 3 * 60 * 1000);
  assert.deepEqual(result, { key: { id: 'ok' } });
  assert.deepEqual(text, { key: { id: 'ok' } });
});

test('la pausa sube a 6 min si WhatsApp insiste y se rinden tras 3 reintentos', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const { installSendLimiter, warnings } = loadSendLimiter();
  let calls = 0;
  const sock = { async sendMessage() { calls++; throw overlimit(); }, async relayMessage() {} };
  installSendLimiter(sock);

  let error;
  sock.sendMessage('g@g.us', { text: 'x' }).catch(e => { error = e; });
  for (let i = 0; i < 40 && !error; i++) await advance(t, 60 * 1000);
  assert.equal(calls, 4);
  assert.match(error.message, /rate-overlimit/);
  assert.deepEqual(warnings.map(w => w.match(/(\d+) min/)[1]), ['3', '6', '6', '6']);
});

test('una reacción con rate-overlimit no se reintenta', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const { installSendLimiter } = loadSendLimiter();
  let calls = 0;
  const sock = { async sendMessage() { calls++; throw overlimit(); }, async relayMessage() {} };
  installSendLimiter(sock);

  let done = false;
  sock.sendMessage('g@g.us', { react: { text: '✅' } }).then(() => { done = true; });
  await advance(t, 1000);
  assert.equal(done, true);
  assert.equal(calls, 1);
});

test('un sticker con sonido recibido se lee como sticker con su audio', async () => {
  const { proto } = await import('@whiskeysockets/baileys');
  const { unwrapMessage } = require('../utils/common');
  const raw = proto.Message.encode({
    audioStickerMessage: { message: { stickerMessage: { directPath: '/sticker', audioMessage: { directPath: '/audio', seconds: 2 } } } },
  }).finish();
  const sticker = unwrapMessage(proto.Message.decode(raw))?.stickerMessage;
  assert.equal(sticker?.directPath, '/sticker');
  assert.equal(sticker?.audioMessage?.directPath, '/audio');
});

test('los secretos de mensajes no se guardan en la sesión', async () => {
  const { useKeyWriteBehind } = require('../utils/keyWriteBehind');
  const writes = [];
  const keys = useKeyWriteBehind({ get: async () => ({ x: 1 }), set: async (d) => writes.push(d) });
  await keys.set({ 'message-secret': { a: { secret: 1 } }, 'pre-key': { 1: { k: 1 } } });
  assert.deepEqual(writes, [{ 'pre-key': { 1: { k: 1 } } }]);
  assert.deepEqual(await keys.get('message-secret', ['a']), {});
});

test('el tramo se separa del link y del texto entre comillas', () => {
  const { parseLinkBody } = require('../utils/linkMedia');
  const parse = (args) => parseLinkBody(`#s+a https://youtu.be/abcdefghijk?t=5 ${args}`);
  assert.deepEqual(parse('0:15-0:25 completo "hola"'), { body: '#s+a "hola"', full: true, range: { start: 15, end: 25 } });
  assert.deepEqual(parse('1:02:03').range, { start: 3723, end: Infinity });
  assert.deepEqual(parse('0:05 – 0:09').range, { start: 5, end: 9 });
  assert.deepEqual(parse('"0:15"'), { body: '#s+a "0:15"', full: false, range: null });
  assert.equal(parse('hola').range, null);
  for (const bad of ['0:25-0:15', '0:0-1-00', '0:5-0:10', '0.15-0.25', '15-25', '0:75', '0:15 - 25', '0:15 a 0:25', '15-25 completo "hola"']) {
    assert.throws(() => parse(bad), (e) => /Tramo inválido[^]*`#s\+a <link> 0:15-0:25`/.test(e.userMsg), bad);
  }
  for (const text of ['', '2026', '12-12-2026', 'te amo 24-7', 'a', '"15-25"']) assert.equal(parse(text).range, null, text);
});

test('el cartel de actualización queda alineado y reconoce toques y teclas', () => {
  const { renderPoster, readAnswer } = require('../utils/updatePoster');
  const plain = (_code, text) => text;
  const lines = Array.from({ length: 10 }, (_, i) => `Cambio ${i + 1} con una descripción larga que ocupa más de una línea`);
  for (const [columns, rows] of [[42, 15], [53, 25], [54, 50], [120, 30]]) {
    const offer = { versions: '1111111 → 2222222', date: 'hace 12 días', count: 14, lines };
    const poster = renderPoster(offer, columns, rows, plain);
    assert.equal(new Set(poster.lines.slice(0, -1).map((l) => l.length)).size, 1);
    assert.ok(poster.lines[0].length <= columns && poster.lines.length <= rows);
    for (const { value, x1, x2, y1 } of poster.areas) {
      assert.match(poster.lines[y1].slice(x1 - 1, x2), value ? /^│ +ACTUALIZAR +│$/ : /^│ +AHORA NO +│$/);
      assert.equal(readAnswer(`\x1b[<0;${x1 + 3};${y1 + 1}M\x1b[<0;${x1 + 3};${y1 + 1}m`, poster.areas), value);
    }
    assert.equal(readAnswer('\x1b[<0;1;1M', poster.areas), null);
    assert.equal(readAnswer('s', poster.areas), true);
    assert.equal(readAnswer('N', poster.areas), false);
    assert.equal(readAnswer('\r', poster.areas), null);
  }
});

test('el adelanto del sonido conserva la duración y no toca #s-audio', () => {
  const { soundFilter } = require('../plugins/stickers');
  const base = 'aresample=48000:async=1:first_pts=0';
  assert.equal(soundFilter(0, 0), base);
  assert.equal(soundFilter(0, 0.08), `${base},atrim=start=0.080,asetpts=PTS-STARTPTS,apad=pad_dur=0.08`);
  assert.equal(soundFilter(0.5, 0.08), `atrim=start=0.500,asetpts=PTS-STARTPTS,${soundFilter(0, 0.08)}`);
});
