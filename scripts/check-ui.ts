import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'ui-check-allowlist.json');
const TARGET_DIRS = [
  path.join(ROOT, 'src', 'roles'),
  path.join(ROOT, 'src', 'shared'),
  path.join(ROOT, 'src', 'admin'),
];

interface AllowEntry {
  reason: string;
}

function walkTsx(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsx(full));
    else if (/\.tsx$/.test(entry.name)) out.push(full);
  }
  return out;
}

const RAW_TAG_RE = /<(input|select|textarea|button|dialog)\b/g;
const INLINE_STYLE_RE = /style=\{\{([^}]+)\}\}/g;
const FORBIDDEN_STYLE_PROP_RE = /\b(padding|paddingTop|paddingBottom|paddingLeft|paddingRight|margin|marginTop|marginBottom|marginLeft|marginRight|border|borderColor|width|minWidth|maxWidth|color|background|backgroundColor)\s*:/;

function main() {
  const allowlist: Record<string, AllowEntry> = fs.existsSync(ALLOWLIST_PATH)
    ? JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'))
    : {};

  for (const [k, v] of Object.entries(allowlist)) {
    if (!v?.reason || !v.reason.trim()) {
      console.error(`[check:ui] Allowlist entry "${k}" is missing a reason.`);
      process.exit(1);
    }
  }

  const files = TARGET_DIRS.flatMap(walkTsx);
  let totalViolations = 0;
  const unallowlisted: Array<{ file: string; rawTags: number; inlineStyles: number }> = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    const rawTags = (src.match(RAW_TAG_RE) || []).length;
    let inlineStyles = 0;
    let m: RegExpExecArray | null;
    INLINE_STYLE_RE.lastIndex = 0;
    while ((m = INLINE_STYLE_RE.exec(src)) !== null) {
      if (FORBIDDEN_STYLE_PROP_RE.test(m[1])) {
        inlineStyles += 1;
      }
    }
    const count = rawTags + inlineStyles;
    totalViolations += count;
    if (count > 0 && !allowlist[rel]) {
      unallowlisted.push({ file: rel, rawTags, inlineStyles });
    }
  }

  if (unallowlisted.length > 0) {
    console.error(`[check:ui] FAILED — ${unallowlisted.length} file(s) have raw form elements or disallowed inline styles (${totalViolations} total occurrences):`);
    for (const v of unallowlisted.slice(0, 30)) {
      console.error(`  ${v.file}: ${v.rawTags} raw tag(s), ${v.inlineStyles} inline style(s)`);
    }
    if (unallowlisted.length > 30) {
      console.error(`  ... and ${unallowlisted.length - 30} more files`);
    }
    process.exit(1);
  }

  console.log(`[check:ui] PASSED — scanned ${files.length} files (${totalViolations} allowlisted occurrences).`);
}

main();
