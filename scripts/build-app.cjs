'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const manifests = ['src/app/manifest.json', 'src/cloud/manifest.json'];
const check = process.argv.includes('--check');
for (const file of manifests) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const output = path.join(root, manifest.output);
  const bundle = manifest.sources.map(source => fs.readFileSync(path.join(root, source), 'utf8')).join('\n');
  new vm.Script(bundle, { filename: manifest.output });
  if (check) {
    if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== bundle) {
      console.error('Generated bundle is out of date: ' + manifest.output + '. Run node scripts/build-app.cjs and commit the output.');
      process.exitCode = 1;
    } else console.log('Verified ' + manifest.output + ': ' + manifest.sources.length + ' source files.');
  } else {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, bundle);
    console.log('Generated ' + manifest.output + ' from ' + manifest.sources.length + ' source files.');
  }
}
