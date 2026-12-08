import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProgram } from '../program.js';
import { DT_DIRECTORY, DT_REGULAR_FILE, DT_SYMBOLIC_LINK, direntsOf, resolveInPreopen } from './rg-wasi-runner.js';
import { jsonEnvelope } from './json-envelope.js';
import { paginate, parseCount, renderSummary, renderText, runSearch, toEnvelope, type Match, type SearchInput } from './search.js';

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

  it('limit 0 时 shown 为 0、next_offset 回落到当前 offset', () => {
    const p = paginate(M, 0, 0);
    expect(p.shown).toBe(0);
    expect(p.truncated).toBe(true);
    expect(p.next_offset).toBe(0);

    // 不消费窗口：翻页指针不能倒退到 0
    const shifted = paginate(M, 0, 3);
    expect(shifted.window).toHaveLength(0);
    expect(shifted.shown).toBe(0);
    expect(shifted.truncated).toBe(true);
    expect(shifted.next_offset).toBe(3);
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

  it('--root 不存在时退出码 2，文案指向根目录而不是引擎 ENOENT', async () => {
    const output = captureLog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const missing = join(tmpdir(), 'scs-no-such-root-scs-search');
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', missing]);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error.mock.calls.flat().join(' ')).toContain('根目录不存在或不可读');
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

describe('分页与摘要的 CLI 语义', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  async function run(args: string[]): Promise<string[]> {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, ...args]);
    return output().split('\n');
  }

  it('--limit 1 时首行 truncated=true next_offset=1，只输出一条命中', async () => {
    const lines = await run(['--limit', '1']);
    expect(lines[0]).toBe('# scs-search total=5 shown=1 truncated=true next_offset=1');
    expect(lines.slice(1)).toEqual(['a.md:2:npm run check 是校验入口']);
    expect(process.exitCode).toBe(0);
  });

  it('--limit 0 且 total>0 时 shown=0、truncated=true、next_offset=0，退出码 0', async () => {
    const lines = await run(['--limit', '0']);
    expect(lines[0]).toBe('# scs-search total=5 shown=0 truncated=true next_offset=0');
    expect(lines.slice(1)).toEqual([]);
    expect(process.exitCode).toBe(0);
  });

  it('--limit 0 --offset 3 时 next_offset 回落到 3，不倒退到 0', async () => {
    const lines = await run(['--limit', '0', '--offset', '3']);
    expect(lines[0]).toBe('# scs-search total=5 shown=0 truncated=true next_offset=3');
    expect(lines.slice(1)).toEqual([]);
    expect(process.exitCode).toBe(0);
  });

  it('--limit 大于总数时不截断且 next_offset 为 -', async () => {
    const lines = await run(['--limit', '100']);
    expect(lines[0]).toBe('# scs-search total=5 shown=5 truncated=false next_offset=-');
    expect(lines.slice(1)).toHaveLength(5);
    expect(process.exitCode).toBe(0);
  });

  it('--offset 超过总数时窗口为空、next_offset 为 -，退出码按 total>0 判 0', async () => {
    const lines = await run(['--offset', '100']);
    expect(lines[0]).toBe('# scs-search total=5 shown=0 truncated=false next_offset=-');
    expect(lines.slice(1)).toEqual([]);
    expect(process.exitCode).toBe(0);
  });

  it('--offset 1 --limit 1 取排序后第二条', async () => {
    const lines = await run(['--offset', '1', '--limit', '1']);
    expect(lines[0]).toBe('# scs-search total=5 shown=1 truncated=true next_offset=2');
    expect(lines.slice(1)).toEqual(['b.md:1:npm run check 也出现在 b']);
  });

  it('三页拼接不重不漏', async () => {
    const pages: string[][] = [];
    for (const offset of ['0', '2', '4']) {
      const lines = await run(['--offset', offset, '--limit', '2']);
      pages.push(lines.slice(1));
      vi.restoreAllMocks();
      process.exitCode = undefined;
    }
    expect(pages.flat()).toEqual([
      'a.md:2:npm run check 是校验入口',
      'b.md:1:npm run check 也出现在 b',
      'c.test.md:1:npm run check 测试文件第一处',
      'c.test.md:2:npm run check 测试文件第二处',
      'd.ts:1:npm run check ts 文件',
    ]);
  });

  it('--json 下 --limit 0：matches 为空、next_offset 为 0', async () => {
    const output = captureLog();
    await createProgram().parseAsync([
      'node',
      'scs',
      'search',
      'npm run check',
      '--root',
      FIXTURE,
      '--limit',
      '0',
      '--json',
    ]);
    const env = JSON.parse(output());
    expect(env.data.total).toBe(5);
    expect(env.data.shown).toBe(0);
    expect(env.data.truncated).toBe(true);
    expect(env.data.next_offset).toBe(0);
    expect(env.data.matches).toEqual([]);
    expect(process.exitCode).toBe(0);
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

describe('toEnvelope', () => {
  it('有命中时 code 为 OK，data 六字段齐', () => {
    const r = { matches: M, files: [{ path: 'a.md', count: 1 }], total: 5, shown: 5, truncated: false, next_offset: null };
    const j = JSON.parse(toEnvelope(r));
    expect(j.ok).toBe(true);
    expect(j.code).toBe('OK');
    expect(Object.keys(j.data).sort()).toEqual(['files', 'matches', 'next_offset', 'shown', 'total', 'truncated']);
  });

  it('零命中时 code 为 NO_MATCH', () => {
    const r = { matches: [], files: [], total: 0, shown: 0, truncated: false, next_offset: null };
    expect(JSON.parse(toEnvelope(r)).code).toBe('NO_MATCH');
  });

  it('成功路径与失败路径同形：序列化交给 jsonEnvelope（2 空格缩进）', () => {
    const r = { matches: M, files: [], total: 5, shown: 5, truncated: false, next_offset: null };
    const text = toEnvelope(r);
    expect(text).toBe(jsonEnvelope(0, r));
    expect(text.startsWith('{\n  "ok": true')).toBe(true);
    expect(JSON.parse(text).warnings).toEqual([]);
  });
});

describe('scs search --json', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  function captureError(): () => string {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => error.mock.calls.flat().join(' ');
  }

  it('stdout 只有一个可 parse 的 JSON 文档，code 为 OK 且 data 六字段齐', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--json']);
    const env = JSON.parse(output());
    expect(env.ok).toBe(true);
    expect(env.code).toBe('OK');
    expect(env.warnings).toEqual([]);
    expect(Object.keys(env.data).sort()).toEqual(['files', 'matches', 'next_offset', 'shown', 'total', 'truncated']);
    expect(env.data.total).toBe(5);
    expect(env.data.shown).toBe(5);
    expect(env.data.truncated).toBe(false);
    expect(env.data.next_offset).toBeNull();
    expect(env.data.matches.map((m: Match) => `${m.path}:${m.line}`)).toEqual([
      'a.md:2',
      'b.md:1',
      'c.test.md:1',
      'c.test.md:2',
      'd.ts:1',
    ]);
    expect(env.data.files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 2 },
      { path: 'd.ts', count: 1 },
    ]);
    expect(process.exitCode).toBe(0);
  });

  it('零命中时 code 为 NO_MATCH、data.total 为 0、退出码 1', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'zzz-不会命中', '--root', FIXTURE, '--json']);
    const env = JSON.parse(output());
    expect(env.ok).toBe(true);
    expect(env.code).toBe('NO_MATCH');
    expect(env.data.total).toBe(0);
    expect(env.data.matches).toEqual([]);
    expect(process.exitCode).toBe(1);
  });

  it('非法正则时退出码 2 且 code 为 USAGE（不是 NO_MATCH）', async () => {
    const output = captureLog();
    captureError();
    await createProgram().parseAsync(['node', 'scs', 'search', '(', '--root', FIXTURE, '--json']);
    const env = JSON.parse(output());
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(process.exitCode).toBe(2);
  });

  it('--limit 非法时不输出 ok:true 信封', async () => {
    const output = captureLog();
    captureError();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--limit', 'abc', '--json']);
    const env = JSON.parse(output());
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(process.exitCode).toBe(2);
  });
});

