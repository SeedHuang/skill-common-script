import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, checkTree, initConfig, migrateDocs, newDoc } from './doc.js';

function repo(): string {
  const root = mkdtempSync(join(tmpdir(), 'scs-doc-'));
  for (const d of ['docs/prd', 'docs/handoffs', 'docs/research']) mkdirSync(join(root, d), { recursive: true });
  return root;
}

describe('scs doc', () => {
  it('init 生成默认配置', () => {
    const root = repo();
    const r = initConfig(root, false);
    expect(r.code).toBe(0);
    const file = join(root, 'doc-placement.json');
    expect(existsSync(file)).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8')).rules.length).toBe(DEFAULT_CONFIG.rules.length);
  });

  it('new 按 dir-index 建目录 + index.md', () => {
    const root = repo();
    const r = newDoc({ root, config: DEFAULT_CONFIG, dir: 'docs/prd', topic: 'my-topic' });
    expect(r.code).toBe(0);
    const rel = (r.result as { path: string }).path;
    expect(rel).toMatch(/^docs\/prd\/\d{14}-my-topic\/index\.md$/);
    expect(existsSync(join(root, rel))).toBe(true);
  });

  it('tree 抓出缺 index 的目录', () => {
    const root = repo();
    mkdirSync(join(root, 'docs/prd/20260101000000-no-index'), { recursive: true });
    const findings = checkTree('docs/prd', root, DEFAULT_CONFIG);
    expect(findings.some((f) => f.kind === 'dir-missing-file')).toBe(true);
  });

  it('migrate 把单文件 PRD 转成目录 + index.md', () => {
    const root = repo();
    writeFileSync(join(root, 'docs/prd/20260101000000-old.md'), '# old\n', 'utf8');
    const r = migrateDocs({ root, config: DEFAULT_CONFIG, dirs: ['docs/prd'], apply: true });
    expect(r.code).toBe(0);
    expect(existsSync(join(root, 'docs/prd/20260101000000-old/index.md'))).toBe(true);
  });

  it('new 拒绝中文主题名', () => {
    const root = repo();
    const r = newDoc({ root, config: DEFAULT_CONFIG, dir: 'docs/prd', topic: '中文' });
    expect(r.code).toBe(2);
  });
});
