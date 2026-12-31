'use strict';

// Subidas a WhatsApp. Registra el motivo de cada fallo (Baileys solo informa el fallo total) y reintenta
// una vez con servidores nuevos por IPv4, por redes móviles con IPv6 defectuoso. Si funciona, sigue por IPv4.

const dns = require('dns');
const https = require('https');
const logger = require('./logger');
const { t } = require('./lang');

const RETRY_DELAY_MS = 2000;
const UPLOAD_WARNING = /^Error in uploading to (\S+)/;

function firstLine(text) {
  return String(text || '').split('\n')[0].trim();
}

function uploadReason(obj) {
  if (obj?.trace) return firstLine(obj.trace);
  if (obj?.uploadResult !== undefined) return t(`respuesta del servidor: ${JSON.stringify(obj.uploadResult)}`, `server response: ${JSON.stringify(obj.uploadResult)}`);
  return t('sin detalle', 'no detail');
}

function logUploadErrors(baileysLogger) {
  const original = baileysLogger.warn;
  baileysLogger.warn = function warn(obj, msg, ...rest) {
    const host = typeof msg === 'string' && UPLOAD_WARNING.exec(msg)?.[1];
    if (host) logger.warn(t(`No se pudo subir el archivo a ${host}: ${uploadReason(obj)}`, `Couldn't upload the file to ${host}: ${uploadReason(obj)}`));
    return original.call(this, obj, msg, ...rest);
  };
  return baileysLogger;
}

let ipv4Only = false;

function lookup(hostname, options, callback) {
  return dns.lookup(hostname, ipv4Only ? { ...options, family: 4 } : options, callback);
}

// Agente HTTPS de Baileys para subidas (fetchAgent).
const uploadAgent = new https.Agent({ keepAlive: true, lookup });

function useIpv4ForUploads() {
  if (ipv4Only) return;
  ipv4Only = true;
  uploadAgent.destroy();
}

const isUploadFailure = error => /Media upload failed/i.test(error?.message || '');

async function withUploadRetry(sock, send) {
  try {
    return await send();
  } catch (error) {
    if (!isUploadFailure(error) || typeof sock.refreshMediaConn !== 'function') throw error;
    logger.warn(t(`La subida a WhatsApp falló en todos los servidores. Reintentando con servidores nuevos${ipv4Only ? '' : ' y solo por IPv4'}.`, `The upload to WhatsApp failed on every server. Trying again with new servers${ipv4Only ? '' : ' and only over IPv4'}.`));
    useIpv4ForUploads();
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    await sock.refreshMediaConn(true);
    return send();
  }
}

module.exports = { logUploadErrors, withUploadRetry, isUploadFailure, uploadAgent };
