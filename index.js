'use strict';

const fs = require('fs');
const path = require('path');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const logger = require('./utils/logger');
const { t } = require('./utils/lang');
require('./utils/quietSignal').installQuietSignal();
const { getMessageContent, dualUploadParentId } = require('./utils/common');
const { loadBaileys } = require('./utils/baileys');
const { checkRateLimit, shouldNotifyLimit, rateLimitMessage, HEAVY_COMMANDS, STICKER_COMMANDS } = require('./utils/rateLimit');
const { isOwner, isOwnerMessage, addOwner, OWNERS } = require('./config/owner');
const { isChatAllowed, getSetting } = require('./config/settings');
const { findLink } = require('./utils/linkMedia');
const { rememberSoundSticker } = require('./utils/soundSticker');
const { installSendLimiter } = require('./utils/sendLimiter');
const { installGroupCache, cachedGroupMetadata, getCachedGroupMetadata } = require('./utils/groupCache');
const { startTempCleaner } = require('./utils/tempCleaner');
const { printBanner } = require('./utils/banner');
const { installPendingProgress, watchConfirmations } = require('./utils/pendingProgress');
const { createLoadProfile } = require('./utils/loadProfile');
const { logUploadErrors, uploadAgent } = require('./utils/mediaUpload');
const { useKeyWriteBehind, discardPendingKeys, removeSkippedKeyFiles, installExitFlush } = require('./utils/keyWriteBehind');
const { installFluentFfmpegQueue, runWithPriority } = require('./utils/ffmpegQueue');
installFluentFfmpegQueue();

const commands = new Map();
for (const name of ['stickers', 'stickeraudio', 'reaccion', 'toimg', 'tomp4', 'cmp3', 'namesticker', 'recortar', 'owner', 'idioma', 'menu']) {
  const plugin = require(`./plugins/${name}`);
  for (const c of [plugin.command, ...(plugin.aliases || [])]) commands.set(c, plugin);
}

const AUTH_DIR = path.join(__dirname, 'baileys_auth_info');
const QR_FILE = path.join(__dirname, 'qr.txt');
let pairingNumber = (process.env.PAIRING_NUMBER || '').replace(/\D/g, '');
let pairingAsked = !!pairingNumber;
let sessionReset = false;
let wasConnected = false;
let skippedKeysRemoved = false;

function isLinked(creds) {
  return !!(creds.registered || creds.account);
}

function confirmWithEnter(rl) {
  return new Promise((resolve) => {
    const done = (ok) => {
      rl.off('line', onLine);
      rl.off('SIGINT', onCancel);
      resolve(ok);
    };
    const onLine = () => done(true);
    const onCancel = () => {
      rl.setPrompt('');
      rl.write(null, { ctrl: true, name: 'u' });
      done(false);
    };
    rl.on('line', onLine);
    rl.on('SIGINT', onCancel);
    rl.setPrompt(t('Presiona Enter para confirmar o Ctrl + C para escribirlo otra vez. ', 'Press Enter to confirm or Ctrl + C to type it again. '));
    rl.prompt();
  });
}

function askPairingNumber() {
  if (!process.stdin.isTTY) return Promise.resolve('');
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const question = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(String(a || '').trim())));
  const askMode = async () => {
    console.log(t('\n¿Cómo quieres vincular el bot?', '\nHow do you want to link the bot?'));
    console.log(t('1. Con código', '1. With a code'));
    console.log(t('2. Con QR', '2. With a QR'));
    const mode = await question(t('Escribe 1 o 2: ', 'Type 1 or 2: '));
    if (mode === '1' || mode === '2') return mode;
    console.log(t('Opción no válida.', 'Invalid option.'));
    return askMode();
  };
  const askNumber = async () => {
    console.log(t('\nEscribe el número de WhatsApp del bot todo junto, sin espacios y con el código de país.', '\nType the bot\'s WhatsApp number all together, with no spaces and with the country code.'));
    console.log(t('Ejemplo: 50212345678 o +50212345678.', 'Example: 50212345678 or +50212345678.'));
    const num = (await question(t('Número: ', 'Number: '))).replace(/\D/g, '');
    if (num.length >= 8 && num.length <= 15) return confirmNumber(num);
    console.log(t('Número no válido. Escríbelo todo junto con el código de país, por ejemplo 50212345678 o +50212345678.', 'Invalid number. Type it all together with the country code, for example 50212345678 or +50212345678.'));
    return askNumber();
  };
  const confirmNumber = async (num) => {
    console.log(t(`\n¿Estás seguro de que +${num} es el número que vas a vincular?`, `\nAre you sure +${num} is the number you're going to link?`));
    console.log(t('Si te equivocaste, el código no va a funcionar y vas a tener que cerrar el bot y empezar otra vez.', 'If it\'s wrong, the code won\'t work and you\'ll have to close the bot and start again.'));
    return (await confirmWithEnter(rl)) ? num : askNumber();
  };
  return askMode()
    .then((mode) => (mode === '1' ? askNumber() : ''))
    .finally(() => rl.close());
}

