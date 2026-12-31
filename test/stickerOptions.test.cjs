'use strict';

process.env.BOT_LANG = 'es';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { takePackNames, parseMediaBody } = require('../plugins/stickers');
const { parseLinkBody } = require('../utils/linkMedia');

test('el autor y el paquete se separan del texto del sticker', () => {
  assert.deepEqual(takePackNames('#s+a +a "Luis"'), { body: '#s+a', names: { a: 'Luis' } });
  assert.deepEqual(takePackNames('#s "hola" +P “Mis stickers” +A “Ana”'),
    { body: '#s "hola"', names: { p: 'Mis stickers', a: 'Ana' } });
  assert.deepEqual(takePackNames('#s+a https://youtu.be/abcdefghijk 0:15-0:25 completo +a "Luis"'),
    { body: '#s+a https://youtu.be/abcdefghijk 0:15-0:25 completo', names: { a: 'Luis' } });
  for (const body of ['#s "+a"', '#s te amo a "ti"', '#s +a " "', '#s "hola"']) {
    assert.deepEqual(takePackNames(body), { body, names: {} });
  }
});

test('"completo" y "c" evitan el recorte', () => {
  for (const word of ['completo', 'c', 'C']) {
    assert.deepEqual(parseMediaBody(`#s+a ${word}`), { full: true, overlayText: null });
    assert.deepEqual(parseMediaBody(`#s ${word} "hola"`), { full: true, overlayText: 'hola' });
    assert.deepEqual(parseLinkBody(`#s+a https://youtu.be/abcdefghijk ${word} "hola"`),
      { body: '#s+a "hola"', full: true, range: null });
  }
  assert.equal(parseMediaBody('#s "c"').full, false);
  assert.deepEqual(parseLinkBody('#s https://youtu.be/abcdefghijk "yo c todo"'),
    { body: '#s "yo c todo"', full: false, range: null });
});
