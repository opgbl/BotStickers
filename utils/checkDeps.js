'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

function installedVersion(name) {
  try {
    return readJson(`node_modules/${name}/package.json`).version;
  } catch {
    return null;
  }
}

let code = 0;
for (const [name, wanted] of Object.entries(readJson('package.json').dependencies || {})) {
  const version = installedVersion(name);
  if (!version) {
    code = 1;
    break;
  }
  if (/^\d/.test(wanted) && version !== wanted) code = 2;
}
process.exit(code);
