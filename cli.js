#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { parseArgs, TextDecoder } = require('node:util');
const { parseSrt, parseCuts, retime, formatSrt } = require('./core.js');

const usage = 'srt-keeplist <input.srt> <keep.txt> [-o output.srt] [--report report.json]';
const help = `Retime subtitles to match the parts of a recording you keep.

  ${usage}

Read both files as UTF-8. List one source range per line, in playback order.
Use seconds or timestamps. Lines beginning with # are comments.

  0 - 2.5
  00:00:05.000 --> 00:00:09.250

  -o, --output FILE    Write SRT to a new file (default is stdout)
      --report FILE    Save counts and clipped cue timings as JSON
  -h, --help           Show this help

Example
  srt-keeplist interview.srt keep.txt -o short.srt --report review.json

Existing files are never replaced. Review clipped cues for words cut away.
`;

function readSource(path, parse) {
  const bytes = fs.readFileSync(path);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`Save "${path}" as UTF-8 and try again.`);
  }
  try {
    return parse(text);
  } catch (error) {
    throw new Error(`In "${path}" — ${error.message}`);
  }
}

function saveNewFiles(files) {
  // Reserve every target before writing, including when two paths alias.
  const opened = [];
  try {
    for (const [path, text] of files) {
      const fd = fs.openSync(path, 'wx');
      opened.push({ path, fd, text });
    }
    for (const { fd, text } of opened) fs.writeFileSync(fd, text);
  } catch (error) {
    for (const { fd, path } of opened) {
      fs.closeSync(fd);
      fs.unlinkSync(path);
    }
    if (error.code === 'EEXIST') {
      throw new Error(`"${error.path}" already exists. Choose a new filename.`);
    }
    throw error;
  }
  for (const { fd } of opened) fs.closeSync(fd);
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      output: { type: 'string', short: 'o' },
      report: { type: 'string' },
    },
  });
  if (values.help) return process.stdout.write(help);
  if (positionals.length !== 2 || values.output === '' || values.report === '') {
    throw new Error(`Expected two input files and a path for each output option.\n  ${usage}`);
  }

  const source = readSource(positionals[0], parseSrt);
  const cuts = readSource(positionals[1], parseCuts);
  const { cues, duration, dropped, trimmed, repeated, review } = retime(source, cuts);
  if (!cues.length) throw new Error('No captions overlap the kept ranges. Check the source times.');

  const srt = formatSrt(cues);
  const files = [];
  if (values.output) files.push([values.output, srt]);
  if (values.report) {
    const report = {
      inputCues: source.length, outputCues: cues.length, durationMs: duration,
      dropped, trimmed, repeated,
      review: review.map(i => ({ cue: i + 1, startMs: cues[i].start, endMs: cues[i].end })),
    };
    files.push([values.report, JSON.stringify(report, null, 2) + '\n']);
  }
  saveNewFiles(files);
  if (!values.output) process.stdout.write(srt);
  console.error(`${source.length} in, ${cues.length} out (${duration} ms). ${dropped} dropped, ${trimmed} trimmed, ${repeated} repeated.`);
  if (review.length) {
    const numbers = review.slice(0, 10).map(i => i + 1).join(', ');
    const more = review.length > 10 ? ` and ${review.length - 10} more` : '';
    const label = review.length === 1 ? 'cue' : 'cues';
    console.error(`Review output ${label} ${numbers}${more}. Check that the original words still match the audio at each cut.`);
  }
}

function fail(error) {
  console.error(`srt-keeplist — ${error.message}`);
  process.exitCode = 1;
}

process.stdout.on('error', fail);
try {
  main();
} catch (error) {
  fail(error);
}
