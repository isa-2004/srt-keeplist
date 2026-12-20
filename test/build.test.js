'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bundle } = require('../scripts/build.js');
const { parseCuts, parseSrt, retime } = require('../core.js');

test('portable editor contains the local assets, without remote dependencies', () => {
  const html = bundle();
  assert.equal((html.match(/<script>/g) || []).length, 2);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|<img[^>]+src=/);
  assert.match(html, /<style>/);
  assert.match(html, /globalThis\.SrtKeeplist/);
  assert.match(html, /window\.SrtKeeplist/);
});

test('the documented example moves the clipped caption to 7.15–9 s', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', 'examples', file), 'utf8');
  const result = retime(parseSrt(read('window-light.srt')), parseCuts(read('keep.txt')));
  assert.equal(result.duration, 14000);
  assert.equal(result.cues.length, 6);
  assert.equal(result.dropped, 3);
  assert.deepEqual(result.review, [3]);
  assert.deepEqual(result.cues[3], { start:7150, end:9000, text:'See how the shadows soften here?' });
});
