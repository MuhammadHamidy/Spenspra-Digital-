#!/usr/bin/env node
/**
 * Spenspra Frontend Code Review & Performance Static Audit
 * Zero external dependencies — runs cleanly with Node.js >= 18.
 *
 * Usage:
 *   node scripts/frontend-audit.mjs           # Report mode (always exits 0)
 *   node scripts/frontend-audit.mjs --strict  # Fails (exit 1) on critical checks
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const STRICT = process.argv.includes('--strict');

const APPS = ['kesiswaan', 'sso', 'elearning', 'rapor', 'perpus'];
const HEAVY_MODALS = [
  'QRViewfinder',
  'SignaturePad',
  'DigitalSignatureModal',
  'StudentReportModal',
  'BulkStudentReportModal',
];
const CANDIDATE_HEAVY_PKGS = [
  '@mui/material',
  '@mui/icons-material',
  '@emotion/react',
  '@emotion/styled',
  '@prisma/client',
  'bcryptjs',
  'winston',
  'sqlite3',
  'html5-qrcode',
  'prop-types',
  'jsonwebtoken',
  'zod',
  'date-fns',
];

function walkSourceFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if (/\.(jsx?|tsx?)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function readNextConfig(appDir) {
  for (const name of ['next.config.ts', 'next.config.mjs', 'next.config.js']) {
    const p = path.join(appDir, name);
    if (fs.existsSync(p)) {
      return { name, path: p, content: fs.readFileSync(p, 'utf8') };
    }
  }
  return null;
}

function findRootLayout(appDir) {
  for (const rel of ['src/app/layout.jsx', 'src/app/layout.tsx']) {
    const p = path.join(appDir, rel);
    if (fs.existsSync(p)) {
      return { rel, path: p, content: fs.readFileSync(p, 'utf8') };
    }
  }
  return null;
}

function findImagesMissingAlt(files) {
  const missing = [];
  const imgTagRe = /<img\b([^>]*?)\/?\s*>/gs;
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = imgTagRe.exec(content)) !== null) {
      const attrs = m[1];
      if (!/\balt\s*=/.test(attrs) && !/\{\.\.\./.test(attrs)) {
        const line = content.slice(0, m.index).split(/\r?\n/).length;
        missing.push(`${path.relative(ROOT, file)}:${line}`);
      }
    }
  }
  return missing;
}

function findConsoleLogs(files) {
  const hits = [];
  const re = /\bconsole\.log\s*\(/g;
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (re.test(line) && !line.trim().startsWith('//')) {
        hits.push(`${path.relative(ROOT, file)}:${idx + 1}`);
      }
      re.lastIndex = 0;
    });
  }
  return hits;
}

function findLargePages(files, maxLines = 1500) {
  const large = [];
  for (const file of files) {
    if (!/[\\/]page\.(jsx?|tsx?)$/.test(file)) continue;
    const count = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    if (count > maxLines) {
      large.push({ file: path.relative(ROOT, file), lines: count });
    }
  }
  return large.sort((a, b) => b.lines - a.lines);
}

function findStaticHeavyModalImports(files) {
  const hits = [];
  const re = new RegExp(
    `^\\s*import\\s+(?:\\w+|\\{[^}]*\\})\\s+from\\s+['"][^'"]*(?:${HEAVY_MODALS.join('|')})['"]`,
    'gm'
  );
  for (const file of files) {
    const base = path.basename(file);
    if (HEAVY_MODALS.some((m) => base.startsWith(m))) continue;
    const content = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = re.exec(content)) !== null) {
      const line = content.slice(0, m.index).split(/\r?\n/).length;
      hits.push(`${path.relative(ROOT, file)}:${line} (${m[0].trim()})`);
    }
  }
  return hits;
}

function findUnusedPackages(appDir, files) {
  const pkgPath = path.join(appDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const declared = new Set([
    ...Object.keys(pkgJson.dependencies || {}),
    ...Object.keys(pkgJson.devDependencies || {}),
  ]);
  const allContent = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const unused = [];
  for (const pkg of CANDIDATE_HEAVY_PKGS) {
    if (!declared.has(pkg)) continue;
    const re = new RegExp(`['"]${pkg.replace('/', '\\/')}(?:\\/|['"])`);
    if (!re.test(allContent)) {
      unused.push(pkg);
    }
  }
  return unused;
}

let criticalFailures = 0;
const summaryRows = [];
const details = [];

for (const app of APPS) {
  const appDir = path.join(ROOT, app, 'frontend_fr');
  const srcDir = path.join(appDir, 'src');
  if (!fs.existsSync(srcDir)) continue;

  const files = walkSourceFiles(srcDir);
  const nextCfg = readNextConfig(appDir);
  const layout = findRootLayout(appDir);

  const cfgChecks = {
    standalone: Boolean(nextCfg && /output\s*:\s*['"]standalone['"]/.test(nextCfg.content)),
    optimizeImports: Boolean(nextCfg && /optimizePackageImports/.test(nextCfg.content)),
    compress: Boolean(nextCfg && /compress\s*:\s*true/.test(nextCfg.content)),
    noPoweredBy: Boolean(nextCfg && /poweredByHeader\s*:\s*false/.test(nextCfg.content)),
    cacheHeaders: Boolean(
      nextCfg &&
        /Cache-Control/.test(nextCfg.content) &&
        /\/image\/:path\*/.test(nextCfg.content)
    ),
  };

  const hasWebVitals = Boolean(
    layout && /WebVitalsReporter/.test(layout.content)
  );
  const staticHeavyImports = findStaticHeavyModalImports(files);
  const missingAlt = findImagesMissingAlt(files);
  const consoleLogs = findConsoleLogs(files);
  const largePages = findLargePages(files);
  const unusedPkgs = findUnusedPackages(appDir, files);

  const cfgOk = Object.values(cfgChecks).every(Boolean);
  const appCritical = [];
  if (!cfgOk) {
    const missingKeys = Object.entries(cfgChecks)
      .filter(([, ok]) => !ok)
      .map(([k]) => k);
    appCritical.push(`next.config missing: ${missingKeys.join(', ')}`);
  }
  if (!hasWebVitals) {
    appCritical.push('WebVitalsReporter not mounted in root layout');
  }
  if (staticHeavyImports.length > 0) {
    appCritical.push(`static heavy modal imports: ${staticHeavyImports.length}`);
  }
  if (missingAlt.length > 0) {
    appCritical.push(`<img> missing alt: ${missingAlt.length}`);
  }

  criticalFailures += appCritical.length;

  summaryRows.push({
    app,
    files: files.length,
    config: cfgOk ? 'OK' : 'FAIL',
    webVitals: hasWebVitals ? 'OK' : 'FAIL',
    staticModals: staticHeavyImports.length,
    missingAlt: missingAlt.length,
    consoleLog: consoleLogs.length,
    largePages: largePages.length,
    unusedPkgs: unusedPkgs.length,
  });

  if (
    appCritical.length > 0 ||
    consoleLogs.length > 0 ||
    largePages.length > 0 ||
    unusedPkgs.length > 0
  ) {
    details.push({
      app,
      appCritical,
      staticHeavyImports,
      missingAlt,
      consoleLogs,
      largePages,
      unusedPkgs,
    });
  }
}