function askOwnerNumber() {
  if (!process.stdin.isTTY || OWNERS.length) return Promise.resolve();
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(t('\nAhora escribe TU número personal, el del dueño del bot. No es para vincular: sirve para que el bot te reconozca y puedas usar los comandos de dueño.', '\nNow type YOUR personal number, the bot owner\'s. It isn\'t for linking: it lets the bot recognize you so you can use the owner commands.'));
  console.log(t('Después de esto aparece el QR o el código para vincular.', 'After this, the QR or the linking code appears.'));
  console.log(t('Escríbelo todo junto, sin espacios y con el código de país. Ejemplo: 50212345678 o +50212345678.', 'Type it all together, with no spaces and with the country code. Example: 50212345678 or +50212345678.'));
  const ask = () => new Promise((resolve) => {
    rl.question(t('Número del dueño: ', 'Owner number: '), (answer) => {
      const num = String(answer || '').replace(/\D/g, '');
      if (!num) return resolve(ask());
      if (num.length < 8 || num.length > 15) {
        console.log(t('Número no válido. Escríbelo todo junto con el código de país, por ejemplo 50212345678 o +50212345678.', 'Invalid number. Type it all together with the country code, for example 50212345678 or +50212345678.'));
        return resolve(ask());
      }
      resolve(confirm(num));
    });
  });
  const confirm = async (num) => {
    console.log(t(`\n¿Estás seguro de que +${num} es tu número de WhatsApp?`, `\nAre you sure +${num} is your WhatsApp number?`));
    console.log(t('Si no es tu número, el bot no te va a reconocer como dueño y vas a tener que esperar entre comandos como los demás.', 'If it isn\'t your number, the bot won\'t recognize you as the owner and you\'ll have to wait between commands like everyone else.'));
    console.log(t('Además, la persona que tenga ese número podrá usar el bot sin límites.', 'Also, whoever has that number will be able to use the bot without limits.'));
    if (!(await confirmWithEnter(rl))) return ask();
    try {
      addOwner(num);
      console.log(t(`Dueño guardado: ${num}`, `Owner saved: ${num}`));
    } catch (e) {
      console.log(t(`No se pudo guardar el dueño: ${e.message}`, `Couldn't save the owner: ${e.message}`));
    }
  };
  return ask().finally(() => rl.close());
}

const DEBUG_RECEIVE = process.env.BOT_DEBUG_RECEIVE === '1';
const STARTUP_GRACE_S = 120;
function newCommandSession() {
  return {
    sock: null,
    connected: false,
    waiting: null,
    handledIds: new Set(),
    startedAt: Math.floor(Date.now() / 1000),
  };
}

let activeSession = newCommandSession();

async function withConnectedSocket(session, run) {
  while (session === activeSession && !session.connected) {
    if (!session.waiting) {
      let wake;
      const promise = new Promise(resolve => { wake = resolve; });
      session.waiting = { promise, wake };
    }
    await session.waiting.promise;
  }
  if (session === activeSession) return run(session.sock);
}

function wakeSession(session) {
  session.waiting?.wake();
  session.waiting = null;
}

let connectionInProgress = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
const STABLE_CONNECTION_MS = 30 * 1000;

const sentIds = new Set();
function rememberSent(id) {
  if (!id) return;
  sentIds.add(id);
  if (sentIds.size > 500) sentIds.delete(sentIds.values().next().value);
}

function trackSentMessages(s) {
  const sendMessage = s.sendMessage.bind(s);
  s.sendMessage = async (jid, content, options) => {
    const sent = await sendMessage(jid, content, options);
    rememberSent(sent?.key?.id);
    return sent;
  };
  const relayMessage = s.relayMessage.bind(s);
  s.relayMessage = async (jid, msg, options) => {
    rememberSent(options?.messageId);
    const id = await relayMessage(jid, msg, options);
    rememberSent(id);
    return id;
  };
}

