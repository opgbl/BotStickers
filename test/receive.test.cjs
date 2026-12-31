'use strict';

process.env.BOT_LANG = 'es';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const indexSource = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const idle = () => new Promise(resolve => setImmediate(resolve));
const noop = () => {};
const firstChat = '100@s.whatsapp.net';
const otherChat = '200@s.whatsapp.net';

function message(id, chat = firstChat, time = Date.now()) {
  return {
    key: { id, remoteJid: chat, fromMe: false },
    message: { conversation: '#s' },
    messageTimestamp: Math.floor(time / 1000),
  };
}

async function startBot(onCommand = noop, { linked = true, pairingNumber, requestPairingCode, settings, owner } = {}) {
  const { makeEventBuffer, proto } = await import('@whiskeysockets/baileys');
  const startTime = Date.now();
  let now = startTime;
  let reconnect;
  let socket;
  const handled = [];
  const sent = [];
  const errors = [];
  const output = [];
  const infos = [];
  const timers = [];
  const pairingRequests = [];
  const plugin = {
    command: '#s',
    aliases: ['#s+a'],
    handler(msg, sock) {
      handled.push(msg.key);
      return onCommand(msg, sock);
    },
  };
  const baileys = {
    proto,
    default() {
      socket = {
        user: { id: '999:4@s.whatsapp.net', lid: '888:4@lid' },
        ev: makeEventBuffer({ debug: noop, trace: noop, warn: noop }), ws: new EventEmitter(),
        sendMessage(jid, content) { sent.push({ socket: this, jid, content }); },
        relayMessage(jid, content) { sent.push({ socket: this, jid, content }); },
        groupMetadata: () => new Promise(() => {}),
        requestPairingCode(number) {
          pairingRequests.push(number);
          return requestPairingCode ? requestPairingCode(pairingRequests.length) : Promise.resolve('ABCDEFGH');
        },
      };
      return socket;
    },
    Browsers: { ubuntu: noop },
    DisconnectReason: { connectionLost: 408, loggedOut: 401, restartRequired: 515 },
    makeCacheableSignalKeyStore: noop,
    useMultiFileAuthState: async () => ({ state: { creds: { registered: linked } }, saveCreds: noop }),
    fetchLatestBaileysVersion: async () => ({ version: [2, 0, 0] }),
  };
  const modules = {
    fs: { unlinkSync: noop, rmSync: noop },
    path,
    pino: () => ({}),
    'qrcode-terminal': {},
    './config/settings': settings || { isChatAllowed: () => true, getSetting: () => false },
    './config/owner': {
      OWNERS: [],
      isOwnerMessage: (key, sender) => !!owner && [sender, key?.remoteJidAlt, key?.participantAlt].includes(owner),
    },
    './utils/baileys': { loadBaileys: async () => baileys },
    './utils/common': require('../utils/common'),
    './utils/ffmpegQueue': { installFluentFfmpegQueue: noop, runWithPriority: run => run() },
    './utils/groupCache': require('../utils/groupCache'),
    './utils/lang': require('../utils/lang'),
    './utils/linkMedia': { findLink: () => false },
    './utils/logger': { info: msg => infos.push(msg), warn: noop, error: msg => errors.push(msg) },
    './utils/banner': { printBanner: async () => {} },
    './utils/pendingProgress': { installPendingProgress: noop, watchConfirmations: noop },
    './utils/mediaUpload': { logUploadErrors: noop, uploadAgent: undefined },
    './utils/loadProfile': { createLoadProfile: () => ({ wrapLogger: noop, install: noop }) },
    './utils/keyWriteBehind': { useKeyWriteBehind: keys => keys, discardPendingKeys: noop, removeSkippedKeyFiles: noop, installExitFlush: noop },
    './utils/quietSignal': { installQuietSignal: noop },
    './utils/rateLimit': {
      checkRateLimit: () => ({ limited: false }), shouldNotifyLimit: () => false, HEAVY_COMMANDS: new Set(), STICKER_COMMANDS: new Set(),
    },
    './utils/sendLimiter': require('../utils/sendLimiter'),
    './utils/soundSticker': { rememberSoundSticker: noop },
    './utils/tempCleaner': { startTempCleaner: noop },
  };
  vm.runInNewContext(indexSource, {
    __dirname: root,
    require(id) {
      if (id.startsWith('./plugins/')) return id === './plugins/stickers' ? plugin : {};
      if (!Object.hasOwn(modules, id)) throw new Error(`Dependencia sin simular: ${id}`);
      return modules[id];
    },
    Date: class extends Date { static now() { return now; } },
    process: { env: pairingNumber ? { PAIRING_NUMBER: pairingNumber } : {}, on: noop, platform: 'linux' },
    console: { log: msg => output.push(msg) },
    setTimeout(fn, ms) { timers.push({ fn, ms }); reconnect = fn; return 1; },
    clearTimeout: noop,
  }, { filename: 'index.js' });
  await idle();
  function checkConnection() {
    assert.deepEqual(errors, []);
    socket.ev.emit('connection.update', { connection: 'open' });
  }
  function disconnect(statusCode) {
    socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { statusCode } } });
    socket.ev.destroy();
    if (statusCode === 401) assert.match(errors.shift(), /cerró la sesión/);
  }
  async function reopenAfter(ms) {
    const previous = socket;
    now += ms;
    reconnect();
    await idle();
    checkConnection();
    assert.notEqual(previous, socket);
  }
  if (linked) checkConnection();
  return {
    handled,
    errors,
    output,
    infos,
    timers,
    pairingRequests,
    sent,
    disconnect,
    reopenAfter,
    startTime,
    advance(ms) { now += ms; },
    get socket() { return socket; },
    async deliver(type, ...messages) {
      socket.ev.emit('messages.upsert', { messages, type });
      await idle();
      assert.deepEqual(errors, []);
    },
    async reconnectAfter(ms, statusCode = 408) {
      disconnect(statusCode);
      await reopenAfter(ms);
    },
  };
}

