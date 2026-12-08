import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURE = join(process.cwd(), 'src/commands/__fixtures__/search');

describe('search fixture', () => {
  it('顶层 5 个文件 + 2 个子目录 + 1 个 gitignore', () => {
    const names = readdirSync(FIXTURE).sort();
    expect(names).toEqual(['.gitignore', '.hidden', 'a.md', 'b.md', 'c.test.md', 'd.ts', 'e.bin', 'ignored']);
  });

  it('e.bin 第 0 字节是 NUL', () => {
    const buf = readFileSync(join(FIXTURE, 'e.bin'));
    expect(buf[0]).toBe(0x00);
    expect(buf.toString('utf8')).toContain('npm run check');
  });

  it('a.md 有 3 行且第 2 行含 pattern', () => {
    const lines = readFileSync(join(FIXTURE, 'a.md'), 'utf8').split('\n');
    expect(lines[0]).toBe('# 标题');
    expect(lines[1]).toBe('npm run check 是校验入口');
    expect(statSync(join(FIXTURE, 'a.md')).isFile()).toBe(true);
  });
});
