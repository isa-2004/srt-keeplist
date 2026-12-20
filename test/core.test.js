"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { parseSrt, formatSrt, parseCuts, retime } = require("../core.js");

const cue = (start, end, text = "Line") => ({ start, end, text });
const range = (start, end) => ({ start, end });

test("a plain browser script exposes the same four functions", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../core.js"), "utf8"), context);
  const api = context.SrtKeeplist;
  assert.equal(api.formatSrt(api.retime(api.parseSrt(formatSrt([cue(0, 5000)])),
    api.parseCuts("1 - 3")).cues), formatSrt([cue(0, 2000)]));
});

test("SRT handles a BOM, CRLF, optional numbering and literal multiline text", () => {
  const source = "\uFEFF17\r\n00:00:01,001 --> 00:00:02.55\r\n  <i>Hi</i>\r\n世界!\r\n \r\n" +
    "00:00:02,560 --> 00:00:03,000\r\nA --> B";
  const cues = [cue(1001, 2550, "  <i>Hi</i>\n世界!"), cue(2560, 3000, "A --> B")];
  assert.deepEqual(parseSrt(source), cues);
  assert.equal(formatSrt(cues), "1\n00:00:01,001 --> 00:00:02,550\n  <i>Hi</i>\n世界!\n\n" +
    "2\n00:00:02,560 --> 00:00:03,000\nA --> B\n");
});

test("SRT round-trips through minute, hour and day boundaries", () => {
  const cues = [cue(59999, 60000), cue(3599999, 3600000), cue(86399999, 100 * 3600000)];
  assert.deepEqual(parseSrt(formatSrt(cues)), cues);
  assert.equal(formatSrt([]), "");
});

test("SRT errors point to the line in the original file", () => {
  assert.throws(() => parseSrt(" \n\t"), /at least one SRT cue/);
  assert.throws(() => parseSrt("1"), /line 1/);
  assert.throws(() => parseSrt("1\n00:61:04,000 --> 01:04:00,000\nBad"), /line 2/);
  assert.throws(() => parseSrt("\n1\n00:00:02,000 --> 00:00:02,000\nBad"), /line 3/);
  assert.throws(() => parseSrt("1\n00:00:00,000 --> 00:00:02,000\n\n"), /line 2/);
  assert.throws(() => parseSrt(formatSrt([cue(0, 1)]) + formatSrt([cue(1, 2)])), /line 5/);
});

test("keep list accepts comments, decimal seconds, clocks and mixed notation", () => {
  const source = "\uFEFF# test\r\n 1.001 - 2,5 # opener\n\n01:02.04 --> 01:02:03,004\n0-1\n";
  assert.deepEqual(parseCuts(source), [range(1001, 2500), range(62040, 3723004), range(0, 1000)]);
});

test("keep list rejects ambiguous or invalid times instead of rounding", () => {
  assert.throws(() => parseCuts("# empty"), /at least one range/);
  for (const invalid of ["0-0", "1-0", "-1-2", "0.1234 - 1", "0-00:60", "0-1:60:00",
    "1e1-20", "0-2-4", "0 --> ", "0-9007199254741"]) {
    assert.throws(() => parseCuts("# one\n\n" + invalid), /line 3/, invalid);
  }
});

test("both edge cuts are exclusive of cues with no time in the edit", () => {
  const result = retime([cue(0, 5), cue(5, 10), cue(10, 15)], [range(5, 10)]);
  assert.deepEqual(result, {
    cues: [cue(0, 5)], duration: 5, trimmed: 0, dropped: 2, repeated: 0, review: [],
  });
});

test("silence counts toward duration even without any surviving text", () => {
  assert.deepEqual(retime([cue(0, 10)], [range(20, 22), range(30, 40)]), {
    cues: [], duration: 12, trimmed: 0, dropped: 1, repeated: 0, review: [],
  });
});

test("contiguous ranges merge without modifying the caller's data", () => {
  const cuts = [range(1, 5), range(5, 6), range(6, 10)].map(Object.freeze);
  const cues = [Object.freeze(cue(2, 8))];
  const result = retime(Object.freeze(cues), Object.freeze(cuts));
  assert.deepEqual(result.cues, [cue(1, 7)]);
  assert.deepEqual(result.review, []);
  assert.equal(result.repeated, 0);
});

test("jump cuts preserve overlapping text and flag both fragments for review", () => {
  const result = retime([cue(12, 17, "B"), cue(1, 15, "A"), cue(5, 7, "X")],
    [range(0, 5), range(10, 20)]);
  assert.deepEqual(result, {
    cues: [cue(1, 5, "A"), cue(5, 10, "A"), cue(7, 12, "B")],
    duration: 15, trimmed: 2, dropped: 1, repeated: 1, review: [0, 1],
  });
});

test("output follows edit order for nested, reordered and repeated ranges", () => {
  const result = retime([cue(2, 6, "A"), cue(9, 11, "B")],
    [range(8, 12), range(0, 12), range(3, 4), range(8, 12)]);
  assert.deepEqual(result, {
    cues: [cue(1, 3, "B"), cue(6, 10, "A"), cue(13, 15, "B"), cue(16, 17, "A"), cue(18, 20, "B")],
    duration: 21, trimmed: 1, dropped: 0, repeated: 3, review: [3],
  });
});

test("direct API calls validate cue text, ranges and integer overflow", () => {
  assert.throws(() => formatSrt([cue(0, 5, "a\n \nb")]), /Cue 1/);
  assert.throws(() => retime([cue(-1, 5)], [range(0, 10)]), /Cue 1/);
  assert.throws(() => retime([], [range(0, 1.2)]), /Range 1/);
  assert.throws(() => retime([], []), /at least one range/);
  assert.throws(() => retime([], [range(0, Number.MAX_SAFE_INTEGER), range(0, 1)]), /duration/);
});

test("many edits across a long subtitle file keep cumulative times exact", () => {
  const count = 20000;
  const cues = Array.from({ length: count }, (_, i) => cue(i * 1001, i * 1001 + 900, String(i)));
  const backwards = cues.map(({ start, end }) => range(start, end)).reverse();
  const result = retime(cues, backwards);
  assert.equal(result.cues.length, count);
  assert.equal(result.duration, count * 900);
  assert.deepEqual(result.cues.at(-1), cue((count - 1) * 900, count * 900, "0"));
  assert.deepEqual(result.review, []);
});
