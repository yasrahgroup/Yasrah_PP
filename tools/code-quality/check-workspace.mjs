import fs from 'node:fs';
import path from 'node:path';

const forbiddenLegacyImports = ['@yasrah/shared-types', '@yasrah/shared-validation'];
const roots = ['apps/web/src', 'apps/mobile/src', 'apps/mobile/app', 'packages'];
const violations = [];

function scan(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      for (const legacy of forbiddenLegacyImports) {
        if (content.includes(legacy)) {
          violations.push(`${full}: contains legacy import ${legacy}`);
        }
      }
    }
  }
}

roots.forEach((r) => scan(path.resolve(r)));

if (violations.length > 0) {
  console.error('Workspace quality check FAILED:\n' + violations.join('\n'));
  process.exit(1);
}
console.log('Workspace quality check PASSED.');