describe('--include / --exclude / --fixed-strings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it('--include "*.md" 只保留 md 文件，命中 4 条', async () => {
    const r = await runSearch(baseInput({ include: ['*.md'] }));
    expect(r.total).toBe(4);
    expect(r.matches.map((m) => m.path)).toEqual(['a.md', 'b.md', 'c.test.md', 'c.test.md']);
  });

  it('--exclude "*.test.md" 排除测试文件，命中 3 条', async () => {
    const r = await runSearch(baseInput({ exclude: ['*.test.md'] }));
    expect(r.total).toBe(3);
    expect(r.matches.map((m) => m.path)).not.toContain('c.test.md');
  });

  it('a.b 默认按正则命中 2 条，--fixed-strings 时按字面量命中 1 条', async () => {
    const regex = await runSearch(baseInput({ pattern: 'a.b' }));
    expect(regex.total).toBe(2);

    const literal = await runSearch(baseInput({ pattern: 'a.b', fixedStrings: true }));
    expect(literal.total).toBe(1);
    expect(literal.matches[0]?.text).toBe('a.b 字面量');
  });

  it('CLI 上 --include / --exclude 已接线', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const output = () => log.mock.calls.map((call) => call.join(' ')).join('\n');

    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--include', '*.md']);
    expect(output().split('\n')[0]).toBe('# scs-search total=4 shown=4 truncated=false next_offset=-');

    log.mockClear();
    process.exitCode = undefined;
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, '--exclude', '*.test.md']);
    expect(output().split('\n')[0]).toBe('# scs-search total=3 shown=3 truncated=false next_offset=-');
  });

  it('CLI 上 --fixed-strings 已接线', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await createProgram().parseAsync(['node', 'scs', 'search', 'a.b', '--root', FIXTURE, '--fixed-strings']);
    const lines = log.mock.calls.map((call) => call.join(' ')).join('\n').split('\n');
    expect(lines[0]).toBe('# scs-search total=1 shown=1 truncated=false next_offset=-');
    expect(lines[1]).toBe('a.md:3:a.b 字面量');
  });
});