const COOLDOWN_RETRIES = 15;
const WAIT_REASONS = new Set(['cooldown', 'heavyCooldown']);

function limitId(key, senderId) {
  const phone = [key?.participantAlt, key?.remoteJidAlt, key?.senderPn, senderId]
    .find((jid) => typeof jid === 'string' && jid.endsWith('@s.whatsapp.net'));
  return (phone || senderId).replace(/:\d+@/, '@');
}

const MAX_LOGGED_TEXT = 100;

function describeCommand(message, body, isGroup, sourceSock) {
  let where = t('privado', 'private');
  if (isGroup) {
    const meta = getCachedGroupMetadata(message.key.remoteJid, sourceSock);
    where = `"${meta?.subject || t('grupo', 'group')}"`;
  }
  const text = body.replace(/\s+/g, ' ').slice(0, MAX_LOGGED_TEXT);
  return t(`En ${where}: ${text}`, `In ${where}: ${text}`);
}

function isOwnChat(key, user) {
  const plain = (jid) => String(jid || '').replace(/:\d+@/, '@');
  const chats = [key.remoteJid, key.remoteJidAlt].filter(Boolean).map(plain);
  return chats.some((jid) => jid === plain(user?.id) || jid === plain(user?.lid))
    || isOwnerMessage({ remoteJidAlt: key.remoteJidAlt }, plain(key.remoteJid));
}

async function handleMessage(message, session) {
  if (!message?.message) return;
  const fromMe = !!message.key.fromMe;
  if (fromMe && sentIds.has(message.key.id)) return;
  const chatId = message.key.remoteJid;
  if (!chatId || chatId === 'status@broadcast' || chatId.endsWith('@newsletter')) return;

  const body = getMessageContent(message);
  if (!body) return;
  const cmd = body.split(/\s+/, 1)[0].toLowerCase();
  const plugin = commands.get(cmd);
  if (!plugin || !firstTime(message, session.handledIds)) return;

  const isGroup = chatId.endsWith('@g.us');
  const senderId = (message.key.participant || chatId).replace(/:\d+@/, '@');
  const owner = fromMe || isOwnerMessage(message.key, senderId);
  const commandLog = describeCommand(message, body, isGroup, session.sock);
  const allowed = isChatAllowed(isGroup, chatId)
    || (owner && (getSetting('ownerEverywhere') !== false || (!isGroup && isOwnChat(message.key, session.sock?.user))));
  if (!allowed || (plugin.ownerOnly && !owner)) return logger.info(commandLog);

  const reply = async (txt) => {
    try {
      return await session.sock.sendMessage(chatId, { text: `*[bot]* ${txt}` }, { quoted: message });
    } catch (err) {
      logger.error(t(`Error en reply: ${err.message}`, `Reply error: ${err.message}`));
    }
  };

  const checkLimit = () => checkRateLimit(limitId(message.key, senderId), {
    chatId,
    isGroup,
    heavy: HEAVY_COMMANDS.has(cmd) || (STICKER_COMMANDS.has(cmd) && !!findLink(body)),
    sticker: STICKER_COMMANDS.has(cmd),
    exempt: owner,
    full: getSetting('rateLimit') !== false,
  });
  let limit = checkLimit();
  for (let i = 0; i < COOLDOWN_RETRIES && limit.limited && WAIT_REASONS.has(limit.reason); i++) {
    await new Promise((r) => setTimeout(r, limit.remaining * 1000));
    if (session !== activeSession) return;
    limit = checkLimit();
  }
  if (limit.limited) {
    logger.info(commandLog);
    if (shouldNotifyLimit(limit)) await reply(rateLimitMessage(limit));
    return;
  }

  if (plugin.logsCommand) message.commandLog = commandLog;
  else logger.info(commandLog);

  try {
    const run = () => withConnectedSocket(session, sock => plugin.handler(message, sock, reply, isGroup, body, owner));
    await (owner ? runWithPriority(run) : run());
  } catch (e) {
    logger.error(t(`Error ejecutando ${cmd}: ${e?.stack || e}`, `Error running ${cmd}: ${e?.stack || e}`));
  }
}

