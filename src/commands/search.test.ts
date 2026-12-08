import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProgram } from '../program.js';
import { DT_DIR, DT_LNK, DT_REG, direntsOf, resolveInPreopen } from './rg-wasi-runner.js';
import { paginate, parseCount, renderSummary, renderText, runSearch, type Match, type SearchInput } from './search.js';

const M: Match[] = [
  { path: 'a.md', line: 2, column: 1, text: 'npm run check 是校验入口' },
  { path: 'b.md', line: 1, column: 1, text: 'npm run check 也出现在 b' },
  { path: 'c.test.md', line: 1, column: 1, text: 'npm run check 测试文件第一处' },
  { path: 'c.test.md', line: 2, column: 1, text: 'npm run check 测试文件第二处' },
  { path: 'd.ts', line: 1, column: 1, text: 'npm run check ts 文件' },
];

const FIXTURE = join(process.cwd(), 'src/commands/__fixtures__/search');

function baseInput(over: Partial<SearchInput> = {}): SearchInput {
  return {
    pattern: 'npm run check',
    root: FIXTURE,
    include: [],
    exclude: [],
    paths: [],
    fixedStrings: false,
    noIgnore: false,
    hidden: false,
    maxCount: null,
    limit: 200,
    offset: 0,
    out: null,
    filesOnly: false,
    ...over,
  };
}

describe('paginate', () => {
  it('窗口取排序后索引，truncated 按 offset + shown < total', () => {
    const p = paginate(M, 1, 0);
    expect(p.window).toHaveLength(1);
    expect(p.total).toBe(5);
    expect(p.shown).toBe(1);
    expect(p.truncated).toBe(true);
    expect(p.next_offset).toBe(1);
  });

  it('limit 0 时 shown 为 0、next_offset 为 0', () => {
    const p = paginate(M, 0, 0);
    expect(p.shown).toBe(0);
    expect(p.truncated).toBe(true);
    expect(p.next_offset).toBe(0);
  });

  it('limit 大于总数时不截断且 next_offset 为 null', () => {
    const p = paginate(M, 100, 0);
    expect(p.shown).toBe(5);
    expect(p.truncated).toBe(false);
    expect(p.next_offset).toBeNull();
  });

  it('offset 超过总数时窗口为空且不截断', () => {
    const p = paginate(M, 200, 100);
    expect(p.window).toHaveLength(0);
    expect(p.shown).toBe(0);
    expect(p.truncated).toBe(false);
    expect(p.next_offset).toBeNull();
  });
});

describe('renderSummary', () => {
  it('输出固定键序，next_offset 为 null 时显示 -', () => {
    const s = renderSummary({ matches: M, files: [], total: 5, shown: 5, truncated: false, next_offset: null });
    expect(s).toBe('# scs-search total=5 shown=5 truncated=false next_offset=-');
  });

  it('截断时输出纯数字', () => {
    const s = renderSummary({ matches: M.slice(0, 1), files: [], total: 5, shown: 1, truncated: true, next_offset: 1 });
    expect(s).toBe('# scs-search total=5 shown=1 truncated=true next_offset=1');
  });

  it('--out 时追加 out=', () => {
    const s = renderSummary({ matches: [], files: [], total: 5, shown: 0, truncated: false, next_offset: null, out: 'o.ndjson' });
    expect(s).toBe('# scs-search total=5 shown=0 truncated=false next_offset=- out=o.ndjson');
  });
});

describe('runSearch', () => {
  it('按 path、line、column 升序排序', async () => {
    const engine = { search: async () => [...M].reverse() };
    const r = await runSearch(baseInput(), { loadEngine: async () => engine });
    expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual(['a.md:2', 'b.md:1', 'c.test.md:1', 'c.test.md:2', 'd.ts:1']);
  });

  it('引擎加载失败时抛出可识别错误', async () => {
    await expect(
      runSearch(baseInput(), {
        loadEngine: async () => {
          throw new Error('wasm load failed');
        },
      }),
    ).rejects.toThrow('wasm load failed');
  });
});

describe('真实引擎（WASI ripgrep）', () => {
  it('fixture 命中 5 条，path 相对 root 且用 /，text 不带行尾换行', async () => {
    const r = await runSearch(baseInput());
    expect(r.total).toBe(5);
    expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual(['a.md:2', 'b.md:1', 'c.test.md:1', 'c.test.md:2', 'd.ts:1']);
    expect(r.matches.every((m) => !m.path.includes('\\'))).toBe(true);
    expect(r.matches.every((m) => !m.text.includes('\n'))).toBe(true);
    expect(r.matches.map((m) => m.path)).not.toContain('e.bin');
  });

  it('--path 指定多个文件时只搜这两个', async () => {
    const r = await runSearch(baseInput({ paths: ['a.md', 'b.md'] }));
    expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual(['a.md:2', 'b.md:1']);
  });

  it('--path 指向被 .gitignore 忽略的文件时能搜到', async () => {
    const r = await runSearch(baseInput({ paths: ['ignored/ignored.md'] }));
    expect(r.total).toBe(1);
    expect(r.matches[0]?.path).toBe('ignored/ignored.md');
  });

  it('--path 指向不存在的文件时抛错（由命令层转成 exit 2）', async () => {
    await expect(runSearch(baseInput({ paths: ['nope.md'] }))).rejects.toThrow();
  });

  it('只读：搜索前后 fixture 内容与 mtime 不变', async () => {
    const snapshot = () => {
      const out: Record<string, string> = {};
      const walk = (dir: string): void => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          const st = statSync(full);
          if (st.isDirectory()) {
            walk(full);
            continue;
          }
          const hash = createHash('sha256').update(readFileSync(full)).digest('hex');
          out[full] = `${hash}:${st.mtimeMs}`;
        }
      };
      walk(FIXTURE);
      return out;
    };
    const before = snapshot();
    await runSearch(baseInput());
    expect(snapshot()).toEqual(before);
  });
});

