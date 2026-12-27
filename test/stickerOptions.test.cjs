'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { takePackNames } = require('../plugins/stickers');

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