function isRecent(message, oldestPendingTimestamp) {
  const ts = message?.messageTimestamp;
  const time = Number(typeof ts?.toNumber === 'function' ? ts.toNumber() : ts);
  return time > 0 && time >= oldestPendingTimestamp;
}

const MAX_HANDLED_IDS = 1000;

function firstTime(message, handledIds) {
  const { remoteJid, fromMe, id } = message.key;
  if (!id) return true;
  const prefix = `${remoteJid},${fromMe ? 1 : 0},`;
  const parent = dualUploadParentId(message);
  const keys = parent ? [prefix + parent, prefix + id] : [prefix + id];
  const seen = keys.some(key => handledIds.has(key));
  for (const key of keys) handledIds.add(key);
  while (handledIds.size > MAX_HANDLED_IDS) handledIds.delete(handledIds.values().next().value);
  return !seen;
}

// Los comandos de una tanda corren a la vez. Duplicados y límites se revisan en orden
// antes del primer await, y ffmpeg tiene su propia cola.
function handleCommandBatch(messages, session, since) {
  const jobs = [];
  for (const message of messages || []) {
    if (session !== activeSession) break;
    if (since !== undefined && !isRecent(message, since)) continue;
    jobs.push(handleMessage(message, session).catch((e) => {
      logger.error(t(`Error procesando mensaje: ${e.message}`, `Error processing message: ${e.message}`));
    }));
  }
  return Promise.all(jobs);
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(5000 * (2 ** reconnectAttempts), 5 * 60 * 1000);
  reconnectAttempts++;
  logger.info(t(`Nuevo intento de conexión en ${Math.round(delay / 1000)} segundos.`, `Trying to connect again in ${Math.round(delay / 1000)} seconds.`));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectToWhatsApp();
  }, delay);
}

const VERSION_TTL_MS = 60 * 60 * 1000;
const VERSION_TIMEOUT_MS = 10 * 1000;
let cachedVersion = null;

async function waVersion(baileys, fetchLatestBaileysVersion) {
  if (cachedVersion && Date.now() - cachedVersion.at < VERSION_TTL_MS) return cachedVersion.version;
  const withTimeout = (promise) => {
    let timer;
    return Promise.race([
      promise.catch(() => null),
      new Promise((resolve) => { timer = setTimeout(resolve, VERSION_TIMEOUT_MS, null); }),
    ]).finally(() => clearTimeout(timer));
  };
  let latest = null;
  if (typeof baileys.fetchLatestWaWebVersion === 'function') {
    latest = await withTimeout(baileys.fetchLatestWaWebVersion({ signal: AbortSignal.timeout(VERSION_TIMEOUT_MS) }));
  }
  if (latest?.version && latest.isLatest !== false) {
    cachedVersion = { version: latest.version, at: Date.now() };
    return latest.version;
  }
  latest = await withTimeout(fetchLatestBaileysVersion());
  return latest?.version || null;
}

