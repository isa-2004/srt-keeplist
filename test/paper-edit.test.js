'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseSrt, parseCuts, fromCueSelection, retime, formatLosslessCutCsv, parseLosslessCutCsv } = require('../core.js');
const example = file => path.join(__dirname,'..','examples',file);
const source = parseSrt(fs.readFileSync(example('window-light.srt'),'utf8'));

test('a paper edit preserves ordering and gaps within a span', () => {
  const cuts = parseCuts('# reorder\ncues 8-9, 2-3, 5', { cues:source });
  assert.deepEqual(cuts, [{start:16000,end:21000},{start:1250,end:6250},{start:8500,end:10500}]);
  const output = retime(source, cuts);
  assert.equal(output.duration,12000);
  assert.deepEqual(output.cues.map(c => c.start), [0,3000,5000,7550,10000]);
  assert.deepEqual(output.review, []);
  assert.deepEqual(parseLosslessCutCsv(formatLosslessCutCsv(cuts)), cuts);
});

test('a repeated selection creates new time slots and generic CSV labels', () => {
  const cuts = fromCueSelection('2,2', source);
  assert.equal(retime(source,cuts).repeated,1);
  assert.equal(formatLosslessCutCsv(cuts), '1.250,3.650,Clip 1\n1.250,3.650,Clip 2\n');
});

test('use positions even with duplicate IDs, retaining nested overlapping cues', () => {
  const cues = parseSrt('14\n00:00:01,000 --> 00:00:05,000\nOne\n\n14\n00:00:02,000 --> 00:00:03,000\nTwo');
  assert.deepEqual(fromCueSelection('1-2',cues), [{start:1000,end:5000}]);
  assert.deepEqual(retime(cues,fromCueSelection('2',cues)).review,[0]);
  assert.throws(() => fromCueSelection('1',cues.reverse()), /out of order/);
});

test('invalid selections fail without silently changing the edit', () => {
  for (const value of ['0', '1,', '10', '1-0', '2-1', '9-10', '3.5', '1,,3', '']) {
    assert.throws(() => fromCueSelection(value, source), /Selection/);
  }
  assert.throws(() => parseCuts('cues 1-2'), /source SRT/);
});

test('CLI converts an edit to CSV and reimports it with identical subtitles', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'keeplist-paper-'));
  t.after(() => fs.rmSync(dir,{force:true,recursive:true}));
  const run = (...args) => spawnSync(process.execPath,[path.join(__dirname,'..','cli.js'),
    example('window-light.srt'),...args],{cwd:dir,encoding:'utf8'});
  const first = run(example('paper-edit.txt'), '--csv','clips.csv','--report','report.json');
  assert.equal(first.status,0,first.stderr);
  const second = run('clips.csv');
  assert.equal(second.status,0,second.stderr);
  assert.equal(second.stdout,first.stdout);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'report.json'),'utf8')).durationMs,12000);
  assert.equal(run(example('paper-edit.txt'),'--csv','clips.csv').status,1);
});
