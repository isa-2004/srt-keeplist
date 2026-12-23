"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { parseCuts, parseLosslessCutCsv, parseSrt, retime, formatSrt } = require("../core.js");

const example = name => path.join(__dirname, "..", "examples", name);
const read = name => fs.readFileSync(example(name), "utf8");

test("LosslessCut CSV and the manual example produce identical SRT in the library and CLI", () => {
  const expected = parseCuts(read("keep.txt"));
  assert.deepEqual(parseLosslessCutCsv(read("losslesscut.csv")), expected);
  const input = parseSrt(read("window-light.srt"));
  const actual = execFileSync(process.execPath, [
    path.resolve(__dirname, "../cli.js"), example("window-light.srt"), example("losslesscut.csv")
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.equal(actual.replaceAll("\r\n", "\n"), formatSrt(retime(input, expected).cues));
});

test("browser global provides CSV import without a server", () => {
  const browser = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../core.js"), "utf8"), browser);
  const ranges = browser.SrtKeeplist.parseLosslessCutCsv(",2,Intro");
  assert.equal(ranges[0].start, 0);
  assert.equal(ranges[0].end, 2000);
});

test("headerless rows preserve repeats and skip markers instead of guessing a duration", () => {
  const markers = [];
  const csv = "\uFEFF2.7,3\r\n,1.25,\r\n0.5,,Note\r\n2.7,3,Again\r\n7,undefined,Marker";
  assert.deepEqual(parseCuts(csv, { onMarker: marker => markers.push(marker) }), [
    { start: 2700, end: 3000 }, { start: 0, end: 1250 }, { start: 2700, end: 3000 }
  ]);
  assert.deepEqual(markers, [{ line: 3, start: 500 }, { line: 5, start: 7000 }]);
  assert.throws(() => parseCuts("Start,End,Name\n17,,Note"), /markers/);
});

test("quoted names and tag columns cannot accidentally become extra segments", () => {
  const csv = [
    '\uFEFF"Start", "End",Name,Note',
    '"0.0001","1.0005","Before #1, ""voice""","multi',
    '111,222,not a range',
    'line"',
    '1.0005,1.99999,Close-up,'
  ].join("\r\n");
  const ranges = parseCuts(csv);
  assert.deepEqual(ranges, [{ start: 0, end: 1001 }, { start: 1001, end: 2000 }]);
  const result = retime([{ start: 500, end: 1500, text: "Continuous" }], ranges);
  assert.equal(result.duration, 2000);
  assert.equal(result.trimmed, 0);
});

test("timestamp CSV, high precision decimal seconds and legacy comma ranges are distinct", () => {
  assert.deepEqual(parseCuts("00:00:12.345,01:00:06.019,Title"), [{ start: 12345, end: 3606019 }]);
  assert.deepEqual(parseCuts(" 0:2, 0:3, Name "), [{ start: 2000, end: 3000 }]);
  assert.deepEqual(parseCuts("1.00049999,2.9995,Label-1"), [{ start: 1000, end: 3000 }]);
  assert.deepEqual(parseCuts("# intro\n1,2 - 3,45 # note, tag"), [{ start: 1200, end: 3450 }]);
  assert.deepEqual(parseCuts("00:00:00,010-->00:00:02,570"), [{ start: 10, end: 2570 }]);
});

test("malformed CSV points to the physical source line", () => {
  for (const bad of [
    "5,4,Reversed", "1,1.0002,Too short", "-1,2,Negative", "1,-5,Negative",
    "1,02:60,Invalid", "1,00:00:03:01,SMPTE", "1,1e9,Exponent", "1,9007199254741,Overflow",
    "2", '1,2,"unterminated', '1,2,"bad"suffix', '1,2,bad"quote'
  ]) {
    assert.throws(() => parseCuts('Start,End,Name\n0,1,"A\nB"\n' + bad), /CSV line 4/, bad);
  }
  assert.throws(() => parseLosslessCutCsv("1;2;Bad separator"), /comma-separated/);
  assert.throws(() => parseLosslessCutCsv(""), /No segments/);
});