async function connectToWhatsApp() {
  if (connectionInProgress) return;
  connectionInProgress = true;

  try {
    const baileys = await loadBaileys();
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
      makeCacheableSignalKeyStore,
      Browsers,
      proto,
    } = baileys;

    const baileysLogger = DEBUG_RECEIVE
      ? pino({ level: 'debug' }, pino.destination(path.join(__dirname, 'logs', 'baileys-debug.log')))
      : pino({ level: 'silent' });
    const loadProfile = createLoadProfile();
    loadProfile.wrapLogger(baileysLogger);
    logUploadErrors(baileysLogger);
    watchConfirmations(baileysLogger);
    let { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    if (!isLinked(state.creds) && !sessionReset) {
      sessionReset = true;
      discardPendingKeys();
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      ({ state, saveCreds } = await useMultiFileAuthState(AUTH_DIR));
    }
    if (!skippedKeysRemoved) {
      skippedKeysRemoved = true;
      removeSkippedKeyFiles(AUTH_DIR);
    }
    if (!isLinked(state.creds) && !pairingAsked) {
      pairingAsked = true;
      pairingNumber = await askPairingNumber();
      await askOwnerNumber();
    }
    const version = await waVersion(baileys, fetchLatestBaileysVersion);
    let openedAt = 0;

    const currentSock = makeWASocket({
      ...(version ? { version } : {}),
      browser: Browsers.ubuntu('Chrome'),
      logger: baileysLogger,
      fetchAgent: uploadAgent,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(useKeyWriteBehind(state.keys), baileysLogger),
      },
      connectTimeoutMs: 60000,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldIgnoreJid: jid => !!jid && (jid.endsWith('@broadcast') || jid.endsWith('@newsletter')),
      getMessage: async () => undefined,
      cachedGroupMetadata: jid => cachedGroupMetadata(jid, currentSock),
    });
    const session = activeSession;
    installSendLimiter(currentSock, run => withConnectedSocket(session, run));
    trackSentMessages(currentSock);
    installGroupCache(currentSock);
    installPendingProgress(currentSock);
    loadProfile.install(currentSock);
    session.sock = currentSock;

    if (DEBUG_RECEIVE) {
      currentSock.ws.prependOnceListener('close', code => {
        logger.info(t(`Cierre WebSocket de WhatsApp. Código: ${code ?? 'desconocido'}.`, `WhatsApp WebSocket closed. Code: ${code ?? 'unknown'}.`));
      });
    }

    currentSock.ev.on('creds.update', saveCreds);

    let pairingCode = '';
    let codeRequested = false;
    let pairingShown = false;
    const showPairingCode = async () => {
      codeRequested = true;
      try {
        const code = (await currentSock.requestPairingCode(pairingNumber)).match(/.{1,4}/g).join('-');
        if (currentSock !== activeSession.sock) return;
        pairingCode = code;
        pairingShown = true;
        console.log(t(`\nCódigo de vinculación: ${code}`, `\nLinking code: ${code}`));
        console.log(t('Ponlo en WhatsApp: Dispositivos vinculados > Vincular un dispositivo > Vincular con el número de teléfono.', 'Enter it in WhatsApp: Linked devices > Link a device > Link with phone number.'));
        console.log(t('Dura unos 2 minutos. Si vence, aquí sale otro.', 'It lasts about 2 minutes. If it expires, a new one appears here.'));
        console.log(t('No cierres el bot hasta que diga "Bot Conectado".', 'Don\'t close the bot until it says "Bot Connected".'));
        const startCmd = process.platform === 'win32' ? t('abre iniciar.bat', 'open iniciar.bat') : t('escribe bash start.sh', 'type bash start.sh');
        console.log(t(`¿Código no válido? Revisa el número +${pairingNumber}. Para cambiarlo, cierra con Ctrl+C y ${startCmd}.`, `Invalid code? Check the number +${pairingNumber}. To change it, close with Ctrl+C and ${startCmd}.`));
        logger.info(t(`CÓDIGO DE VINCULACIÓN: ${code}`, `LINKING CODE: ${code}`));
      } catch (e) {
        logger.warn(t(`No se pudo pedir el código (${e.message}). Reintentando en 5 segundos.`, `Couldn't request the code (${e.message}). Trying again in 5 seconds.`));
        setTimeout(() => {
          if (currentSock === activeSession.sock && !isLinked(state.creds)) showPairingCode();
        }, 5000);
      }
    };

    currentSock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
      if (currentSock !== activeSession.sock) return;
      if (qr && pairingNumber) {
        if (!codeRequested && !isLinked(state.creds)) showPairingCode();
      } else if (qr) {
        pairingShown = true;
        qrcode.generate(qr, { small: true });
        try { fs.writeFileSync(QR_FILE, qr); } catch {}
        logger.info(t('QR nuevo listo para escanear (qr.txt).', 'New QR ready to scan (qr.txt).'));
      }

      if (connection === 'close') {
        session.connected = false;
        if (!openedAt) cachedVersion = null;
        else if (Date.now() - openedAt >= STABLE_CONNECTION_MS) reconnectAttempts = 0;
        const error = lastDisconnect?.error;
        const code = error?.output?.statusCode ?? error?.data?.reason ?? error?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        logger.warn(t(`Conexión cerrada. Código: ${code}. Detalle: ${error?.message || 'sin detalle'}.`, `Connection closed. Code: ${code}. Detail: ${error?.message || 'no detail'}.`));
        if (code === 403) logger.error(t('Código 403: WhatsApp suspendió este número.', 'Code 403: WhatsApp suspended this number.'));
        if (loggedOut) {
          activeSession = newCommandSession();
          wakeSession(session);
          if (wasConnected) {
            logger.error(t('WhatsApp cerró la sesión del bot. Hay que vincularlo otra vez.', 'WhatsApp logged the bot out. You need to link it again.'));
          } else {
            logger.error(t('La vinculación no se completó y WhatsApp cerró la sesión.', 'Linking didn\'t finish and WhatsApp closed the session.'));
            console.log(t('Suele pasar si el bot se cerró mientras WhatsApp cargaba o si falló el internet. Vamos a intentarlo otra vez.', 'This usually happens if the bot was closed while WhatsApp was loading or if the internet failed. Let\'s try again.'));
            console.log(t('Si vuelve a pasar, vincula con QR escaneándolo desde otro celular o la computadora.', 'If it happens again, link with the QR by scanning it from another phone or the computer.'));
          }
          discardPendingKeys();
          try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
          sessionReset = true;
          wasConnected = false;
          pairingAsked = !!process.env.PAIRING_NUMBER;
          if (!pairingAsked) pairingNumber = '';
          reconnectAttempts = 0;
          scheduleReconnect();
          return;
        }

        // Otra copia abrió esta misma sesión. Si se reconecta, las dos se quitan la sesión sin parar
        if (code === DisconnectReason.connectionReplaced) {
          activeSession = newCommandSession();
          wakeSession(session);
          logger.error(t('Otra copia del bot abrió esta misma sesión, así que esta se detiene.', 'Another copy of the bot opened this same session, so this one is stopping.'));
          console.log(t('Cierra la otra copia y vuelve a abrir el bot si quieres usar esta.', 'Close the other copy and open the bot again if you want to use this one.'));
          return;
        }

        if (code === DisconnectReason.restartRequired) reconnectAttempts = 0;

        if (pairingShown && !isLinked(state.creds)) {
          reconnectAttempts = 0;
          if (pairingCode) console.log(t(`\nEl código ${pairingCode} ya no sirve. En unos segundos sale otro.`, `\nThe code ${pairingCode} no longer works. A new one appears in a few seconds.`));
        }
        scheduleReconnect();
        currentSock.ev.flush();
      }

      if (connection === 'open') {
        openedAt = Date.now();
        session.connected = true;
        wakeSession(session);
        wasConnected = true;
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        try { fs.unlinkSync(QR_FILE); } catch {}
        logger.info(t('Bot Conectado', 'Bot Connected'));
        startTempCleaner();
      }
    });

    currentSock.ev.on('messages.upsert', ({ messages = [], type }) => {
      if (currentSock !== activeSession.sock) return;
      if (DEBUG_RECEIVE) {
        for (const m of messages) {
          const text = (getMessageContent(m) || '').slice(0, 30);
          const stub = m.messageStubType ? ` stub ${m.messageStubType} ${m.messageStubParameters?.[0] || ''}` : '';
          logger.info(t(`Recepción ${type}: ${m.key?.remoteJid}${stub} "${text}"`, `Received ${type}: ${m.key?.remoteJid}${stub} "${text}"`));
        }
      }
      for (const message of messages) rememberSoundSticker(message);
      if (type === 'notify') return handleCommandBatch(messages, session);
      if (type === 'append') return handleCommandBatch(messages, session, session.startedAt - STARTUP_GRACE_S);
    });

    currentSock.ev.on('messaging-history.set', ({ messages, syncType }) => {
      if (currentSock !== activeSession.sock) return;
      const { INITIAL_BOOTSTRAP, RECENT } = proto.HistorySync.HistorySyncType;
      if (syncType !== INITIAL_BOOTSTRAP && syncType !== RECENT) return;
      // Baileys puede entregar un mensaje nuevo solo en el historial si coincide con un upsert en el búfer.
      const since = Math.max(session.startedAt, Math.floor(Date.now() / 1000) - STARTUP_GRACE_S);
      return handleCommandBatch(messages, session, since);
    });
  } catch (error) {
    logger.error(t(`No se pudo iniciar la conexión: ${error?.stack || error}`, `Couldn't start the connection: ${error?.stack || error}`));
    scheduleReconnect();
  } finally {
    connectionInProgress = false;
  }
}

process.on('unhandledRejection', (r) => logger.error(`Unhandled Rejection: ${r?.stack || r}`));
process.on('uncaughtException', (e) => logger.error(`Uncaught Exception: ${e?.stack || e}`));

installExitFlush();

printBanner().finally(() => {
  console.log(t('Si encuentras un error, avísalo en https://github.com/opgbl/botstickers/issues\n', 'If you find a bug, report it at https://github.com/opgbl/botstickers/issues\n'));
  connectToWhatsApp();
});