test('un 428 conserva el comando almacenado en el búfer hasta la reconexión', async () => {
  const sockets = [];
  const bot = await startBot((msg, sock) => sockets.push(sock));
  const command = message('buffered');
  bot.socket.ev.buffer();
  await bot.deliver('notify', command);
  bot.disconnect(428);
  await idle();
  assert.deepEqual(bot.handled, []);
  await bot.reopenAfter(5_000);
  await idle();
  assert.deepEqual(bot.handled, [command.key]);
  assert.equal(sockets[0], bot.socket);
  await bot.deliver('append', command);
  assert.deepEqual(bot.handled, [command.key]);
});

for (const statusCode of [428, 401]) {
  test(`un envío pendiente después de un cierre ${statusCode} respeta la sesión`, async () => {
    const bot = await startBot();
    const previous = bot.socket;
    const content = { sticker: Buffer.from('resultado') };
    bot.disconnect(statusCode);
    const sending = previous.sendMessage(firstChat, content);
    await idle();
    assert.deepEqual(bot.sent, []);
    await bot.reopenAfter(5_000);
    await sending;
    const expected = statusCode === 428 ? [{ socket: bot.socket, jid: firstChat, content }] : [];
    assert.deepEqual(bot.sent, expected);
  });
}

for (const type of ['notify', 'append']) {
  test(`el comando recuperado con ${type} después de un aviso cifrado se ejecuta una sola vez`, async () => {
    const bot = await startBot();
    const command = message('retry');
    await bot.deliver('notify', { ...command, message: null, messageStubType: 2 });
    assert.equal(bot.handled.length, 0);
    await bot.deliver(type, command);
    await bot.deliver('notify', command);
    assert.deepEqual(bot.handled, [command.key]);
  });
}

test('dos chats pueden enviar comandos con el mismo identificador', async () => {
  const bot = await startBot();
  const first = message('shared');
  const second = message('shared', otherChat);
  await bot.deliver('notify', first, second);
  assert.deepEqual(bot.handled, [first.key, second.key]);
});

test('recupera una sola vez el video que el búfer entrega únicamente en el historial reciente', async () => {
  const bot = await startBot();
  const { proto } = await import('@whiskeysockets/baileys');
  const { RECENT, ON_DEMAND, FULL } = proto.HistorySync.HistorySyncType;
  const video = message('video');
  video.message = { videoMessage: { caption: '#s+a' } };
  const history = (syncType, messages) => bot.socket.ev.emit('messaging-history.set', {
    syncType, messages, chats: [], contacts: [],
  });
  history(ON_DEMAND, [message('pedido')]);
  history(FULL, [message('completo')]);
  bot.socket.ev.buffer();
  history(RECENT, [message('anterior', firstChat, bot.startTime - 5000), video]);
  await bot.deliver('notify', video);
  assert.deepEqual(bot.handled, []);
  bot.socket.ev.flush();
  await idle();
  assert.deepEqual(bot.handled, [video.key]);
  await bot.deliver('append', video);
  assert.deepEqual(bot.handled, [video.key]);
});