describe('runSearch 的 filesOnly 与 maxCount', () => {
  it('max-count 在排序与分页之前按文件裁剪，c.test.md 只剩 :1', async () => {
    const engine = { search: async () => M };
    const r = await runSearch(baseInput({ maxCount: 1 }), { loadEngine: async () => engine });
    expect(r.total).toBe(4);
    expect(r.matches.filter((m) => m.path === 'c.test.md')).toHaveLength(1);
    expect(r.matches.find((m) => m.path === 'c.test.md')?.line).toBe(1);
    expect(r.files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 1 },
      { path: 'd.ts', count: 1 },
    ]);
  });

  it('filesOnly 时 total 是文件数、matches 为空、files 取窗口', async () => {
    const engine = { search: async () => M };
    const r = await runSearch(baseInput({ filesOnly: true }), { loadEngine: async () => engine });
    expect(r.matches).toEqual([]);
    expect(r.total).toBe(4);
    expect(r.shown).toBe(4);
    expect(r.truncated).toBe(false);
    expect(r.next_offset).toBeNull();
    expect(r.files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 2 },
      { path: 'd.ts', count: 1 },
    ]);
  });
  it('noIgnore / hidden / maxCount 原样传给引擎', async () => {
    const seen: SearchInput[] = [];
    const engine = {
      search: async (input: SearchInput) => {
        seen.push(input);
        return M;
      },
    };
    await runSearch(baseInput({ noIgnore: true, hidden: true, maxCount: 2 }), { loadEngine: async () => engine });
    expect(seen[0]?.noIgnore).toBe(true);
    expect(seen[0]?.hidden).toBe(true);
    expect(seen[0]?.maxCount).toBe(2);
  });
});

