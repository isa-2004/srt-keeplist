'use strict';
(() => {
  const { parseSrt, parseCuts, retime, formatSrt, formatLosslessCutCsv } = window.SrtKeeplist;
  if (/^https?:$/.test(location.protocol)) {
    document.querySelectorAll('.webOnly').forEach(link => { link.hidden = false; });
  }
  const el = id => document.getElementById(id);
  const source = el('source'), cuts = el('cuts'), graph = el('graph'), rows = el('rows');
  const editor = el('editor'), words = el('words');
  const ns = 'http://www.w3.org/2000/svg';
  const palette = ['#88efbd', '#baa6ff', '#ffb680', '#83caff', '#ffa9bd', '#f4db75'];

  // Embedded so the editor also works directly from disk.
  const example = [
    [0,1100,'Take two.'],
    [1250,3650,'You only need one light.'],
    [3800,6250,'Start with a window.'],
    [6500,8200,'Let me move the camera.'],
    [8500,10500,'Turn off the ceiling lights.'],
    [10650,13500,'See how the shadows soften here?'],
    [13650,15850,"Let's try one more angle."],
    [16000,18750,'Bounce the light with a white card.'],
    [19000,21000,"That's the whole setup."],
  ].map(([start,end,text]) => ({start,end,text}));

  let data, fileName, reviewOnly = false, limit = 100, current = 0, pending = 0;
  let usingDemoRanges = false;
  let cutFile = '';
  let pendingRanges = false;
  const edits = new Map();
  const pad = n => String(n).padStart(2, '0');
  function clock(ms, fraction = true) {
    const h = Math.floor(ms / 3600000);
    return (h ? pad(h) + ':' : '') + pad(Math.floor(ms / 60000) % 60) + ':' +
      pad(Math.floor(ms / 1000) % 60) + (fraction ? '.' + String(ms % 1000).padStart(3,'0') : '');
  }
  function tag(type, cls, text) {
    const node = document.createElement(type);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svg(parent, type, attrs, text) {
    const node = document.createElementNS(ns, type);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function draw() {
    graph.replaceChildren();
    if (!data) {
      graph.textContent = 'Add captions and valid source ranges to see the edit.';
      return;
    }
    const { total, ranges, result } = data;
    const width = graph.clientWidth;
    if (!width) return;
    if (ranges.length > 300) {
      graph.textContent = 'Edit ready. The timeline preview is available for up to 300 ranges.';
      return;
    }
    const stage = svg(graph, 'svg', {width:'100%', height:164, 'aria-hidden':'true'});
    const marks = Math.max(1, Math.min(8, Math.floor(width / 102)));
    const tick = ms => clock(ms, ms % 1000 !== 0);
    for (let i = 0; i <= marks; i++) {
      const x = width*i/marks;
      const props = { x, fill:'#bbcac4', 'text-anchor': i === 0 ? 'start' : i === marks ? 'end' : 'middle' };
      svg(stage,'line',{x1:x,x2:x,y1:18,y2:145,stroke:'#43524e','stroke-dasharray':'2 5'});
      svg(stage,'text',{...props,y:10},tick(Math.round(total*i/marks)));
      svg(stage,'text',{...props,y:162},tick(Math.round(result.duration*i/marks)));
    }
    for (const y of [23,111]) {
      svg(stage,'rect',{x:0,y,width,height:30,rx:5,fill:'#35413e'});
      for (let x=6; x<width-1; x+=7) {
        svg(stage,'line',{x1:x,x2:x-5,y1:y+2,y2:y+28,stroke:'#44514d'});
      }
    }
    let offset = 0;
    ranges.forEach(({start,end},i) => {
      const color = palette[i % palette.length];
      const a = width*start/total, b = width*end/total;
      const c = width*offset/result.duration, d = width*(offset+(end-start))/result.duration;
      offset += end-start;
      const box = svg(stage,'g',{});
      svg(box,'title',{},'Range ' + (i+1) + ' · ' + clock(start) + ' – ' + clock(end));
      svg(box,'path',{d:'M'+a+' 53 C'+a+' 82 '+c+' 82 '+c+' 111 L'+d+' 111 C'+d+' 82 '+b+' 82 '+b+' 53 Z',fill:color,opacity:.21});
      for (const [x,right,y] of [[a,b,23],[c,d,111]]) {
        svg(box,'rect',{x,y,width:Math.max(.7,right-x-1),height:30,rx:Math.min(5,(right-x)/3),fill:color});
        if (right-x > 35) {
          svg(box,'text',{x:x+10,y:y+19,fill:'#192321',class:'label'},pad(i+1));
        }
        if (right-x > 52 + String((end-start)/1000).length * 8) {
          svg(box,'text',{x:right-11,y:y+19,'text-anchor':'end',fill:'#253e36'},
            String((end-start)/1000)+'s');
        }
      }
    });
  }

  function renderRows() {
    const result = data?.result;
    const count = result?.cues.length ?? 0;
    el('all').textContent = 'All ' + count;
    el('review').textContent = 'Review ' + (result?.trimmed ?? 0);
    el('all').setAttribute('aria-pressed', String(!reviewOnly));
    el('review').setAttribute('aria-pressed', String(reviewOnly));
    rows.replaceChildren();
    if (!result) return;
    if (!count || (reviewOnly && !result.trimmed)) {
      rows.append(tag('p','empty', count ? 'No captions cross a cut.' : 'No captions overlap these ranges. Check your source times.'));
      return;
    }
    const length = reviewOnly ? result.trimmed : count;
    for (let n = 0; n < Math.min(limit, length); n++) {
      const i = reviewOnly ? result.review[n] : n;
      const cue = result.cues[i];
      const row = tag('button','cue');
      const main = tag('span','');
      const times = tag('span','times',clock(cue.start)+' → '+clock(cue.end));
      if (data.flags.has(i)) {
        const badge = tag('span','flagged','Clipped');
        badge.prepend(tag('span','flag'));
        times.append(badge);
      }
      if (edits.has(i)) times.append(tag('span','edited','Edited'));
      main.append(times,tag('span','speech',edits.get(i) ?? cue.text));
      row.append(tag('span','num',pad(i+1)),main);
      svg(svg(row,'svg',{'aria-hidden':'true'}),'use',{href:'#edit'});
      row.dataset.id = i;
      row.title = 'Edit output caption ' + (i+1);
      row.onclick = () => {
        current = i;
        el('editTitle').textContent = row.title;
        el('editTime').textContent = clock(cue.start) + ' → ' + clock(cue.end);
        el('editError').textContent = '';
        words.value = edits.get(i) ?? cue.text;
        editor.showModal();
        words.focus();
      };
      rows.append(row);
    }
    if (limit < length) {
      const more = tag('button','more','Show more captions');
      more.onclick = () => { limit += 100; renderRows(); };
      rows.append(more);
    }
  }

  function update() {
    data = null;
    let problem;
    try {
      const original = parseSrt(source.value);
      let skipped = 0;
      const ranges = parseCuts(cuts.value, {cues:original, onMarker:() => { skipped++; }});
      const result = retime(original, ranges);
      const total = ranges.concat(original).reduce((max,r) => Math.max(max,r.end),0);
      data = { original, ranges, result, total, skipped, flags:new Set(result.review) };
    } catch (err) { problem = err.message; }
    el('filename').textContent = fileName;
    el('oldTime').textContent = data ? clock(data.total) : '—';
    el('newTime').textContent = data ? clock(data.result.duration) : '—';
    el('count').textContent = data ? [
      cutFile,
      data.ranges.length + (data.ranges.length === 1 ? ' range' : ' ranges'),
      data.skipped ? data.skipped + ' marker(s) skipped' : ''
    ].filter(Boolean).join(' · ') : '';
    el('download').disabled = !data?.result.cues.length;
    el('csvExport').disabled = !data;
    el('stats').textContent = data ? [
      data.original.length + ' in', data.result.cues.length + ' out', data.result.dropped + ' removed',
      data.result.repeated + ' repeated'
    ].join('   ·   ') : 'Waiting for valid input';
    reviewOnly = false;
    limit = 100;
    renderRows();
    rows.scrollTop = 0;
    if (problem) rows.append(tag('p','empty error',problem));
    draw();
  }

  function discardEdits() {
    if (edits.size && !confirm('Changing the input clears your output text edits. Continue?')) return false;
    edits.clear();
    return true;
  }
  for (const input of [source,cuts]) {
    input.addEventListener('beforeinput', event => {
      if (event.cancelable && !discardEdits()) event.preventDefault();
    });
    input.addEventListener('input', () => {
      pending++;
      edits.clear();
      if (input === cuts) { usingDemoRanges = false; cutFile = ''; pendingRanges = false; }
      if (input === source) {
        fileName = 'Pasted or edited SRT';
        pendingRanges = false;
        if (usingDemoRanges) {
          try {
            const cues = parseSrt(source.value);
            cuts.value = '0 - ' + cues.reduce((max,c) => Math.max(max,c.end),0)/1000;
            usingDemoRanges = false;
          } catch { cuts.value = ''; }
        }
      }
      update();
    });
  }
  function reset() {
    pending++;
    edits.clear();
    fileName = 'window-light.srt  ·  Example';
    usingDemoRanges = true;
    cutFile = '';
    pendingRanges = false;
    source.value = formatSrt(example);
    cuts.value = '1.250 - 6.250\n8.500 - 12.500\n16.000 - 21.000';
    source.scrollTop = cuts.scrollTop = 0;
    update();
  }
  el('reset').onclick = () => {
    if (confirm('Replace the current captions, ranges and output edits with the example?')) reset();
  };
  el('guideBtn').onclick = () => el('guide').showModal();
  document.querySelectorAll('dialog .x').forEach(btn => btn.onclick = () => btn.closest('dialog').close());
  el('all').onclick = () => { reviewOnly = false; limit = 100; renderRows(); rows.scrollTop = 0; };
  el('review').onclick = () => { reviewOnly = true; limit = 100; renderRows(); rows.scrollTop = 0; };
  el('restore').onclick = () => { words.value = data.result.cues[current].text; words.focus(); };
  el('save').onclick = () => {
    const next = words.value.trim();
    const cue = data.result.cues[current];
    try {
      const raw = formatSrt([{...cue, text:next}]);
      parseSrt(raw);
    } catch {
      el('editError').textContent = 'Enter caption text without blank lines or extra timing rows.';
      return;
    }
    if (cue.text === next) edits.delete(current);
    else edits.set(current,next);
    editor.close();
    renderRows();
    rows.querySelector('[data-id="' + current + '"]')?.focus();
  };

  async function readFiles(files, asCsv = false) {
    if (!files.length) return;
    const id = ++pending;
    try {
      let inputFile, captions, captionText, csvFile, csvText;
      for (const file of files) {
        const bytes = await file.arrayBuffer();
        let text;
        try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
        catch { throw new Error('Save the file as UTF-8 and try again.'); }
        if (asCsv || /\.(csv|txt)$/i.test(file.name)) {
          if (csvFile) throw new Error('Drop one CSV and one SRT together.');
          csvFile = file;
          csvText = text;
        } else {
          if (inputFile) throw new Error('Drop one SRT and one CSV together.');
          captions = parseSrt(text);
          inputFile = file;
          captionText = text;
        }
      }
      if (pending !== id) return;
      if (csvFile) parseCuts(csvText, {cues:captions || parseSrt(source.value)});
      if (!discardEdits()) return;
      if (inputFile) {
        source.value = captionText;
        fileName = inputFile.name;
        if (!pendingRanges) {
          cutFile = '';
          cuts.value = '0 - ' + captions.reduce((max,c) => Math.max(max,c.end),0)/1000;
        }
        pendingRanges = false;
      }
      if (csvFile) {
        cuts.value = csvText;
        cutFile = csvFile.name;
        pendingRanges = !inputFile && fileName === 'window-light.srt  ·  Example';
      }
      usingDemoRanges = false;
      source.scrollTop = cuts.scrollTop = 0;
      update();
    } catch (err) { alert('Could not open this file. ' + err.message); }
  }
  el('open').onclick = () => el('fileInput').click();
  el('importCsv').onclick = () => el('csvInput').click();
  for (const control of ['fileInput','csvInput']) {
    el(control).onchange = event => {
      readFiles(Array.from(event.target.files),control === 'csvInput');
      event.target.value = '';
    };
  }
  window.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); source.classList.add('drag'); }
  });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) source.classList.remove('drag'); });
  window.addEventListener('drop', e => {
    source.classList.remove('drag');
    if (e.dataTransfer.files.length) { e.preventDefault(); readFiles(Array.from(e.dataTransfer.files)); }
  });
  el('download').onclick = () => {
    if (!data?.result.cues.length) return;
    const cues = data.result.cues.map((cue,i) => edits.has(i) ? {...cue,text:edits.get(i)} : cue);
    saveFile(formatSrt(cues), 'application/x-subrip', '-recut.srt');
  };
  el('csvExport').onclick = () => {
    if (data) saveFile(formatLosslessCutCsv(data.ranges), 'text/csv', '-cuts.csv');
  };
  function saveFile(text, type, suffix) {
    const blob = new Blob([text],{type:type + ';charset=utf-8'});
    const link = document.createElement('a');
    const base = fileName.endsWith('Example') ? 'window-light' : fileName.replace(/\.srt$/i,'');
    link.download = (fileName === 'Pasted or edited SRT' ? 'captions' : base) + suffix;
    link.href = URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href),10000);
  }
  new ResizeObserver(draw).observe(graph);
  reset();
})();