function videoMessage(id, caption, parent, associationType = 5) {
  const msg = message(id);
  msg.message = { videoMessage: { caption } };
  if (parent) {
    msg.message.messageContextInfo = { messageAssociation: { parentMessageKey: { id: parent }, associationType } };
    msg.message = { associatedChildMessage: { message: msg.message } };
  }
  return msg;
}

for (const childFirst of [true, false]) {
  test(`el video SD y su copia HD producen un sticker aunque llegue primero ${childFirst ? 'HD' : 'SD'}`, async () => {
    const bot = await startBot();
    const parent = videoMessage('sd', '#s+a');
    const child = videoMessage('hd', '#s+a', 'sd');
    const [first, second] = childFirst ? [child, parent] : [parent, child];
    await bot.deliver('notify', first);
    await bot.deliver('append', second, first);
    assert.deepEqual(bot.handled, [first.key]);
  });
}

for (const associationType of [22, 99]) {
  test(`la copia HD con asociación tipo ${associationType} no produce un segundo sticker`, async () => {
    const bot = await startBot();
    const parent = videoMessage('sd', '#s+a');
    const child = videoMessage('hd', '#s+a', 'sd', associationType);
    const assoc = child.message.associatedChildMessage.message.messageContextInfo.messageAssociation;
    assoc.parentMessageKey = { remoteJid: parent.key.remoteJid, fromMe: true, id: 'sd' };
    child.message = { messageContextInfo: child.message.associatedChildMessage.message.messageContextInfo, ...child.message };
    await bot.deliver('notify', parent);
    await bot.deliver('notify', child);
    assert.deepEqual(bot.handled, [parent.key]);
  });
}

test('acepta una descripción exclusiva de HD y los videos independientes que comparten un álbum', async () => {
  const bot = await startBot();
  const child = videoMessage('hd', '#s+a', 'sd');
  const orphan = videoMessage('sin-enlace', '#s+a');
  orphan.message.videoMessage.contextInfo = { pairedMediaType: 2 };
  orphan.message = { limitSharingMessage: { message: orphan.message } };
  const album = ['a', 'b'].map(id => videoMessage(id, '#s+a', 'album', 1));
  const other = videoMessage('otra-asociacion', '#s+a', 'sd', 14);
  await bot.deliver('notify', videoMessage('sd', ''), child, orphan, ...album, other);
  assert.deepEqual(bot.handled, [child, orphan, ...album, other].map(m => m.key));
});

test('tras una desconexión larga se reciben los comandos pendientes del proceso actual', async () => {
  const bot = await startBot();
  await bot.reconnectAfter(20 * 60_000);
  const duringOutage = message('offline', firstChat, bot.startTime + 60_000);
  const beforeStartup = message('stale', firstChat, bot.startTime - 180_000);
  await bot.deliver('append', beforeStartup, duringOutage);
  assert.deepEqual(bot.handled, [duringOutage.key]);
});

test('un grupo sin metadatos disponibles puede ejecutar un comando', async () => {
  const bot = await startBot();
  const command = message('group', '123@g.us');
  command.key.participant = firstChat;
  await bot.deliver('notify', command);
  assert.deepEqual(bot.handled, [command.key]);
});

test('un comando lento no frena a los demás comandos de la misma tanda', async () => {
  let resume;
  const pause = new Promise(resolve => { resume = resolve; });
  const bot = await startBot((msg) => {
    if (msg.key.id === 'first') return pause;
  });
  const first = message('first');
  const second = message('second');
  bot.deliver('notify', first, second);
  await idle();
  assert.deepEqual(bot.handled, [first.key, second.key]);
  resume();
  await idle();
});

test('tras una desvinculación la cuenta nueva recibe comandos', async () => {
  const bot = await startBot();
  await bot.reconnectAfter(5_000, 401);
  await bot.deliver('notify', message('afterLogout'));
  assert.deepEqual(bot.handled.map((k) => k.id), ['afterLogout']);
});

const qrReady = async (bot) => {
  bot.socket.ev.emit('connection.update', { qr: 'qr' });
  await idle();
};