describe('--out NDJSON', () => {
  let tmp = '';
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'scs-out-'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
    rmSync(tmp, { recursive: true, force: true });
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  function captureError(): () => string {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => error.mock.calls.flat().join(' ');
  }

  const run = async (args: string[]): Promise<void> => {
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, ...args]);
  };

  const readLines = (file: string): string[] =>
    readFileSync(file, 'utf8').split('\n').filter((line) => line !== '');

  it('文件写全量 NDJSON（5 行），data 归零并回显 out，退出码 0', async () => {
    const output = captureLog();
    const target = join(tmp, 'o.ndjson');
    await run(['--out', target, '--json']);
    const env = JSON.parse(output());
    const rows = readLines(target).map((line) => JSON.parse(line));
    expect(rows).toHaveLength(5);
    expect(rows).toEqual(M);
    expect(env.data.total).toBe(5);
    expect(env.data.matches).toEqual([]);
    expect(env.data.files).toEqual([]);
    expect(env.data.shown).toBe(0);
    expect(env.data.truncated).toBe(false);
    expect(env.data.next_offset).toBeNull();
    expect(env.data.out).toBe(target);
    expect(process.exitCode).toBe(0);
    // 暂存文件（随机名 .o.ndjson.<uuid>.ndjson.tmp）必须已改名，不留残渣
    expect(readdirSync(tmp)).toEqual(['o.ndjson']);
  });

  it('文本模式只回一行摘要，并追加 out=', async () => {
    const output = captureLog();
    const target = join(tmp, 'o.ndjson');
    await run(['--out', target]);
    expect(output().split('\n')).toEqual([
      `# scs-search total=5 shown=0 truncated=false next_offset=- out=${target}`,
    ]);
    expect(readLines(target)).toHaveLength(5);
    expect(process.exitCode).toBe(0);
  });

  it('相对路径相对调用方 cwd 解析，而不是相对 --root', async () => {
    const output = captureLog();
    const cwd = process.cwd();
    process.chdir(tmp);
    try {
      await run(['--out', 'o.ndjson', '--json']);
    } finally {
      process.chdir(cwd);
    }
    const target = join(tmp, 'o.ndjson');
    expect(existsSync(target)).toBe(true);
    expect(readLines(target)).toHaveLength(5);
    expect(JSON.parse(output()).data.out).toBe(target);
    expect(existsSync(join(FIXTURE, 'o.ndjson'))).toBe(false);
  });

  it('--limit 1 时文件仍写全量', async () => {
    captureLog();
    const target = join(tmp, 'o.ndjson');
    await run(['--out', target, '--limit', '1', '--json']);
    expect(readLines(target)).toHaveLength(5);
    expect(process.exitCode).toBe(0);
  });

  it('目录不存在时退出码 2，且不留半成品文件', async () => {
    const output = captureLog();
    const target = join(tmp, 'no-such-dir', 'o.ndjson');
    await run(['--out', target, '--json']);
    expect(process.exitCode).toBe(2);
    expect(existsSync(join(tmp, 'no-such-dir'))).toBe(false);
    const env = JSON.parse(output());
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(env.errors[0].message).toContain('--out');
  });

  it('父路径是文件时退出码 2，且不覆盖该文件', async () => {
    captureLog();
    captureError();
    const blocker = join(tmp, 'blocker');
    writeFileSync(blocker, 'keep');
    await run(['--out', join(blocker, 'o.ndjson')]);
    expect(process.exitCode).toBe(2);
    expect(readFileSync(blocker, 'utf8')).toBe('keep');
  });

  it('目标落在 --root 之内时退出码 2，且不写任何文件', async () => {
    const output = captureLog();
    const root = join(tmp, 'root');
    mkdirSync(root);
    writeFileSync(join(root, 'a.md'), 'npm run check 根内\n');
    const target = join(root, 'o.ndjson');
    await createProgram().parseAsync([
      'node',
      'scs',
      'search',
      'npm run check',
      '--root',
      root,
      '--out',
      target,
      '--json',
    ]);
    expect(process.exitCode).toBe(2);
    expect(existsSync(target)).toBe(false);
    const env = JSON.parse(output());
    expect(env.code).toBe('USAGE');
    expect(env.errors[0].message).toContain('--out');
  });

  it('目标已存在时退出码 2，且不覆盖原内容', async () => {
    const output = captureLog();
    const target = join(tmp, 'o.ndjson');
    writeFileSync(target, 'keep\n');
    await run(['--out', target, '--json']);
    expect(process.exitCode).toBe(2);
    expect(readFileSync(target, 'utf8')).toBe('keep\n');
    const env = JSON.parse(output());
    expect(env.code).toBe('USAGE');
    expect(env.errors[0].message).toContain('不覆盖');
  });

  it('--json 不给时错误走 stderr，stdout 为空', async () => {
    const output = captureLog();
    const error = captureError();
    await run(['--out', join(tmp, 'nope', 'o.ndjson')]);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error()).toContain('--out');
  });
});

