'use strict';

process.env.BOT_LANG = 'en';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { t, getLang, setLang } = require('../utils/lang');
const idioma = require('../plugins/idioma');
const menu = require('../plugins/menu');
const owner = require('../plugins/owner');
const { rateLimitMessage } = require('../utils/rateLimit');
const { missingMsg, parseLinkBody } = require('../utils/linkMedia');
const { renderPoster, readAnswer } = require('../utils/updatePoster');

const SPANISH = /[áéíóúñ¿¡]|\b(?:el|los|las|para|con|del|dueño|duración|segundos|nombre|grupo|grupos)\b/i;
const withoutCommands = (text) => text.replace(/[`*]?#[^\s`*]+/g, '');

async function run(plugin, body) {
  const replies = [];
  const sock = { groupFetchAllParticipating: async () => ({ a: { id: 'a@g.us', subject: 'Test' } }) };
  const message = { key: { remoteJid: '1@s.whatsapp.net' }, message: {} };
  await plugin.handler(message, sock, async (text) => { replies.push(text); }, false, body, true);
  assert.equal(replies.length, 1, body);
  return replies[0];
}

test('en inglés los menús, el estado y los avisos no dejan texto en español', async () => {
  const texts = [
    await run(menu, '#menu'),
    ...await Promise.all(['#menu-owner', '#grupos', '#privado', '#owner', '#limite', '#s-links', '#listagrupos',
      '#permitir', '#permitir 99', '#paquete', '#duracion', '#duracion 99'].map((body) => run(owner, body))),
    ...['sticker', 'group', 'heavy', 'heavyCooldown', 'cooldown', 'user'].map((reason) => rateLimitMessage({ reason, remaining: 5 })),
    missingMsg(),
  ];
  for (const text of texts) assert.doesNotMatch(withoutCommands(text), SPANISH);
  assert.throws(() => parseLinkBody('#s https://youtu.be/abcdefghijk 15-25'), (e) => /Invalid time range/.test(e.userMsg));
});

test('en inglés la actualización se acepta con Y y se rechaza con N', () => {
  const offer = { versions: 'a → b', date: '', count: 1, lines: ['Update'] };
  const { lines, areas } = renderPoster(offer, 46, 20, (_code, text) => text);
  assert.match(lines.join('\n'), /UPDATE AVAILABLE[^]*NOT NOW/);
  assert.equal(readAnswer('y', areas), true);
  assert.equal(readAnswer('n', areas), false);
});

test('#idioma cambia y guarda el idioma sin reiniciar', async (ctx) => {
  const write = ctx.mock.method(fs, 'writeFileSync', () => {});
  assert.match(await run(idioma, '#idioma'), /Current language: English/);
  assert.match(await run(idioma, '#idioma fr'), /Current language: English/);
  assert.equal(write.mock.callCount(), 0);
  assert.match(await run(idioma, '#idioma es'), /ahora responde en español/);
  assert.equal(write.mock.calls[0].arguments[1], 'es\n');
  assert.match(await run(menu, '#menu'), /Menú de comandos/);
  assert.equal(setLang('fr'), false);
  assert.equal(getLang(), 'es');
  assert.match(await run(idioma, '#language english'), /now replies in English/);
  assert.equal(t('hola', 'hello'), 'hello');
});
