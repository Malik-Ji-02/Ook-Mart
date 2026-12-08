import fs from 'fs';
import path from 'path';
import type { FullConfig } from '@playwright/test';

export default async function globalSetup(_config: FullConfig) {
  const repoRoot = path.resolve(process.cwd());
  const fixturePath = path.resolve(repoRoot, 'tests/fixtures/wemart.test.sqlite');
  const targetPath = process.env.SQLITE_PATH;

  if (!targetPath) {
    throw new Error('Playwright globalSetup: SQLITE_PATH must be set before launching tests.');
  }

  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget === repoRoot || resolvedTarget.startsWith(repoRoot + path.sep)) {
    throw new Error(`Unsafe SQLITE_PATH inside repo: ${resolvedTarget}`);
  }

  if (!fs.existsSync(resolvedTarget)) {
    fs.copyFileSync(fixturePath, resolvedTarget);
  }

  return async () => {
    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${resolvedTarget}${suffix}`;
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {}
      }
    }
  };
}
