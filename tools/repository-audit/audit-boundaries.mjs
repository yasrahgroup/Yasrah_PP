import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_DIRS = [
  'apps/web',
  'apps/mobile',
  'backend/java',
  'packages/api-client',
  'packages/ui',
  'packages/design-system',
  'packages/validation',
  'packages/utilities',
  'packages/configuration',
  'contracts/openapi',
  'contracts/events',
  'contracts/schemas',
  'infrastructure/docker',
  'infrastructure/redis',
  'infrastructure/deployment',
  'infrastructure/monitoring',
  'infrastructure/scripts',
  'database/documentation',
  'database/seeds',
  'database/maintenance',
  'docs/architecture',
  'docs/adr',
  'docs/modules',
  'docs/security',
  'docs/database',
  'docs/mobile-sync',
  'docs/deployment',
  'docs/runbooks',
  'tools/generators',
  'tools/repository-audit',
  'tools/code-quality',
  '.github/workflows',
];

const REQUIRED_BACKEND_MODULES = [
  'identity',
  'security',
  'authorization',
  'tenancy',
  'companymanagement',
  'platformadmin',
  'featuremanagement',
  'subscriptionmanagement',
  'auditmanagement',
  'platformsettings',
  'observability',
  'organization',
  'crm',
  'sales',
  'procurement',
  'inventory',
  'glassengineering',
  'production',
  'projects',
  'qualitymanagement',
  'finance',
  'reporting',
  'estimation',
  'glass3dstudio',
  'sitesurvey',
];

const errors = [];

for (const dir of REQUIRED_DIRS) {
  if (!fs.existsSync(path.resolve(dir))) {
    errors.push(`Missing required directory: ${dir}`);
  }
}

for (const mod of REQUIRED_BACKEND_MODULES) {
  const pkgInfo = path.resolve('backend/java/src/main/java/com/project/modules', mod, 'package-info.java');
  if (!fs.existsSync(pkgInfo)) {
    errors.push(`Missing @ApplicationModule package-info.java for backend module: ${mod}`);
  }
}

// Verify shared packages do not import business-domain modules
for (const pkg of ['api-client', 'ui', 'design-system', 'validation', 'utilities', 'configuration']) {
  const pkgSrc = path.resolve('packages', pkg, 'src');
  if (!fs.existsSync(pkgSrc)) continue;
  const stack = [pkgSrc];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        if (/apps\/web|apps\/mobile/.test(content)) {
          errors.push(`Shared package ${pkg} must not import app code in ${full}`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Repository boundary audit FAILED:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Repository boundary audit PASSED (${REQUIRED_DIRS.length} dirs, ${REQUIRED_BACKEND_MODULES.length} backend modules verified).`);
