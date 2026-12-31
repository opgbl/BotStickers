'use strict';

const { execFile } = require('child_process');
const { AsyncLocalStorage } = require('async_hooks');
const logger = require('./logger');
const { t } = require('./lang');

const MAX_CONCURRENT = Number(process.env.FFMPEG_MAX_CONCURRENT) || 3;
const MAX_WAITING = 30;

const state = global.__ffmpegQueue || (global.__ffmpegQueue = { active: 0, waiting: [] });
const priority = new AsyncLocalStorage();
const queueNotice = new AsyncLocalStorage();

const runWithPriority = (fn) => priority.run(true, fn);
const hasPriority = () => priority.getStore() === true;
const withQueueNotice = (notify, fn) => queueNotice.run({ notify, done: false }, fn);

function tellWaiting(notice, entry) {
  if (!notice || notice.done) return;
  notice.done = true;
  try { notice.notify(state.active + state.waiting.indexOf(entry)); } catch {}
}

class FfmpegBusyError extends Error {
  constructor() {
    super(t('cola de ffmpeg llena', 'ffmpeg queue full'));
    this.userMsg = t('*🕐 Bot ocupado*\n\nHay demasiados archivos en proceso. Inténtalo de nuevo en un momento.', '*🕐 Bot busy*\n\nToo many files are being processed. Please try again in a moment.');
  }
}

function logSystemKill(signal) {
  const who = process.platform === 'android' ? 'Android' : t('El sistema', 'The system');
  const why = process.platform === 'android'
    ? t('Suele pasar cuando Termux está en segundo plano o el teléfono tiene poca memoria.', 'This usually happens when Termux is in the background or the phone is low on memory.')
    : t('Suele pasar cuando falta memoria.', 'This usually happens when memory runs out.');
  logger.warn(t(`${who} cerró ffmpeg (señal ${signal}). ${why}`, `${who} closed ffmpeg (signal ${signal}). ${why}`));
}

function systemKillError(signal) {
  return Object.assign(new Error(t(`ffmpeg: el sistema lo cerró (${signal})`, `ffmpeg: closed by the system (${signal})`)), { systemKill: signal });
}

function acquire() {
  const notice = queueNotice.getStore();
  return new Promise((resolve, reject) => {
    const grant = () => {
      if (notice) notice.done = true;
      state.active++;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        state.active--;
        const next = state.waiting.shift();
        if (next) next.grant();
      });
    };
    if (state.active < MAX_CONCURRENT) return grant();
    if (hasPriority()) {
      const i = state.waiting.findIndex((w) => !w.urgent);
      const entry = { grant, urgent: true };
      state.waiting.splice(i < 0 ? state.waiting.length : i, 0, entry);
      return tellWaiting(notice, entry);
    }
    if (state.waiting.length >= MAX_WAITING) return reject(new FfmpegBusyError());
    const entry = { grant, urgent: false };
    state.waiting.push(entry);
    tellWaiting(notice, entry);
    if (state.waiting.length % 5 === 0) {
      logger.info(t(`[ffmpegQueue] ${state.waiting.length} trabajos en espera (${state.active} activos).`, `[ffmpegQueue] ${state.waiting.length} jobs waiting (${state.active} active).`));
    }
  });
}

function execFfmpeg(file, args, options, callback) {
  if (typeof options === 'function') { callback = options; options = {}; }
  const { onSpawn, ...execOptions } = options || {};
  acquire().then((release) => {
    try {
      const child = execFile(file, args, execOptions, (err, ...res) => {
        release();
        if (err?.signal && !err.killed) {
          err.systemKill = err.signal;
          logSystemKill(err.signal);
        }
        callback?.(err, ...res);
      });
      onSpawn?.(child);
    } catch (err) {
      release();
      callback?.(err, '', '');
    }
  }, (err) => callback?.(err, '', ''));
}

const CAPABILITY_ARGS = new Set(['-filters', '-codecs', '-encoders', '-formats']);

function installFluentFfmpegQueue() {
  let FfmpegCommand;
  try { FfmpegCommand = require('fluent-ffmpeg'); } catch { return; }
  const proto = FfmpegCommand?.prototype;
  if (!proto?._spawnFfmpeg || proto._spawnFfmpeg.__queued) return;

  const original = proto._spawnFfmpeg;

  const queued = function (args, options, processCB, endCB) {
    if (typeof options === 'function') { endCB = processCB; processCB = options; options = {}; }
    if (typeof endCB === 'undefined') { endCB = processCB; processCB = function () {}; }
    if (CAPABILITY_ARGS.has(args?.[0])) return original.call(this, args, options, processCB, endCB);

    acquire().then((release) => {
      try {
        original.call(this, args, options, processCB, (...res) => {
          release();
          endCB(...res);
        });
      } catch (err) {
        release();
        endCB(err);
      }
    }, (err) => endCB(err));
  };
  queued.__queued = true;
  proto._spawnFfmpeg = queued;
}

module.exports = { execFfmpeg, logSystemKill, systemKillError, installFluentFfmpegQueue, FfmpegBusyError, runWithPriority, hasPriority, withQueueNotice };