describe('--files-only', () => {
  let tmp = '';
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'scs-files-only-'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
    rmSync(tmp, { recursive: true, force: true });
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  function captureError(): () => string {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => error.mock.calls.flat().join(' ');
  }

  const run = async (args: string[]): Promise<void> => {
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, ...args]);
  };

  it('files 为 path/count、total 为文件数 4、matches 为空', async () => {
    const output = captureLog();
    await run(['--files-only', '--json']);
    const env = JSON.parse(output());
    expect(env.code).toBe('OK');
    expect(env.data.matches).toEqual([]);
    expect(env.data.total).toBe(4);
    expect(env.data.shown).toBe(4);
    expect(env.data.truncated).toBe(false);
    expect(env.data.next_offset).toBeNull();
    expect(env.data.files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 2 },
      { path: 'd.ts', count: 1 },
    ]);
    expect(process.exitCode).toBe(0);
  });

  it('--limit 1 时 shown 是窗口内文件数 1、truncated 与 next_offset 按文件数算', async () => {
    const output = captureLog();
    await run(['--files-only', '--limit', '1', '--json']);
    const env = JSON.parse(output());
    expect(env.data.total).toBe(4);
    expect(env.data.shown).toBe(1);
    expect(env.data.truncated).toBe(true);
    expect(env.data.next_offset).toBe(1);
    expect(env.data.files).toHaveLength(1);
    expect(process.exitCode).toBe(0);
  });

  it('零命中时 files 为空、total 0、退出码 1', async () => {
    const output = captureLog();
    await createProgram().parseAsync([
      'node',
      'scs',
      'search',
      'zzz-not-exist',
      '--root',
      FIXTURE,
      '--files-only',
      '--json',
    ]);
    const env = JSON.parse(output());
    expect(env.code).toBe('NO_MATCH');
    expect(env.data.files).toEqual([]);
    expect(env.data.total).toBe(0);
    expect(process.exitCode).toBe(1);
  });

  it('不与 --json 同用时退出码 2，stdout 不出现 path\\tcount 形态的行', async () => {
    const output = captureLog();
    const error = captureError();
    await run(['--files-only']);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(output()).not.toMatch(/\t/);
    expect(error()).toContain('--files-only');
  });

  it('count 取 --max-count 裁剪后的条数', async () => {
    const output = captureLog();
    await run(['--files-only', '--max-count', '1', '--json']);
    const env = JSON.parse(output());
    expect(env.data.total).toBe(4);
    expect(env.data.files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 1 },
      { path: 'd.ts', count: 1 },
    ]);
    expect(process.exitCode).toBe(0);
  });

  it('与 --out 同给时按 --out 执行：files 为空、文件 5 行、退出码 0', async () => {
    const output = captureLog();
    const target = join(tmp, 'o.ndjson');
    await run(['--files-only', '--out', target, '--json']);
    const env = JSON.parse(output());
    expect(env.data.files).toEqual([]);
    expect(env.data.matches).toEqual([]);
    expect(env.data.shown).toBe(0);
    expect(env.data.truncated).toBe(false);
    expect(env.data.next_offset).toBeNull();
    expect(env.data.out).toBe(target);
    expect(readFileSync(target, 'utf8').split('\n').filter((line) => line !== '')).toHaveLength(5);
    expect(process.exitCode).toBe(0);
  });

  it('--out 不带 --json 时不再因 --files-only 报错，按 --out 成功', async () => {
    const output = captureLog();
    const target = join(tmp, 'o.ndjson');
    await run(['--files-only', '--out', target]);
    expect(output().split('\n')).toEqual([
      `# scs-search total=5 shown=0 truncated=false next_offset=- out=${target}`,
    ]);
    expect(readFileSync(target, 'utf8').split('\n').filter((line) => line !== '')).toHaveLength(5);
    expect(process.exitCode).toBe(0);
  });
});