describe('scs search 文本输出', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  it('首行摘要 + 每行 path:line:text，命中时退出码 0', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE]);
    const lines = output().split('\n');
    expect(lines[0]).toBe('# scs-search total=5 shown=5 truncated=false next_offset=-');
    expect(lines.slice(1)).toEqual([
      'a.md:2:npm run check 是校验入口',
      'b.md:1:npm run check 也出现在 b',
      'c.test.md:1:npm run check 测试文件第一处',
      'c.test.md:2:npm run check 测试文件第二处',
      'd.ts:1:npm run check ts 文件',
    ]);
    expect(process.exitCode).toBe(0);
  });

  it('renderText 与 renderSummary 拼装一致', () => {
    const result = { matches: M, files: [], total: 5, shown: 5, truncated: false, next_offset: null };
    expect(renderText(result)).toHaveLength(6);
    expect(renderText(result)[0]).toBe(renderSummary(result));
  });

  it('--path 指向不存在的文件时退出码 2 且不输出命中行', async () => {
    const output = captureLog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--path', 'nope.md']);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error).toHaveBeenCalled();
  });

  it('同一 fixture 连续两次运行 stdout 逐字节相同', async () => {
    const first = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE]);
    const firstText = first();

    vi.restoreAllMocks();
    const second = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE]);
    const secondText = second();

    expect(firstText).not.toBe('');
    expect(secondText).toBe(firstText);
  });

  it.each(['abc', '-1', '1.5'])('--limit %s 退出码 2 且不输出摘要', async (raw) => {
    const output = captureLog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--limit', raw]);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error.mock.calls.flat().join(' ')).toContain('--limit');
  });

  it('--offset 非整数退出码 2 且不输出摘要', async () => {
    const output = captureLog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--offset', '-2']);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error.mock.calls.flat().join(' ')).toContain('--offset');
  });
});

describe('parseCount', () => {
  it('只接受 >= 0 的整数', () => {
    expect(parseCount('0')).toBe(0);
    expect(parseCount('200')).toBe(200);
    expect(parseCount('abc')).toBeNull();
    expect(parseCount('-1')).toBeNull();
    expect(parseCount('1.5')).toBeNull();
    expect(parseCount('')).toBeNull();
  });
});

describe('runner 的 dirent / preopen 沙箱', () => {
  it('direntsOf 按不跟随链接给 d_type', () => {
    const entries = direntsOf(FIXTURE);
    const typeOf = (name: string) => entries.find((e) => e.name === name)?.d_type;
    expect(typeOf('a.md')).toBe(DT_REG);
    expect(typeOf('ignored')).toBe(DT_DIR);

    const tmp = mkdtempSync(join(tmpdir(), 'scs-dirent-'));
    try {
      mkdirSync(join(tmp, 'real'));
      writeFileSync(join(tmp, 'plain.md'), 'x');
      symlinkSync(join(tmp, 'real'), join(tmp, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
      const stat = direntsOf(tmp);
      expect(stat.find((e) => e.name === 'link')?.d_type).toBe(DT_LNK);
      expect(stat.find((e) => e.name === 'plain.md')?.d_type).toBe(DT_REG);
      expect(stat.find((e) => e.name === 'real')?.d_type).toBe(DT_DIR);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('resolveInPreopen 只放行 preopen 内的路径', () => {
    expect(resolveInPreopen(FIXTURE, '.')).toBe(FIXTURE);
    expect(resolveInPreopen(FIXTURE, './a.md')).toBe(join(FIXTURE, 'a.md'));
    expect(resolveInPreopen(FIXTURE, 'ignored/ignored.md')).toBe(join(FIXTURE, 'ignored/ignored.md'));
    // WASI 里的 /sub 仍是 preopen 内的相对路径
    expect(resolveInPreopen(FIXTURE, '/a.md')).toBe(join(FIXTURE, 'a.md'));
    expect(resolveInPreopen(FIXTURE, '../x')).toBeNull();
    expect(resolveInPreopen(FIXTURE, 'ignored/../../x')).toBeNull();
    if (process.platform === 'win32') expect(resolveInPreopen(FIXTURE, 'D:/Windows')).toBeNull();
  });
});