console.log('\n=== Spenspra Frontend Code Review & Performance Audit ===\n');
console.log(
  [
    'APP'.padEnd(11),
    'FILES'.padStart(5),
    'CONFIG'.padStart(7),
    'VITALS'.padStart(7),
    'MODALS'.padStart(7),
    'NO_ALT'.padStart(7),
    'C.LOG'.padStart(6),
    '>1500L'.padStart(7),
    'UNUSED'.padStart(7),
  ].join(' | ')
);
console.log('-'.repeat(85));
for (const r of summaryRows) {
  console.log(
    [
      r.app.padEnd(11),
      String(r.files).padStart(5),
      r.config.padStart(7),
      r.webVitals.padStart(7),
      String(r.staticModals).padStart(7),
      String(r.missingAlt).padStart(7),
      String(r.consoleLog).padStart(6),
      String(r.largePages).padStart(7),
      String(r.unusedPkgs).padStart(7),
    ].join(' | ')
  );
}

if (details.length > 0) {
  console.log('\n--- Details & Recommendations ---');
  for (const d of details) {
    console.log(`\n[${d.app}]`);
    if (d.appCritical.length > 0) {
      console.log(`  CRITICAL: ${d.appCritical.join(' | ')}`);
    }
    if (d.staticHeavyImports.length > 0) {
      d.staticHeavyImports.forEach((h) => console.log(`    - Static import: ${h}`));
    }
    if (d.missingAlt.length > 0) {
      d.missingAlt.slice(0, 10).forEach((h) => console.log(`    - Missing alt: ${h}`));
      if (d.missingAlt.length > 10) {
        console.log(`    ... +${d.missingAlt.length - 10} more`);
      }
    }
    if (d.unusedPkgs.length > 0) {
      console.log(`  ADVISORY unused packages: ${d.unusedPkgs.join(', ')}`);
    }
    if (d.largePages.length > 0) {
      console.log(
        `  ADVISORY large pages (>1500 lines): ${d.largePages
          .map((p) => `${p.file} (${p.lines}L)`)
          .join(', ')}`
      );
    }
    if (d.consoleLogs.length > 0) {
      console.log(`  ADVISORY console.log count: ${d.consoleLogs.length}`);
    }
  }
}

console.log(
  `\nResult: ${criticalFailures === 0 ? 'PASS (0 critical issues)' : `FAIL (${criticalFailures} critical issues)`} | mode=${STRICT ? 'strict' : 'report'}\n`
);

if (STRICT && criticalFailures > 0) {
  process.exit(1);
}