describe('--no-ignore / --hidden（fixture 计数）', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  async function envelope(args: string[]): Promise<{ data: { total: number; matches: Match[]; files: { path: string; count: number }[] } }> {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, ...args, '--json']);
    return JSON.parse(output());
  }

  it('默认不搜 ignored/ 与 .hidden/', async () => {
    const env = await envelope([]);
    const paths = env.data.matches.map((m) => m.path);
    expect(env.data.total).toBe(5);
    expect(paths).not.toContain('ignored/ignored.md');
    expect(paths).not.toContain('.hidden/hidden.md');
  });

  it('--no-ignore 时多出 ignored/ignored.md:1，total 6', async () => {
    const env = await envelope(['--no-ignore']);
    expect(env.data.total).toBe(6);
    expect(env.data.matches.map((m) => `${m.path}:${m.line}`)).toContain('ignored/ignored.md:1');
  });

  it('--hidden 时多出 .hidden/hidden.md:1，total 6', async () => {
    const env = await envelope(['--hidden']);
    expect(env.data.total).toBe(6);
    expect(env.data.matches.map((m) => `${m.path}:${m.line}`)).toContain('.hidden/hidden.md:1');
  });

  it('--no-ignore --hidden 时 total 7，且不出现 e.bin', async () => {
    const env = await envelope(['--no-ignore', '--hidden']);
    expect(env.data.total).toBe(7);
    expect(env.data.matches.map((m) => m.path)).not.toContain('e.bin');
  });

  it('--files-only --no-ignore --hidden 时 files 为 6 项且不含 e.bin', async () => {
    const env = await envelope(['--files-only', '--no-ignore', '--hidden']);
    expect(env.data.total).toBe(6);
    expect(env.data.files.map((f: { path: string }) => f.path)).not.toContain('e.bin');
    expect(process.exitCode).toBe(0);
  });
});

