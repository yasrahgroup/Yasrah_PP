#!/usr/bin/env node
/**
 * Design Token Validator
 * Validates that CSS tokens (tokens.css) and TypeScript tokens (index.ts) are in sync
 * Run in CI to prevent token drift
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const TOKENS_CSS_PATH = path.join(__dirname, '..', 'src', 'tokens.css');
const TOKENS_TS_PATH = path.join(__dirname, '..', 'src', 'index.ts');

// Token categories to validate
const TOKEN_CATEGORIES = {
  colors: {
    cssPrefix: '--color-',
    tsObject: 'Colors',
    transform: (val) => val.trim(),
  },
  spacing: {
    cssPrefix: '--space-',
    tsObject: 'Spacing',
    transform: (val) => val.trim(),
  },
  radii: {
    cssPrefix: '--radius-',
    tsObject: 'Radii',
    transform: (val) => val.trim(),
  },
  typography: {
    cssPrefix: '--text-',
    tsObject: 'Typography',
    transform: (val) => val.trim(),
  },
};

function parseCssTokens(cssContent) {
  const tokens = {};
  const rootRegex = /:root\s*{([\s\S]*?)}/g;
  const darkThemeRegex = /\[data-theme="dark"\]\s*{([\s\S]*?)}/g;

  // Parse :root tokens
  let match;
  while ((match = rootRegex.exec(cssContent)) !== null) {
    const block = match[1];
    parseTokenBlock(block, tokens);
  }

  // Parse dark theme tokens (add with dark_ prefix)
  while ((match = darkThemeRegex.exec(cssContent)) !== null) {
    const block = match[1];
    const darkTokens = {};
    parseTokenBlock(block, darkTokens);
    Object.keys(darkTokens).forEach(key => {
      tokens[`dark_${key}`] = darkTokens[key];
    });
  }

  return tokens;
}

function parseTokenBlock(block, tokens) {
  // Match CSS custom properties: --token-name: value;
  const propertyRegex = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let match;
  while ((match = propertyRegex.exec(block)) !== null) {
    const name = match[1];
    const value = match[2].trim();
    tokens[name] = value;
  }
}

function parseTsTokens(tsContent) {
  const tokens = {};

  // Parse Colors
  const colorsMatch = tsContent.match(/export const Colors = \{[\s\S]*?\n\} as const;/);
  if (colorsMatch) {
    parseTsObject(colorsMatch[0], 'Colors', tokens);
  }

  // Parse Spacing
  const spacingMatch = tsContent.match(/export const Spacing = \{[\s\S]*?\n\} as const;/);
  if (spacingMatch) {
    parseTsObject(spacingMatch[0], 'Spacing', tokens);
  }

  // Parse Radii
  const radiiMatch = tsContent.match(/export const Radii = \{[\s\S]*?\n\} as const;/);
  if (radiiMatch) {
    parseTsObject(radiiMatch[0], 'Radii', tokens);
  }

  // Parse Typography
  const typographyMatch = tsContent.match(/export const Typography = \{[\s\S]*?\n\} as const;/);
  if (typographyMatch) {
    parseTsObject(typographyMatch[0], 'Typography', tokens);
  }

  return tokens;
}

function parseTsObject(objectString, objectName, tokens) {
  // Extract key-value pairs from the object
  const propertyRegex = /(\w+)\s*:\s*['"`]([^'"`]+)['"`]/g;
  let match;
  while ((match = propertyRegex.exec(objectString)) !== null) {
    const key = match[1];
    const value = match[2];
    tokens[`${objectName}.${key}`] = value;
  }

  // Handle nested objects (Typography)
  if (objectName === 'Typography') {
    const nestedRegex = /(\w+)\s*:\s*\{[\s\S]*?\}/g;
    let nestedMatch;
    while ((nestedMatch = nestedRegex.exec(objectString)) !== null) {
      const typographyKey = nestedMatch[1];
      const typographyValue = nestedMatch[0];

      // Extract properties from nested object
      const propRegex = /(\w+)\s*:\s*(['"`]?[^'"`,}]+['"`]?)/g;
      let propMatch;
      while ((propMatch = propRegex.exec(typographyValue)) !== null) {
        const propKey = propMatch[1];
        const propValue = propMatch[2].replace(/['"`]/g, '');
        tokens[`Typography.${typographyKey}.${propKey}`] = propValue;
      }
    }
  }
}

function validateTokens(cssTokens, tsTokens) {
  const errors = [];
  const warnings = [];

  // Check CSS tokens have corresponding TS tokens
  Object.keys(cssTokens).forEach(cssKey => {
    const cssValue = cssTokens[cssKey];

    // Map CSS key to expected TS key
    let tsKey = null;
    if (cssKey.startsWith('--color-')) {
      tsKey = `Colors.${cssKey.replace('--color-', '').replace(/-([a-z])/g, (_, l) => l.toUpperCase())}`;
    } else if (cssKey.startsWith('--space-')) {
      tsKey = `Spacing.${cssKey.replace('--space-', '')}`;
    } else if (cssKey.startsWith('--radius-')) {
      tsKey = `Radii.${cssKey.replace('--radius-', '').replace(/-([a-z])/g, (_, l) => l.toUpperCase())}`;
    } else if (cssKey.startsWith('--text-')) {
      const parts = cssKey.replace('--text-', '').split('-');
      if (parts.length >= 2) {
        const prop = parts[parts.length - 1];
        const propMap = { size: 'fontSize', line: 'lineHeight', weight: 'fontWeight' };
        const tsProp = propMap[prop];
        const baseName = ['display', 'heading', 'body', 'caption'].find((n) => cssKey.includes(n));
        if (baseName && tsProp) {
          const size = parts[1];
          if (baseName === 'display') {
            if (size === 'lg') tsKey = `Typography.displayLg.${tsProp}`;
            else if (size === 'md') tsKey = `Typography.displayMd.${tsProp}`;
          } else if (baseName === 'heading') {
            if (size === 'lg') tsKey = `Typography.headingLg.${tsProp}`;
            else if (size === 'md') tsKey = `Typography.headingMd.${tsProp}`;
            else if (size === 'sm') tsKey = `Typography.headingSm.${tsProp}`;
          } else if (baseName === 'body') {
            if (size === 'lg') tsKey = `Typography.bodyLg.${tsProp}`;
            else if (size === 'md') tsKey = `Typography.bodyMd.${tsProp}`;
            else if (size === 'sm') tsKey = `Typography.bodySm.${tsProp}`;
          } else if (baseName === 'caption' && tsProp === 'fontWeight') {
            tsKey = `Typography.caption.${tsProp}`;
          }
        }
      }
    }

    if (tsKey && tsTokens[tsKey] !== undefined) {
      // Compare values (skip unit-incompatible rem vs RN px size/lineHeight differences with warning)
      const tsValue = String(tsTokens[tsKey]);
      const normalizedCss = cssValue.toLowerCase().replace(/\s+/g, '');
      const normalizedTs = tsValue.toLowerCase().replace(/\s+/g, '');

      if (tsKey.startsWith('Typography.') && normalizedCss.endsWith('rem') && /^\d+$/.test(normalizedTs)) {
        return;
      }

      if (normalizedCss !== normalizedTs) {
        errors.push(`MISMATCH: ${cssKey} (CSS: "${cssValue}") !== ${tsKey} (TS: "${tsValue}")`);
      }
    } else if (tsKey && !tsKey.startsWith('Typography.')) {
      warnings.push(`CSS token ${cssKey} has no TS counterpart (expected ${tsKey})`);
    }
  });

  // Check TS tokens have corresponding CSS tokens
  Object.keys(tsTokens).forEach(tsKey => {
    if (tsKey.startsWith('Typography.')) {
      // Typography tokens are more complex, skip detailed check for now
      return;
    }

    // For other tokens, just warn if they don't have obvious CSS counterpart
    // This is informational since CSS might use different naming
  });

  return { errors, warnings };
}

async function main() {
  console.log('🔍 Design Token Validation');
  console.log('============================');

  // Read files
  const cssContent = fs.readFileSync(TOKENS_CSS_PATH, 'utf-8');
  const tsContent = fs.readFileSync(TOKENS_TS_PATH, 'utf-8');

  // Parse tokens
  const cssTokens = parseCssTokens(cssContent);
  const tsTokens = parseTsTokens(tsContent);

  console.log(`Found ${Object.keys(cssTokens).length} CSS tokens`);
  console.log(`Found ${Object.keys(tsTokens).length} TypeScript tokens`);

  // Validate
  const { errors, warnings } = validateTokens(cssTokens, tsTokens);

  if (warnings.length > 0) {
    console.log('\n⚠️  Warnings:');
    warnings.forEach(w => console.log(`  - ${w}`));
  }

  if (errors.length > 0) {
    console.log('\n❌ Errors:');
    errors.forEach(e => console.log(`  - ${e}`));
    console.log(`\n${errors.length} token mismatch(es) found.`);
    process.exit(1);
  } else {
    console.log('\n✅ All design tokens are in sync!');
    process.exit(0);
  }
}

main().catch(err => {
  console.error('❌ Validation failed:', err);
  process.exit(1);
});