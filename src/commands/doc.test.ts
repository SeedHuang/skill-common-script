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

  it('migrate 回写 .json 里的旧路径', () => {
    const root = repo();
    writeFileSync(join(root, 'docs/prd/20260101000000-old.md'), '# old\n', 'utf8');
    writeFileSync(join(root, 'refs.json'), '{"p":"docs/prd/20260101000000-old.md"}\n', 'utf8');
    const r = migrateDocs({ root, config: DEFAULT_CONFIG, dirs: ['docs/prd'], apply: true });
    expect(r.code).toBe(0);
    expect(readFileSync(join(root, 'refs.json'), 'utf8')).toContain('docs/prd/20260101000000-old/index.md');
  });

  it('migrate 把中文文件名列为需人工起名', () => {
    const root = repo();
    writeFileSync(join(root, 'docs/prd/中文主题.md'), '# x\n', 'utf8');
    const r = migrateDocs({ root, config: DEFAULT_CONFIG, dirs: ['docs/prd'], apply: false });
    expect(r.code).toBe(0);
    const result = r.result as { tasks: unknown[]; skipped: { why: string }[] };
    expect(result.tasks.length).toBe(0);
    expect(result.skipped.some((s) => s.why.includes('需人工起名'))).toBe(true);
  });

  it('tree 抓出日期格式戳的 prd 目录', () => {
    const root = repo();
    mkdirSync(join(root, 'docs/prd/2026-12-05-x'), { recursive: true });
    writeFileSync(join(root, 'docs/prd/2026-12-05-x/index.md'), '# x\n', 'utf8');
    const findings = checkTree('docs/prd', root, DEFAULT_CONFIG);
    expect(findings.some((f) => f.kind === 'dir-stamp')).toBe(true);
  });

  it('migrate file 布局遇同名文件转 skipped', () => {
    const root = repo();
    writeFileSync(join(root, 'docs/handoffs/loose.md'), '# h\n', 'utf8');
    writeFileSync(join(root, 'docs/prd/loose.md'), '# p\n', 'utf8');
    const r = migrateDocs({ root, config: DEFAULT_CONFIG, dirs: ['docs/handoffs'], apply: false });
    const result = r.result as { tasks: unknown[]; skipped: { rel: string; why: string }[] };
    expect(result.tasks.length).toBe(0);
    expect(result.skipped.some((s) => s.rel === 'docs/handoffs/loose.md' && s.why.includes('同名文件'))).toBe(true);
  });

  it('new 的模板不存在时报错', () => {
    const root = repo();
    const r = newDoc({ root, config: DEFAULT_CONFIG, dir: 'docs/prd', topic: 'my-topic', template: 'nope.md' });
    expect(r.code).toBe(2);
    expect(r.err[0]).toContain('模板不存在');
  });

  it('tree 校验指定的具体 PRD 目录', () => {
    const root = repo();
    mkdirSync(join(root, 'docs/prd/2026-12-05-bad'), { recursive: true });
    writeFileSync(join(root, 'docs/prd/2026-12-05-bad/index.md'), '# b\n', 'utf8');
    expect(checkTree('docs/prd/2026-12-05-bad', root, DEFAULT_CONFIG).some((f) => f.kind === 'dir-stamp')).toBe(true);

    mkdirSync(join(root, 'docs/prd/20260101000000-no-index'), { recursive: true });
    expect(checkTree('docs/prd/20260101000000-no-index', root, DEFAULT_CONFIG).some((f) => f.kind === 'dir-missing-file')).toBe(true);
  });

  it('migrate 不再把带戳子目录扩张成父目录', () => {
    const root = repo();
    mkdirSync(join(root, 'docs/prd/20260101000000-one'), { recursive: true });
    writeFileSync(join(root, 'docs/prd/20260101000000-one/index.md'), '# one\n', 'utf8');
    writeFileSync(join(root, 'docs/prd/loose.md'), '# loose\n', 'utf8');
    const r = migrateDocs({ root, config: DEFAULT_CONFIG, dirs: ['docs/prd/20260101000000-one'], apply: false });
    const result = r.result as { tasks: unknown[]; skipped: { why: string }[] };
    expect(result.tasks.length).toBe(0);
    expect(result.skipped.some((s) => s.why.includes('已是带戳目录'))).toBe(true);
  });
});