describe('--no-ignore / --hidden（临时目录，不依赖 fixture 是否为 git 仓库）', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  it('--no-ignore 会搜进被 .gitignore 忽略的目录（临时目录里补了 .git 标记）', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-noignore-'));
    try {
      mkdirSync(join(tmp, '.git'));
      mkdirSync(join(tmp, 'ignored'));
      writeFileSync(join(tmp, '.gitignore'), 'ignored/\n');
      writeFileSync(join(tmp, 'a.md'), '忽略探针 顶层\n');
      writeFileSync(join(tmp, 'ignored', 'x.md'), '忽略探针 忽略目录\n');

      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const output = (): string => log.mock.calls.map((call) => call.join(' ')).join('\n');

      await createProgram().parseAsync(['node', 'scs', 'search', '忽略探针', '--root', tmp, '--json']);
      expect(JSON.parse(output()).data.matches.map((m: Match) => `${m.path}:${m.line}`)).toEqual(['a.md:1']);

      log.mockClear();
      process.exitCode = undefined;
      await createProgram().parseAsync([
        'node',
        'scs',
        'search',
        '忽略探针',
        '--root',
        tmp,
        '--no-ignore',
        '--json',
      ]);
      expect(JSON.parse(output()).data.matches.map((m: Match) => `${m.path}:${m.line}`)).toEqual([
        'a.md:1',
        'ignored/x.md:1',
      ]);
      expect(process.exitCode).toBe(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('--hidden 会搜进隐藏目录', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-hidden-'));
    try {
      mkdirSync(join(tmp, '.hidden'));
      writeFileSync(join(tmp, 'a.md'), '隐藏探针 顶层\n');
      writeFileSync(join(tmp, '.hidden', 'h.md'), '隐藏探针 隐藏目录\n');

      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const output = (): string => log.mock.calls.map((call) => call.join(' ')).join('\n');

      await createProgram().parseAsync(['node', 'scs', 'search', '隐藏探针', '--root', tmp, '--json']);
      expect(JSON.parse(output()).data.matches.map((m: Match) => `${m.path}:${m.line}`)).toEqual(['a.md:1']);

      log.mockClear();
      process.exitCode = undefined;
      await createProgram().parseAsync(['node', 'scs', 'search', '隐藏探针', '--root', tmp, '--hidden', '--json']);
      expect(JSON.parse(output()).data.matches.map((m: Match) => `${m.path}:${m.line}`)).toEqual([
        '.hidden/h.md:1',
        'a.md:1',
      ]);
      expect(process.exitCode).toBe(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('--max-count', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function captureLog(): () => string {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
  }

  function captureError(): () => string {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => error.mock.calls.flat().join(' ');
  }

  async function envelope(args: string[]): Promise<{ data: { total: number; matches: Match[] } }> {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'search', 'npm run check', '--root', FIXTURE, ...args, '--json']);
    return JSON.parse(output());
  }

  it('--max-count 1 时每文件最多一条，total 4 且 c.test.md 只剩 :1', async () => {
    const env = await envelope(['--max-count', '1']);
    expect(env.data.total).toBe(4);
    expect(env.data.matches.map((m) => `${m.path}:${m.line}`)).toEqual([
      'a.md:2',
      'b.md:1',
      'c.test.md:1',
      'd.ts:1',
    ]);
    expect(process.exitCode).toBe(0);
  });

  it('--max-count 99 时不变（total 5）', async () => {
    const env = await envelope(['--max-count', '99']);
    expect(env.data.total).toBe(5);
    expect(process.exitCode).toBe(0);
  });

  it.each(['0', '-1', 'abc', '1.5'])('--max-count %s 退出码 2 且不输出摘要', async (raw) => {
    const output = captureLog();
    const error = captureError();
    await createProgram().parseAsync([
      'node',
      'scs',
      'search',
      'npm run check',
      '--root',
      FIXTURE,
      '--max-count',
      raw,
    ]);
    expect(process.exitCode).toBe(2);
    expect(output()).toBe('');
    expect(error()).toContain('--max-count');
  });
});

describe('runner 的 dirent / preopen 沙箱', () => {
  it('d_type 常量取 WASI preview1 的值（目录是 3，不是 POSIX 的 1）', () => {
    expect(DT_DIRECTORY).toBe(3);
    expect(DT_REGULAR_FILE).toBe(4);
    expect(DT_SYMBOLIC_LINK).toBe(7);
  });

  it('direntsOf 按不跟随链接给 d_type', () => {
    const entries = direntsOf(FIXTURE);
    const typeOf = (name: string) => entries.find((e) => e.name === name)?.d_type;
    expect(typeOf('a.md')).toBe(DT_REGULAR_FILE);
    expect(typeOf('ignored')).toBe(DT_DIRECTORY);

    const tmp = mkdtempSync(join(tmpdir(), 'scs-dirent-'));
    try {
      mkdirSync(join(tmp, 'real'));
      writeFileSync(join(tmp, 'plain.md'), 'x');
      symlinkSync(join(tmp, 'real'), join(tmp, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
      const stat = direntsOf(tmp);
      expect(stat.find((e) => e.name === 'link')?.d_type).toBe(DT_SYMBOLIC_LINK);
      expect(stat.find((e) => e.name === 'plain.md')?.d_type).toBe(DT_REGULAR_FILE);
      expect(stat.find((e) => e.name === 'real')?.d_type).toBe(DT_DIRECTORY);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('默认搜索会递归进子目录（d_type 标错目录时这条会红）', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-recurse-'));
    try {
      writeFileSync(join(tmp, 'top.md'), '递归探针 顶层\n');
      mkdirSync(join(tmp, 'nested', 'deeper'), { recursive: true });
      writeFileSync(join(tmp, 'nested', 'mid.md'), '递归探针 中层\n');
      writeFileSync(join(tmp, 'nested', 'deeper', 'leaf.md'), '递归探针 深层\n');

      const r = await runSearch({
        pattern: '递归探针',
        root: tmp,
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
      });
      expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual([
        'nested/deeper/leaf.md:1',
        'nested/mid.md:1',
        'top.md:1',
      ]);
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

  it('resolveInPreopen 拦下根内指向外部的 junction', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-preopen-link-'));
    try {
      const root = join(tmp, 'root');
      const outside = join(tmp, 'outside');
      mkdirSync(root);
      mkdirSync(outside);
      writeFileSync(join(outside, 'secret.md'), '根外机密\n');
      writeFileSync(join(root, 'ok.md'), '根内文件\n');
      symlinkSync(outside, join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');

      // 字符串上还在 root 里，真实路径已经出去了
      expect(resolveInPreopen(root, 'link/secret.md')).toBeNull();
      // 根内普通文件照常放行
      expect(resolveInPreopen(root, 'ok.md')).toBe(join(root, 'ok.md'));
      // 目标不存在时无法 realpath：退化为字符串校验，不报错
      expect(resolveInPreopen(root, 'missing.md')).toBe(join(root, 'missing.md'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