test('pide el código de vinculación cuando WhatsApp está listo y una sola vez por conexión', async () => {
  const bot = await startBot(noop, { linked: false, pairingNumber: '50212345678' });
  assert.deepEqual(bot.pairingRequests, []);
  await qrReady(bot);
  await qrReady(bot);
  assert.deepEqual(bot.pairingRequests, ['50212345678']);
  assert.ok(bot.output.includes('\nCódigo de vinculación: ABCD-EFGH'));
});

test('si falla pedir el código lo vuelve a intentar sin esperar a otra conexión', async () => {
  const bot = await startBot(noop, {
    linked: false,
    pairingNumber: '50212345678',
    requestPairingCode: n => (n === 1 ? Promise.reject(new Error('Connection Closed')) : Promise.resolve('WXYZ1234')),
  });
  await qrReady(bot);
  const retry = bot.timers.at(-1);
  assert.equal(retry.ms, 5000);
  retry.fn();
  await idle();
  assert.equal(bot.pairingRequests.length, 2);
  assert.ok(bot.output.includes('\nCódigo de vinculación: WXYZ-1234'));
});

test('cuando el código vence avisa y el siguiente sale sin esperar más cada vez', async () => {
  const bot = await startBot(noop, { linked: false, pairingNumber: '50212345678' });
  for (let i = 0; i < 4; i++) {
    const previous = bot.socket;
    await qrReady(bot);
    bot.socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { statusCode: 408 } } });
    await idle();
    assert.ok(bot.output.at(-1).includes('El código ABCD-EFGH ya no sirve'));
    assert.equal(bot.timers.at(-1).ms, 5000);
    bot.timers.at(-1).fn();
    await idle();
    assert.notEqual(previous, bot.socket);
  }
  assert.equal(bot.pairingRequests.length, 4);
});

test('con #dueño off el dueño solo usa el bot en los chats permitidos y en su chat', async () => {
  const ownerJid = '500@s.whatsapp.net';
  const values = { ownerEverywhere: false };
  const settings = {
    isChatAllowed: (isGroup, id) => isGroup && id === 'si@g.us',
    getSetting: name => values[name],
  };
  const bot = await startBot(noop, { settings, owner: ownerJid });
  const own = (id, remoteJid, extra) => ({ ...message(id, remoteJid), key: { id, remoteJid, ...extra } });
  const inGroup = (id, chat) => own(id, chat, { fromMe: false, participant: ownerJid });
  await bot.deliver('notify',
    inGroup('grupo permitido', 'si@g.us'), inGroup('otro grupo', 'no@g.us'),
    own('mío en otro grupo', 'no@g.us', { fromMe: true }), own('mío con otra persona', otherChat, { fromMe: true }),
    own('mi chat', '999@s.whatsapp.net', { fromMe: true }), own('mi chat lid', '888@lid', { fromMe: true }),
    own('dueño al bot', ownerJid, { fromMe: false }),
    own('dueño al bot lid', '777@lid', { fromMe: false, remoteJidAlt: ownerJid }),
    own('otra persona', otherChat, { fromMe: false }));
  assert.deepEqual(bot.handled.map(key => key.id), ['grupo permitido', 'mi chat', 'mi chat lid', 'dueño al bot', 'dueño al bot lid']);
  values.ownerEverywhere = true;
  await bot.deliver('notify', inGroup('con acceso total', 'no@g.us'), own('otra persona 2', otherChat, { fromMe: false }));
  assert.equal(bot.handled.at(-1).id, 'con acceso total');
});

test('una conexión que se cierra enseguida espera cada vez más y una estable reinicia la espera', async () => {
  const bot = await startBot();
  for (const ms of [5000, 10000, 20000]) {
    bot.disconnect(403);
    assert.equal(bot.timers.at(-1).ms, ms);
    assert.match(bot.errors.shift(), /403/);
    await bot.reopenAfter(ms);
  }
  bot.advance(60_000);
  bot.disconnect(408);
  assert.equal(bot.timers.at(-1).ms, 5000);
});

test('sin código ni QR en pantalla, los fallos de conexión siguen esperando cada vez más', async () => {
  const bot = await startBot(noop, { linked: false, pairingNumber: '50212345678' });
  for (const ms of [5000, 10000, 20000]) {
    bot.socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { statusCode: 408 } } });
    await idle();
    assert.equal(bot.timers.at(-1).ms, ms);
    bot.timers.at(-1).fn();
    await idle();
  }
});
