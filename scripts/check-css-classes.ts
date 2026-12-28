import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'css-class-allowlist.json');

interface AllowlistEntry {
  reason: string;
}

function walkFiles(dir: string, extRe: RegExp): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, extRe));
    } else if (extRe.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function collectCssClasses(cssFiles: string[]): Set<string> {
  const classes = new Set<string>();
  const classRe = /\.([A-Za-z_-][A-Za-z0-9_-]*)/g;
  for (const file of cssFiles) {
    const raw = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let m: RegExpExecArray | null;
    while ((m = classRe.exec(raw)) !== null) {
      classes.add(m[1]);
    }
  }
  return classes;
}

function extractStaticClasses(tsx: string): Array<{ cls: string; line: number }> {
  const found: Array<{ cls: string; line: number }> = [];
  const lines = tsx.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // Match className="..."
    const strRe = /\bclassName\s*=\s*["']([^"']+)["']/g;
    let m: RegExpExecArray | null;
    while ((m = strRe.exec(line)) !== null) {
      for (const token of m[1].trim().split(/\s+/)) {
        if (token) found.push({ cls: token, line: i + 1 });
      }
    }
    // Match className={`...`} (ignoring ${...} dynamic expressions)
    const tplRe = /\bclassName\s*=\s*\{`([^`]+)`\}/g;
    while ((m = tplRe.exec(line)) !== null) {
      const cleaned = m[1].replace(/\$\{[^}]*\}/g, ' ');
      for (const token of cleaned.trim().split(/\s+/)) {
        if (token && /^[A-Za-z_-][A-Za-z0-9_-]*$/.test(token)) {
          found.push({ cls: token, line: i + 1 });
        }
      }
    }
  }
  return found;
}

function main() {
  const allowlist: Record<string, AllowlistEntry> = fs.existsSync(ALLOWLIST_PATH)
    ? JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'))
    : {};

  for (const [k, v] of Object.entries(allowlist)) {
    if (!v?.reason || !v.reason.trim()) {
      console.error(`[check:css-classes] Allowlist entry "${k}" is missing a reason.`);
      process.exit(1);
    }
  }

  const cssFiles = walkFiles(SRC_DIR, /\.css$/);
  const definedClasses = collectCssClasses(cssFiles);
  const tsxFiles = walkFiles(SRC_DIR, /\.tsx$/);

  const missing: Array<{ file: string; line: number; cls: string }> = [];
  for (const file of tsxFiles) {
    const rel = path.relative(ROOT, file);
    const content = fs.readFileSync(file, 'utf8');
    for (const item of extractStaticClasses(content)) {
      if (!definedClasses.has(item.cls) && !allowlist[item.cls]) {
        missing.push({ file: rel, line: item.line, cls: item.cls });
      }
    }
  }

  if (missing.length > 0) {
    console.error(`[check:css-classes] FAILED — ${missing.length} JSX className(s) have no CSS rule:`);
    const unique = new Map<string, string[]>();
    for (const m of missing) {
      const locs = unique.get(m.cls) ?? [];
      locs.push(`${m.file}:${m.line}`);
      unique.set(m.cls, locs);
    }
    for (const [cls, locs] of unique.entries()) {
      console.error(`  .${cls} -> ${locs.slice(0, 4).join(', ')}${locs.length > 4 ? ` (+${locs.length - 4} more)` : ''}`);
    }
    process.exit(1);
  }

  console.log(`[check:css-classes] PASSED — scanned ${tsxFiles.length} TSX files against ${definedClasses.size} CSS classes.`);
}

main();
