'use strict';

const { t, getLang, setLang } = require('../utils/lang');
const logger = require('../utils/logger');

const CHOICES = {
  es: 'es', español: 'es', espanol: 'es', spanish: 'es',
  en: 'en', english: 'en', inglés: 'en', ingles: 'en',
};

const handler = async (message, sock, reply, isGroup, body) => {
  const arg = body.trim().toLowerCase().split(/\s+/)[1];
  const lang = Object.hasOwn(CHOICES, arg || '') ? CHOICES[arg] : null;
  if (!lang) {
    return reply(t(
      '*🌐 Idioma del bot*\n\n› Idioma actual: español\n\n› `#idioma en` — Cambiar a inglés.',
      '*🌐 Bot language*\n\n› Current language: English\n\n› `#language es` — Change to Spanish.',
    ));
  }
  if (lang === getLang()) return reply(t('*ⓘ Sin cambios*\n\nEl bot ya estaba en español.', '*ⓘ No changes*\n\nThe bot was already in English.'));
  try {
    setLang(lang);
  } catch (e) {
    logger.error(t(`No se pudo guardar el idioma: ${e.message}`, `Couldn't save the language: ${e.message}`));
    return reply(t('*❌ Error al cambiar el idioma*\n\nInténtalo de nuevo.', '*❌ Error changing the language*\n\nPlease try again.'));
  }
  return reply(t('*✅ Idioma actualizado*\n\nEl bot ahora responde en español.', '*✅ Language updated*\n\nThe bot now replies in English.'));
};

module.exports = { command: '#idioma', aliases: ['#language', '#lang'], ownerOnly: true, handler };
