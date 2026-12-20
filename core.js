(function () {
  "use strict";

  function linesOf(source) {
    if (typeof source !== "string") throw new TypeError("Expected plain text.");
    return source.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  }

  // Parse the fraction as digits so 1.001 seconds is always exactly 1001 ms.
  function timestamp(value, allowSeconds, where) {
    const token = value.trim();
    const clock = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:[.,](\d{1,3}))?$/;
    const match = clock.exec(token);
    let seconds, fraction;
    if (match) {
      seconds = Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
      fraction = match[4];
    } else if (allowSeconds && /^\d+(?:[.,]\d{1,3})?$/.test(token)) {
      const parts = token.split(/[.,]/);
      seconds = Number(parts[0]);
      fraction = parts[1];
    } else {
      const example = allowSeconds ? "2.5 or 00:00:02.500" : "00:00:02,500";
      throw new SyntaxError(`${where} needs a timestamp like ${example}.`);
    }
    const ms = seconds * 1000 + Number((fraction || "").padEnd(3, "0"));
    if (!Number.isSafeInteger(ms)) throw new RangeError(`${where} has a timestamp too large to represent.`);
    return ms;
  }

  function checkRange(range, where) {
    if (!Number.isSafeInteger(range?.start) || !Number.isSafeInteger(range?.end) || range.start < 0) {
      throw new RangeError(`${where} needs nonnegative integer millisecond times.`);
    }
    if (range.end <= range.start) throw new RangeError(`${where} must end after it starts.`);
  }

  function parseRange(line, isCut, where) {
    const parts = line.split(isCut ? /-->|-/ : "-->");
    if (parts.length !== 2) {
      const example = isCut ? "0 - 2.5" : "00:00:00,000 --> 00:00:02,500";
      throw new SyntaxError(`${where} needs a range like ${example}.`);
    }
    const start = timestamp(parts[0], isCut, where);
    const end = timestamp(parts[1], isCut, where);
    checkRange({ start, end }, where);
    return { start, end };
  }

  function parseSrt(source) {
    const lines = linesOf(source);
    const cues = [];
    let i = 0;
    while (i < lines.length) {
      if (!lines[i].trim()) {
        i++;
        continue;
      }
      if (/^\d+$/.test(lines[i].trim())) {
        i++;
        if (!lines[i]?.trim()) throw new SyntaxError(`SRT line ${i} is missing the timing line after its cue number.`);
      }
      const where = `SRT line ${i + 1}`;
      const range = parseRange(lines[i++], false, where);
      const first = i;
      while (i < lines.length && lines[i].trim()) {
        if (/^\s*\d+:[\d:.,]+\s*-->/.test(lines[i])) {
          throw new SyntaxError(`SRT line ${i + 1} needs a blank line between cues.`);
        }
        i++;
      }
      if (first === i) throw new SyntaxError(`${where} needs subtitle text on the next line.`);
      cues.push({ ...range, text: lines.slice(first, i).join("\n") });
    }
    if (!cues.length) throw new SyntaxError("Add at least one SRT cue.");
    return cues;
  }

  function parseCuts(source) {
    const cuts = [];
    linesOf(source).forEach((raw, i) => {
      const line = raw.split("#", 1)[0].trim();
      if (line) cuts.push(parseRange(line, true, `Keep list line ${i + 1}`));
    });
    if (!cuts.length) throw new SyntaxError("Add at least one range to keep.");
    return cuts;
  }

  function checkCue(cue, i) {
    const where = `Cue ${i + 1}`;
    checkRange(cue, where);
    if (typeof cue.text !== "string" || cue.text.split(/\r\n?|\n/).some(line => !line.trim())) {
      throw new TypeError(`${where} needs subtitle text without blank lines.`);
    }
  }

  function formatTime(ms) {
    const seconds = Math.floor(ms / 1000);
    const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return clock.map(part => String(part).padStart(2, "0")).join(":") + "," + String(ms % 1000).padStart(3, "0");
  }

  function formatSrt(cues) {
    return cues.map((cue, i) => {
      checkCue(cue, i);
      const times = `${formatTime(cue.start)} --> ${formatTime(cue.end)}`;
      return `${i + 1}\n${times}\n${cue.text.replace(/\r\n?/g, "\n")}\n`;
    }).join("\n");
  }

  // A continuous stretch of source media shouldn't split a caption at an edit.
  function mergeAdjacent(cuts) {
    if (!cuts.length) throw new RangeError("Add at least one range to keep.");
    const clips = [];
    cuts.forEach((cut, i) => {
      checkRange(cut, `Range ${i + 1}`);
      const last = clips[clips.length - 1];
      if (last && last.end === cut.start) last.end = cut.end;
      else clips.push({ start: cut.start, end: cut.end });
    });
    return clips;
  }

  // Match in source order, then render in edit order. Only scan past the
  // current start for cues that belong in this clip, even when clips overlap.
  function matchCues(cues, clips) {
    const order = cues.map((cue, i) => {
      checkCue(cue, i);
      return i;
    }).sort((a, b) => cues[a].start - cues[b].start);
    let active = [];
    let next = 0;
    for (const clip of clips.slice().sort((a, b) => a.start - b.start)) {
      while (next < order.length && cues[order[next]].start <= clip.start) {
        active.push(order[next++]);
      }
      active = active.filter(i => cues[i].end > clip.start);
      clip.matches = active.slice();
      for (let j = next; j < order.length && cues[order[j]].start < clip.end; j++) {
        clip.matches.push(order[j]);
      }
    }
  }

  function retime(cues, cuts) {
    const clips = mergeAdjacent(cuts);
    matchCues(cues, clips);
    const seen = new Set();
    const output = [];
    const review = [];
    let duration = 0;
    for (const clip of clips) {
      const length = clip.end - clip.start;
      if (!Number.isSafeInteger(duration + length)) throw new RangeError("The edited duration is too large to represent.");
      for (const index of clip.matches) {
        const cue = cues[index];
        const start = Math.max(cue.start, clip.start);
        const end = Math.min(cue.end, clip.end);
        if (start !== cue.start || end !== cue.end) review.push(output.length);
        seen.add(index);
        output.push({
          start: duration + (start - clip.start),
          end: duration + (end - clip.start),
          text: cue.text,
        });
      }
      duration += length;
    }
    return {
      cues: output,
      duration,
      dropped: cues.length - seen.size,
      trimmed: review.length,
      repeated: output.length - seen.size,
      review,
    };
  }

  const api = { parseSrt, formatSrt, parseCuts, retime };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.SrtKeeplist = api;
})();
