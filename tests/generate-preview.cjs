// Local generator only. Run after reviewing a new staging build of index.html.
// Keep the preview file out of the public release.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.join(__dirname, '..');
const worker = path.join(root, 'sw.js');
const text = fs.readFileSync(worker, 'utf8');
const version = text.match(/const CACHE_NAME = 'songleader-core-v(\d+)'/)[1];
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
if (!html.includes('<!-- sl-build-' + version + ' -->') ||
    !html.includes('src="app.js?v=' + version + '"')) throw Error('Check the staging build number');
const digest = createHash('sha256').update(html).digest('hex');
if (!text.includes("const PREVIEW_SHA256 = '" + digest + "'")) {
  throw Error('Review index.html, then pin PREVIEW_SHA256 in sw.js to ' + digest);
}
// No raw HTML tags in the transfer format.
const payload = JSON.stringify(html).replace(/</g, '\\u003c') + '\n';
fs.writeFileSync(path.join(root, 'preview-shell-v' + version + '.json'), payload);
