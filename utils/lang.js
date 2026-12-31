'use strict';

const fs = require('fs');
const path = require('path');

// Fuera de settings.json: los instaladores lo leen antes de tener Node.js.
const LANG_FILE = path.join(__dirname, '..', 'config', 'lang');
const LANGS = ['es', 'en'];

function savedLang() {
  try {
    return fs.readFileSync(LANG_FILE, 'utf8').trim();
  } catch {
    return '';
  }
}

let current = [process.env.BOT_LANG, savedLang()].find((lang) => LANGS.includes(lang)) || 'es';

const getLang = () => current;

function setLang(lang) {
  if (!LANGS.includes(lang)) return false;
  fs.writeFileSync(LANG_FILE, `${lang}\n`);
  current = lang;
  return true;
}

const t = (es, en) => (current === 'en' ? en : es);

module.exports = { t, getLang, setLang };
