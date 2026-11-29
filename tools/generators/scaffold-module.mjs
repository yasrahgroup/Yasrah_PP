#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const [, , kind, name] = process.argv;
if (!kind || !name || !['web', 'backend'].includes(kind)) {
  console.error('Usage: node tools/generators/scaffold-module.mjs <web|backend> <module-name>');
  process.exit(1);
}

if (kind === 'web') {
  const base = path.resolve('apps/web/src/modules', name);
  for (const sub of ['components', 'pages', 'hooks', 'api', 'queries', 'types', 'routes', 'permissions']) {
    fs.mkdirSync(path.join(base, sub), { recursive: true });
  }
  fs.writeFileSync(path.join(base, 'index.ts'), `export const MODULE_ID = '${name}';\n`, 'utf8');
  console.log(`Scaffolded web module at ${base}`);
} else {
  const pkgName = name.replace(/-/g, '');
  const base = path.resolve('backend/java/src/main/java/com/project/modules', pkgName);
  for (const sub of ['api', 'domain/model', 'domain/service', 'application/service', 'application/dto', 'infrastructure/repository', 'web/controller', 'internal']) {
    fs.mkdirSync(path.join(base, sub), { recursive: true });
  }
  fs.writeFileSync(
    path.join(base, 'package-info.java'),
    `@org.springframework.modulith.ApplicationModule(\n    displayName = "${name}"\n)\npackage com.project.modules.${pkgName};\n`,
    'utf8'
  );
  console.log(`Scaffolded backend module at ${base}`);
}
