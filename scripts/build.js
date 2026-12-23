// Bundle local assets into a single offline file. No bundler or dependencies.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function bundle() {
  let html = read('index.html');
  function inline(pattern, tag, file) {
    if (!html.includes(pattern)) throw new Error('Expected a reference to ' + file);
    const content = read(file);
    if (content.toLowerCase().includes('</' + tag)) throw new Error('Unsafe inline content in ' + file);
    html = html.replace(pattern, () => '<' + tag + '>\n' + content + '\n</' + tag + '>');
  }
  inline('<link rel="stylesheet" href="web/style.css">', 'style', 'web/style.css');
  for (const script of ['core.js', 'web/app.js']) {
    inline('<script src="' + script + '"></script>', 'script', script);
  }
  return html;
}

if (require.main === module) {
  const destination = path.join(root, 'dist');
  fs.mkdirSync(destination, { recursive: true });
  const standalone = bundle();
  fs.writeFileSync(path.join(destination, 'SRT-Keeplist.html'), standalone);
  fs.writeFileSync(path.join(destination, 'index.html'), standalone);
}
module.exports = { bundle };
