'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cli = path.resolve(__dirname, '..', 'cli.js');
const input = ['interview.srt', 'keep.txt'];
const source = `1
00:00:00,250 --> 00:00:01,250
Café opens.

2
00:00:02,000 --> 00:00:03,500
مرحبا

3
00:00:04,000 --> 00:00:05,000
Cut this.
`;
const keep = '# Keep two shots\n0.5 - 1.5\n00:00:02.000 --> 00:00:03.500\n';
const expected = `1
00:00:00,000 --> 00:00:00,750
Café opens.

2
00:00:01,000 --> 00:00:02,500
مرحبا`;

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srt-keeplist-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, name);
  const read = name => fs.readFileSync(file(name), 'utf8');
  const write = (name, data) => fs.writeFileSync(file(name), data);
  write(input[0], '\uFEFF' + source.replaceAll('\n', '\r\n'));
  write(input[1], keep);
  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
  }
  return { run, read, write, exists: name => fs.existsSync(file(name)) };
}

function failed(result, message) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
}

test('prints help and rejects invalid arguments', t => {
  const { run } = fixture(t);
  const result = run('--help');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /srt-keeplist interview\.srt/);
  assert.equal(result.stderr, '');
  failed(run(), /<input\.srt>/);
  failed(run(...input, '--typo'), /--typo/);
  failed(run(...input, '-o'), /-o|--output/);
});

test('keeps stdout clean, preserves UTF-8 and writes a text-free review report', t => {
  const { run, read } = fixture(t);
  const result = run(...input, '--report', 'review.json');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.replaceAll('\r\n', '\n').trimEnd(), expected);
  assert.match(result.stderr, /1 dropped, 1 trimmed, 0 repeated/);
  assert.match(result.stderr, /Review output cue 1\./);
  assert.deepEqual(JSON.parse(read('review.json')), {
    inputCues: 3, outputCues: 2, durationMs: 2500,
    dropped: 1, trimmed: 1, repeated: 0,
    review: [{ cue: 1, startMs: 0, endMs: 750 }],
  });
});

test('writes named outputs with a one-based warning after reordering and repeats', t => {
  const { run, read, write } = fixture(t);
  write('keep.txt', '4 - 5\n0 - 1\n4 - 5');
  const result = run(...input, '-o', 'short cut.srt', '--report', 'review.json');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Review output cue 2\./);
  assert.equal(read('short cut.srt').match(/Cut this\./g).length, 2);
  const report = JSON.parse(read('review.json'));
  assert.equal(report.repeated, 1);
  assert.deepEqual(report.review, [{ cue: 2, startMs: 1250, endMs: 2000 }]);
});

test('does not replace input, an existing report or an aliased output', t => {
  const { run, read, exists } = fixture(t);
  const original = read(input[0]);
  failed(run(...input, '--output', input[0]), /already exists/);
  assert.equal(read(input[0]), original);
  failed(run(...input, '-o', 'new.srt', '--report', 'keep.txt'), /already exists/);
  assert.equal(read('keep.txt'), keep);
  assert.equal(exists('new.srt'), false);
  failed(run(...input, '-o', 'new.srt', '--report', './new.srt'), /already exists/);
  assert.equal(exists('new.srt'), false);
});

test('fails before writing for missing, malformed, invalid UTF-8 or empty results', t => {
  const { run, write, exists } = fixture(t);
  failed(run('missing.srt', 'keep.txt'), /missing\.srt/);
  const attempt = () => run(...input, '-o', 'new.srt', '--report', 'new.json');
  write('keep.txt', 'hello');
  failed(attempt(), /keep\.txt/);
  write('keep.txt', '10 - 20');
  failed(attempt(), /No captions/);
  write('keep.txt', Buffer.from([0xc3, 0x28]));
  failed(attempt(), /UTF-8/);
  write('keep.txt', keep);
  write('interview.srt', Buffer.from([0xff, 0xfe, 0x31, 0]));
  failed(attempt(), /UTF-8/);
  assert.equal(exists('new.srt'), false);
  assert.equal(exists('new.json'), false);
});
