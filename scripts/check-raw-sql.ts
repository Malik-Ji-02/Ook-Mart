import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['server', 'scripts'];
const UNSAFE_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  {
    name: 'knex.raw / whereRaw / havingRaw template interpolation',
    regex: /\.(?:raw|whereRaw|havingRaw|orderByRaw|select)\(\s*`[^`]*\$\{/g,
  },
  {
    name: 'knex.raw / whereRaw string concatenation',
    regex: /\.(?:raw|whereRaw|havingRaw|orderByRaw)\(\s*['"][^'"]*['"]\s*\+/g,
  },
];

function walkTsFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (entry.isFile() && /\.(?:ts|tsx|js|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const findings: Array<{ file: string; line: number; rule: string; snippet: string }> = [];

for (const root of ROOTS) {
  for (const file of walkTsFiles(root)) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((lineText, idx) => {
      for (const p of UNSAFE_PATTERNS) {
        p.regex.lastIndex = 0;
        if (p.regex.test(lineText)) {
          findings.push({
            file,
            line: idx + 1,
            rule: p.name,
            snippet: lineText.trim().slice(0, 120),
          });
        }
      }
    });
  }
}

if (findings.length > 0) {
  console.error('[check:sql] FAILED — unsafe raw SQL interpolation/concatenation found:');
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line} [${f.rule}] -> ${f.snippet}`);
  }
  process.exit(1);
}

console.log('[check:sql] PASSED — 0 unsafe raw SQL interpolations or concatenations found.');
