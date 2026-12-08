# scs search 通用搜索命令 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给 `scs` 加一个只读搜索命令 `scs search <pattern>`，默认正则、单引擎 WASM ripgrep，输出可分页、可判截断、可落文件。

**Architecture:** 新建 `src/commands/search.ts` 承载全部搜索逻辑（参数校验 → 引擎调用 → 排序 → 裁剪 → 分页 → 三种输出模式）；`src/program.ts` 注册命令并给 `createProgram` 加 `exitOverride` 开关；`src/registry.ts` 补命令元数据；`src/commands/json-envelope.ts` 扩 `code` 支持字符串；`src/index.ts` 按 `err.code` 映射退出码。

**Tech Stack:** TypeScript ESM、Commander、Vitest、`@ai-ecoverse/wasi-ripgrep`（WASI 版 ripgrep）。

**Spec:** `docs/superpowers/specs/20261208210829-scs-search.md`

## Global Constraints

- Node >= 20（`package.json:13`）。
- 只读：搜索不得写入被搜目录、不得产生缓存文件、不得改 mtime。
- 单引擎：不做纯 JS 兜底；引擎加载失败 exit 2 并给安装提示。
- 输出契约：`path` 一律 `/` 分隔且相对 `--root`；`line` / `column` 1 基；`text` 不含行尾换行。
- 退出码：0 有命中 / 1 无命中 / 2 用法或读取错误；`--help` / `--version` 恒 0。
- 每批出口必须 `npm run typecheck` 与 `npm test` 全绿。
- 版本：`package.json` 的 `version` 由 `0.2.2` 升 `0.3.0`。

## 文件结构

| 文件 | 职责 |
|---|---|
| `src/commands/search.ts`（新建） | 参数解析后的纯函数集合：`runSearch` / `paginate` / `renderSummary` / `renderText` / `registerSearchCommand` |
| `src/commands/search.test.ts`（新建） | 上述纯函数单测 + 引擎注入失败分支 |
| `src/commands/json-envelope.test.ts`（新建） | `jsonEnvelope` 四种 code 语义 |
| `src/commands/json-envelope.ts`（改） | `code: number \| string` |
| `src/program.ts`（改） | `createProgram(opts)` + 注册行位置 |
| `src/registry.ts`（改） | `META.search` |
| `src/index.ts`（改） | `createProgram({ exitOverride: true })` + catch 分支 |
| `src/commands/__fixtures__/search/`（新建） | 验收 fixture 8 文件 |
| `package.json`（改） | 依赖 + 版本 |
| `README.md`（改） | 命令表 + 退出码章节 |

---

### Task 1: 依赖与验收 fixture（B0 前置）

**Files:**
- Modify: `package.json:3`、`package.json:23-27`
- Create: `src/commands/__fixtures__/search/a.md`、`b.md`、`c.test.md`、`d.ts`、`ignored/ignored.md`、`.hidden/hidden.md`、`e.bin`、`.gitignore`

**Interfaces:**
- Consumes: 无
- Produces: 目录 `src/commands/__fixtures__/search/`，默认命中集 5 条（`a.md:2`、`b.md:1`、`c.test.md:1`、`c.test.md:2`、`d.ts:1`），后续所有 Task 的验收都指向它。

- [ ] **Step 1: 装依赖并抬版本**

```bash
npm install @ai-ecoverse/wasi-ripgrep@16.0.0-1
npm version 0.3.0 --no-git-tag-version
```

- [ ] **Step 2: 写 fixture 文本文件**

`src/commands/__fixtures__/search/a.md`：
```
# 标题
npm run check 是校验入口
a.b 字面量
```

`src/commands/__fixtures__/search/b.md`：
```
npm run check 也出现在 b
axb 正则用例
```

`src/commands/__fixtures__/search/c.test.md`：
```
npm run check 测试文件第一处
npm run check 测试文件第二处
```

`src/commands/__fixtures__/search/d.ts`：
```
npm run check ts 文件
```

`src/commands/__fixtures__/search/ignored/ignored.md`：
```
npm run check 在忽略目录
```

`src/commands/__fixtures__/search/.hidden/hidden.md`：
```
npm run check 在隐藏目录
```

`src/commands/__fixtures__/search/.gitignore`：
```
ignored/
```

- [ ] **Step 3: 生成二进制文件**

```bash
node -e "require('fs').writeFileSync('src/commands/__fixtures__/search/e.bin', Buffer.from('\0binary\nnpm run check\n'))"
```

- [ ] **Step 4: 写 fixture 自检测试**

Create `src/commands/search-fixture.test.ts`：

```ts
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
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx vitest run src/commands/search-fixture.test.ts`
Expected: 3 passed

- [ ] **Step 6: 提交**

```bash
git add package.json package-lock.json src/commands/__fixtures__ src/commands/search-fixture.test.ts
git commit -m "chore(search): add wasi-ripgrep dependency and acceptance fixture"
```

---

### Task 2: 引擎适配层 + 文本搜索 + registry（B0）

**Files:**
- Create: `src/commands/search.ts`
- Create: `src/commands/search.test.ts`
- Modify: `src/program.ts:17-35`
- Modify: `src/registry.ts:12`

**Interfaces:**
- Consumes: Task 1 的 fixture
- Produces:
  - `interface SearchEngine { search(opts: EngineInput): Promise<Match[]> }`
  - `function runSearch(input: SearchInput, deps?: { loadEngine?: () => Promise<SearchEngine> }): Promise<SearchResult>`
  - `function paginate(all: Match[], limit: number, offset: number): { window: Match[]; total: number; shown: number; truncated: boolean; next_offset: number | null }`
  - `function renderSummary(result: SearchResult): string`
  - `function renderText(result: SearchResult): string[]`
  - `function registerSearchCommand(program: Command): void`
  - `createProgram(opts: { exitOverride?: boolean } = {}): Command`

- [ ] **Step 1: 确认依赖导出面**

Run: `node -e "console.log(Object.keys(await import('@ai-ecoverse/wasi-ripgrep')))"`（若为 CJS 用 `require`）
记录它导出的入口名（常见形态：一个 `run(args: string[], opts: { cwd: string }): Promise<{ stdout: string; exitCode: number }>`，或一个 `.wasm` 文件路径）。

- [ ] **Step 2: 写失败测试（排序 + 分页 + 摘要格式）**

Create `src/commands/search.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { paginate, renderSummary, renderText, runSearch, type Match } from './search.js';

const M: Match[] = [
  { path: 'a.md', line: 2, column: 1, text: 'npm run check 是校验入口' },
  { path: 'b.md', line: 1, column: 1, text: 'npm run check 也出现在 b' },
  { path: 'c.test.md', line: 1, column: 1, text: 'npm run check 测试文件第一处' },
  { path: 'c.test.md', line: 2, column: 1, text: 'npm run check 测试文件第二处' },
  { path: 'd.ts', line: 1, column: 1, text: 'npm run check ts 文件' },
];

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
    const r = await runSearch(
      { pattern: 'x', root: '.', include: [], exclude: [], paths: [], fixedStrings: false, noIgnore: false, hidden: false, maxCount: null, limit: 200, offset: 0, out: null, filesOnly: false },
      { loadEngine: async () => engine },
    );
    expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual(['a.md:2', 'b.md:1', 'c.test.md:1', 'c.test.md:2', 'd.ts:1']);
  });

  it('引擎加载失败时抛出可识别错误', async () => {
    await expect(
      runSearch(
        { pattern: 'x', root: '.', include: [], exclude: [], paths: [], fixedStrings: false, noIgnore: false, hidden: false, maxCount: null, limit: 200, offset: 0, out: null, filesOnly: false },
        { loadEngine: async () => { throw new Error('wasm load failed'); } },
      ),
    ).rejects.toThrow('wasm load failed');
  });
});
```

- [ ] **Step 3: 跑测试确认失败**

Run: `npx vitest run src/commands/search.test.ts`
Expected: FAIL，报 `Cannot find module './search.js'`

- [ ] **Step 4: 写最小实现**

Create `src/commands/search.ts`：

```ts
import type { Command } from 'commander';

export interface Match { path: string; line: number; column: number; text: string }
export interface FileCount { path: string; count: number }
export interface SearchResult {
  matches: Match[]; files: FileCount[]; total: number; shown: number;
  truncated: boolean; next_offset: number | null; out?: string;
}
export interface EngineInput {
  pattern: string; root: string; paths: string[]; fixedStrings: boolean;
  noIgnore: boolean; hidden: boolean; include: string[]; exclude: string[];
}
export interface SearchEngine { search(opts: EngineInput): Promise<Match[]> }
export interface SearchInput extends EngineInput {
  maxCount: number | null; limit: number; offset: number;
  out: string | null; filesOnly: boolean;
}

const cmp = (a: Match, b: Match): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1
  : a.line - b.line || a.column - b.column;

export function paginate(all: Match[], limit: number, offset: number) {
  const total = all.length;
  const window = all.slice(offset, offset + limit);
  const shown = window.length;
  const truncated = limit === 0 ? total > 0 : offset + shown < total;
  const next_offset = truncated ? (limit === 0 ? 0 : offset + shown) : null;
  return { window, total, shown, truncated, next_offset };
}

export function renderSummary(r: SearchResult): string {
  const next = r.next_offset === null ? '-' : String(r.next_offset);
  const base = `# scs-search total=${r.total} shown=${r.shown} truncated=${r.truncated} next_offset=${next}`;
  return r.out ? `${base} out=${r.out}` : base;
}

export function renderText(r: SearchResult): string[] {
  return [renderSummary(r), ...r.matches.map((m) => `${m.path}:${m.line}:${m.text}`)];
}

export function toFileCounts(all: Match[]): FileCount[] {
  const map = new Map<string, number>();
  for (const m of all) map.set(m.path, (map.get(m.path) ?? 0) + 1);
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, count]) => ({ path, count }));
}

async function defaultLoadEngine(): Promise<SearchEngine> {
  // 见 Step 5：按 Step 1 记录的导出面接线
  throw new Error('engine loader not wired');
}

export async function runSearch(
  input: SearchInput,
  deps: { loadEngine?: () => Promise<SearchEngine> } = {},
): Promise<SearchResult> {
  const engine = await (deps.loadEngine ?? defaultLoadEngine)();
  const raw = await engine.search(input);
  const sorted = [...raw].sort(cmp);
  const all = input.maxCount === null ? sorted : (() => {
    const used = new Map<string, number>();
    return sorted.filter((m) => {
      const n = (used.get(m.path) ?? 0) + 1;
      used.set(m.path, n);
      return n <= input.maxCount!;
    });
  })();
  const p = paginate(all, input.limit, input.offset);
  return { matches: p.window, files: toFileCounts(all), total: p.total, shown: p.shown, truncated: p.truncated, next_offset: p.next_offset };
}

export function registerSearchCommand(_program: Command): void {
  // Task 3 完成参数接线
}
```

- [ ] **Step 5: 接线真实引擎**

按 Step 1 记录的导出面实现 `defaultLoadEngine()`，把引擎输出的 NDJSON / JSON 行映射成 `Match[]`，并做三件事：`path` 转 `/` 且相对 `--root`、`text` 去 `\r`、`line`/`column` 保持 1 基。示例（若导出 `run`）：

```ts
import { run as runRg } from '@ai-ecoverse/wasi-ripgrep';
import { relative } from 'node:path';

async function defaultLoadEngine(): Promise<SearchEngine> {
  return {
    async search(o) {
      const args = ['--json', '--line-number', '--column'];
      if (o.fixedStrings) args.push('--fixed-strings');
      if (o.noIgnore) args.push('--no-ignore');
      if (o.hidden) args.push('--hidden');
      for (const g of o.include) args.push('--glob', g);
      for (const g of o.exclude) args.push('--glob', `!${g}`);
      args.push(o.pattern, ...(o.paths.length > 0 ? o.paths : ['.']));
      const { stdout } = await runRg(args, { cwd: o.root });
      const out: Match[] = [];
      for (const line of stdout.split('\n')) {
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.type !== 'match') continue;
        out.push({
          path: relative(o.root, ev.data.path.text).replace(/\\/g, '/'),
          line: ev.data.line_number,
          column: ev.data.submatches[0].start + 1,
          text: ev.data.lines.text.replace(/\r?\n$/, ''),
        });
      }
      return out;
    },
  };
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx vitest run src/commands/search.test.ts`
Expected: 9 passed

- [ ] **Step 7: 补 registry 元数据与注册行**

`src/registry.ts:12` 的 `META` 内加：

```ts
search: {
  returns: { type: 'json', example: '{"matches":[],"files":[],"total":0,"shown":0,"truncated":false,"next_offset":null}' },
  exitCodes: { 0: '有命中', 1: '无命中', 2: '用法或读取错误' },
  examples: [
    'scs search "npm run check" --root src/commands/__fixtures__/search',
    'scs search "TODO" --root . --json --limit 20',
    'scs search "foo" --root . --out out.ndjson',
  ],
  sideEffects: 'read',
},
```

`src/program.ts`：`createProgram` 签名改 `export function createProgram(opts: { exitOverride?: boolean } = {}): Command {`，在 `const program = new Command();` 之后加一行 `if (opts.exitOverride) program.exitOverride();`；在 `const registry = buildRegistry(program);` **之前**加 `registerSearchCommand(program);`。

- [ ] **Step 8: 跑全量测试与 doctor**

Run: `npm run typecheck && npm test && node dist/index.js doctor`
Expected: 全绿；`doctor ok`

- [ ] **Step 9: 提交**

```bash
git add src/commands/search.ts src/commands/search.test.ts src/program.ts src/registry.ts
git commit -m "feat(search): text search with path ordering and registry metadata"
```

---

### Task 3: `--json` 信封 + include/exclude + fixed-strings（B1）

**Files:**
- Modify: `src/commands/json-envelope.ts:4-7`
- Create: `src/commands/json-envelope.test.ts`
- Modify: `src/commands/search.ts`

**Interfaces:**
- Consumes: Task 2 的 `runSearch` / `SearchResult`
- Produces: `jsonEnvelope(code: number | string, data: unknown, errors?: string[]): string`；`renderJson(result: SearchResult): { ok: true; code: 'OK'; data: SearchResult; warnings: [] } | { ok: true; code: 'NO_MATCH'; data: SearchResult; warnings: [] }`

- [ ] **Step 1: 写 json-envelope 失败测试**

Create `src/commands/json-envelope.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { jsonEnvelope } from './json-envelope.js';

describe('jsonEnvelope', () => {
  it('字符串 code 走成功通道并原样透出', () => {
    const j = JSON.parse(jsonEnvelope('NO_MATCH', { total: 0 }));
    expect(j).toEqual({ ok: true, code: 'NO_MATCH', data: { total: 0 }, warnings: [] });
  });

  it('0 映射 OK', () => {
    expect(JSON.parse(jsonEnvelope(0, null)).code).toBe('OK');
  });

  it('2 映射 USAGE 且带 errors', () => {
    const j = JSON.parse(jsonEnvelope(2, null, ['bad']));
    expect(j).toEqual({ ok: false, code: 'USAGE', data: null, errors: ['bad'] });
  });

  it('其他数字映射 CHECK_FAILED', () => {
    expect(JSON.parse(jsonEnvelope(1, null, ['x'])).code).toBe('CHECK_FAILED');
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run src/commands/json-envelope.test.ts`
Expected: FAIL，字符串 code 落成 `CHECK_FAILED`

- [ ] **Step 3: 改实现**

`src/commands/json-envelope.ts` 签名改 `code: number | string`，函数体首行加：

```ts
if (typeof code === 'string') {
  return JSON.stringify({ ok: true, code, data, warnings: [] }, null, 2);
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run src/commands/json-envelope.test.ts`
Expected: 4 passed

- [ ] **Step 5: 写 search 的 JSON 输出测试**

在 `src/commands/search.test.ts` 追加：

```ts
import { toEnvelope } from './search.js';

describe('toEnvelope', () => {
  it('有命中时 code 为 OK，data 六字段齐', () => {
    const r = { matches: M, files: [{ path: 'a.md', count: 1 }], total: 5, shown: 5, truncated: false, next_offset: null };
    const j = toEnvelope(r);
    expect(j.ok).toBe(true);
    expect(j.code).toBe('OK');
    expect(Object.keys(j.data).sort()).toEqual(['files', 'matches', 'next_offset', 'shown', 'total', 'truncated']);
  });

  it('零命中时 code 为 NO_MATCH', () => {
    const r = { matches: [], files: [], total: 0, shown: 0, truncated: false, next_offset: null };
    expect(toEnvelope(r).code).toBe('NO_MATCH');
  });
});
```

- [ ] **Step 6: 跑测试确认失败**

Run: `npx vitest run src/commands/search.test.ts`
Expected: FAIL，`toEnvelope` 未导出

- [ ] **Step 7: 实现 toEnvelope 与参数接线**

`src/commands/search.ts` 追加：

```ts
export function toEnvelope(r: SearchResult) {
  return { ok: true as const, code: (r.total === 0 ? 'NO_MATCH' : 'OK') as 'NO_MATCH' | 'OK', data: r, warnings: [] as string[] };
}
```

`registerSearchCommand` 补选项声明（`--json`、`--include <glob...>`、`--exclude <glob...>`、`--fixed-strings`、`--root <dir>`、`--path <file...>`），action 内：`--json` 时 `console.log(JSON.stringify(toEnvelope(result)))`，否则 `renderText`；`process.exitCode = result.total === 0 ? 1 : 0`。

- [ ] **Step 8: 跑测试确认通过**

Run: `npx vitest run src/commands/search.test.ts src/commands/json-envelope.test.ts`
Expected: 15 passed

- [ ] **Step 9: 提交**

```bash
git add src/commands/search.ts src/commands/search.test.ts src/commands/json-envelope.ts src/commands/json-envelope.test.ts
git commit -m "feat(search): json envelope with NO_MATCH code"
```

---

### Task 4: 摘要、分页、退出码接管（B1）

**Files:**
- Modify: `src/commands/search.ts`
- Modify: `src/index.ts:4-9`
- Modify: `src/program.test.ts`（如需）

**Interfaces:**
- Consumes: Task 3 的 `toEnvelope`
- Produces: `main(argv)` 内 catch 分支；`createProgram({ exitOverride: true })`

- [ ] **Step 1: 写退出码失败测试**

Create `src/commands/search-exit.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { createProgram } from '../program.js';

describe('search 退出码', () => {
  it('缺 pattern 抛 commander.missingArgument', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', 'search'])).rejects.toMatchObject({ code: 'commander.missingArgument' });
  });

  it('--help 抛 helpDisplayed', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', '--help'])).rejects.toMatchObject({ code: 'commander.helpDisplayed' });
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run src/commands/search-exit.test.ts`
Expected: FAIL，`createProgram` 不接受参数

- [ ] **Step 3: 改 index.ts 的 catch**

`src/index.ts` 改为：

```ts
#!/usr/bin/env node
import { createProgram } from './program.js';

createProgram({ exitOverride: true })
  .parseAsync(process.argv)
  .catch((error: unknown) => {
    const code = (error as { code?: string }).code;
    if (code === 'commander.missingArgument' || code === 'commander.unknownOption') {
      process.exitCode = 2;
      return;
    }
    if (code === 'commander.helpDisplayed' || code === 'commander.version') {
      process.exitCode = 0;
      return;
    }
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run src/commands/search-exit.test.ts`
Expected: 2 passed

- [ ] **Step 5: 跑全量回归**

Run: `npm run typecheck && npm test`
Expected: 全绿（含既有 `src/program.test.ts` 与 `src/registry.test.ts:82` 的 `doctor ok`）

- [ ] **Step 6: 提交**

```bash
git add src/index.ts src/commands/search-exit.test.ts
git commit -m "feat(cli): map commander usage errors to exit code 2"
```

---

### Task 5: `--out` / `--files-only` / ignore / hidden / max-count（B2）

**Files:**
- Modify: `src/commands/search.ts`
- Modify: `README.md:40-44` 与命令表
- Modify: `src/commands/search.test.ts`

**Interfaces:**
- Consumes: Task 3/4 的输出与退出码
- Produces: `--out` 写 NDJSON、`--files-only` 文件清单、`--no-ignore`、`--hidden`、`--max-count`

- [ ] **Step 1: 写失败测试**

在 `src/commands/search.test.ts` 追加：

```ts
describe('files-only 与 max-count', () => {
  it('files-only 的 total 是文件数、shown 是窗口内文件数', () => {
    const files = toFileCounts(M);
    expect(files).toEqual([
      { path: 'a.md', count: 1 },
      { path: 'b.md', count: 1 },
      { path: 'c.test.md', count: 2 },
      { path: 'd.ts', count: 1 },
    ]);
    expect(files).toHaveLength(4);
  });

  it('max-count 在排序后按文件裁剪', async () => {
    const engine = { search: async () => M };
    const r = await runSearch(
      { pattern: 'x', root: '.', include: [], exclude: [], paths: [], fixedStrings: false, noIgnore: false, hidden: false, maxCount: 1, limit: 200, offset: 0, out: null, filesOnly: false },
      { loadEngine: async () => engine },
    );
    expect(r.total).toBe(4);
    expect(r.matches.filter((m) => m.path === 'c.test.md')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run src/commands/search.test.ts`
Expected: FAIL 或 case 数为 0（`toFileCounts` 已存在则应通过前一条、后一条应为 PASS；若已 PASS 则本步记录「已覆盖」，继续 Step 3）

- [ ] **Step 3: 补参数与三种模式的输出分支**

`registerSearchCommand` 补：`--out <file>`、`--files-only`、`--no-ignore`、`--hidden`、`--max-count <n>`、`--limit <n>`（默认 200）、`--offset <n>`（默认 0）。action 内顺序：

1. 校验 `--max-count` ≥ 1、`--limit`/`--offset` ≥ 0，非法即 `console.error(...)` + `process.exitCode = 2` + return。
2. `--files-only` 未与 `--json` 同用 → exit 2 + return。
3. `--out` 优先：写全量 NDJSON（每行 `JSON.stringify({ path, line, column, text })`），`result.matches` 置空、`shown=0`、`truncated=false`、`next_offset=null`、`out` 记为路径；写失败 → exit 2 并删半成品。
4. `--files-only`：`data.matches` 置空、`data.files` 取窗口、`total` 为文件数。
5. 其余走普通模式。

- [ ] **Step 4: 跑测试与全量回归**

Run: `npm run typecheck && npm test && node dist/index.js doctor`
Expected: 全绿

- [ ] **Step 5: 改 README**

命令表加一行 `scs search`；退出码章节 `README.md:40-44` 增「`scs search` 的 `1` = 无命中（与 `scs check` 的 1 含义不同）」。

- [ ] **Step 6: 提交**

```bash
git add src/commands/search.ts src/commands/search.test.ts README.md
git commit -m "feat(search): out/files-only/ignore/hidden/max-count"
```

---

## 附录 A TC 认领表

| TC | 验收命令 | Task |
|---|---|---|
| TC-001 | `scs search "npm run check" --root src/commands/__fixtures__/search`，首行精确匹配 | Task 4 |
| TC-002 | 同上，第 2 行起 5 行且顺序等于命中集 | Task 4 |
| TC-003 | 同上，`stdout.startsWith("# scs-search ")` | Task 4 |
| TC-004 | `... --json`，`ok/code/data` 六字段 | Task 3 |
| TC-005 | 同上，`matches[0]` 四键与 1 基行列 | Task 3 |
| TC-006 | 同上，`files` 4 项、`count` 之和 5 | Task 3 |
| TC-007 | 同上，`text` 无 `\r`、`path` 无 `\` | Task 3 |
| TC-008 | `... --limit 1 --json`，`files` 仍 4 项 | Task 3 |
| TC-009 | `... --include "*.md" --json`，total 4 | Task 3 |
| TC-010 | `... --exclude "*.test.md" --json`，total 3 | Task 3 |
| TC-011 | `... --root <fixture>/nope-dir`，exit 2 | Task 3 |
| TC-012 | `... --include "*.nope" --json`，total 0 且 exit 1 | Task 3 |
| TC-013 | 在 fixture 内 `scs search "npm run check" --json`，total 5 | Task 3 |
| TC-014 | `... --path a.md b.md --json`，total 2 | Task 2 |
| TC-015 | `... --path nope.md`，exit 2 | Task 2 |
| TC-016 | `... --path ignored/ignored.md --json`，total 1 | Task 2 |
| TC-017 | `... "a.b" --json`，total 2 | Task 3 |
| TC-018 | `... "a.b" --fixed-strings --json`，total 1 | Task 3 |
| TC-019 | `... "[" --root <fixture>`，exit 2 | Task 3 |
| TC-020 | `... --limit 0 --json`，exit 0 | Task 4 |
| TC-021 | `... "zzz-not-exist"`，exit 1 | Task 4 |
| TC-022 | `scs search`（缺 pattern），exit 2 | Task 4 |
| TC-023 | `... --limit abc` 与 `--limit -1`，exit 2 | Task 4 |
| TC-024 | `scs search --json`，exit 2 且 stdout 非 `ok:true` | Task 4 |
| TC-025 | `scs help search --json`，spec 四字段非空 | Task 2 |
| TC-026 | `scs list common --json`，含 search 且 read | Task 2 |
| TC-027 | `scs help search --json`，exitCodes 含 0/1/2 且 1 文案含无命中 | Task 2 |
| TC-028 | `scs help search --json`，exit 0 且 stderr 空 | Task 2 |
| TC-029 | `... --limit 1 --json`，truncated/next_offset | Task 4 |
| TC-030 | `... --limit 0 --json`，next_offset 0 | Task 4 |
| TC-031 | `... --limit 100 --json`，truncated false | Task 4 |
| TC-032 | `... --offset 100 --json`，窗口空、exit 0 | Task 4 |
| TC-033 | `... --limit 1` 文本首行含 truncated/next_offset | Task 4 |
| TC-034 | `... --offset 1 --limit 1 --json`，命中 b.md:1 | Task 4 |
| TC-035 | 两页拼接去重 5 条 | Task 4 |
| TC-036 | `... --no-ignore --hidden --json`，total 7 且单调 | Task 4 |
| TC-037 | 连续两次 `--json` stdout 全等 | Task 4 |
| TC-038 | `... --out <tmp>/o.ndjson`，文件 5 行 | Task 5 |
| TC-039 | 同 `--json`，data 归零且含 out | Task 5 |
| TC-040 | `--out <tmp>/no-such-dir/o.ndjson`，exit 2 | Task 5 |
| TC-041 | `--limit 1 --out ...`，文件仍 5 行 | Task 5 |
| TC-042 | `... --files-only --json`，total 4 | Task 5 |
| TC-043 | `... --files-only --limit 1 --json`，shown 1 | Task 5 |
| TC-044 | `... "zzz-not-exist" --files-only --json`，exit 1 | Task 5 |
| TC-045 | `... --json` 默认不含 ignored/ | Task 5 |
| TC-046 | `... --no-ignore --json`，total 6 | Task 5 |
| TC-047 | `... --json` 默认不含 .hidden/ | Task 5 |
| TC-048 | `... --hidden --json`，total 6 | Task 5 |
| TC-049 | `... --max-count 1 --json`，total 4 | Task 5 |
| TC-050 | `... --max-count 99 --json`，total 5 | Task 5 |
| TC-051 | `... --max-count 1 --files-only --json`，count 1 | Task 5 |
| TC-052 | 搜索前后 fixture 的 sha256 与 mtime 不变 | Task 2 |
| TC-053 | `--out` 到仓库外后 fixture 仍 8 项 | Task 2 |
| TC-054 | `... "zzz-not-exist" --json`，code NO_MATCH、exit 1 | Task 4 |
| TC-055 | 同命令无 `--json`，仅 1 行且 exit 1 | Task 4 |
| TC-056 | 同命令 `--json`，code 非 USAGE、exit 非 2 | Task 4 |
| TC-057 | `... --json`，path 不含 e.bin | Task 2 |
| TC-058 | `... --files-only --json`，path 不含 e.bin | Task 5 |
| TC-059 | `... --no-ignore --hidden --json`，total 7 且不含 e.bin | Task 5 |
| TC-060 | `... --max-count 0 / -1 / abc`，exit 2 | Task 5 |
| TC-061 | `... --files-only`（无 `--json`），exit 2 | Task 5 |
| TC-062 | `... --files-only --out <tmp>/o.ndjson --json`，files 空、文件 5 行 | Task 5 |

**认领闭合**：TC 全集 62 条 − 附录 A 认领集 62 条 = ∅（missing 0 / dangling 0，对表人：主 agent）。

## gate-record

| 门 | 判据 | 结果 | 证据 | 核对人 | 时点 |
|---|---|---|---|---|---|
| 计划门 | 每个 Task 可独立验收（有测试步骤 + 通过判据） | 过 | 每个 Task 的 Step 含「跑测试 → FAIL → 实现 → PASS」 | 主 agent | 2026-12-08 |
| 计划门 | 附录 A 两列（`TC` / `验收命令`）存在 | 过 | 本文件「附录 A TC 认领表」表头 | 主 agent | 2026-12-08 |
| 计划门 | TC 全集 − 认领集 = ∅ | 过 | missing 0 / dangling 0 | 主 agent | 2026-12-08 |
| 计划门 | 无占位符 | 过 | 检索式 `TBD\|TODO\|同 Task` 命中 3 处，全部在本行判据与示例命令 `scs search "TODO"` 的搜索词中，无「待补实现」类占位 | 主 agent | 2026-12-08 |
| 计划门 | 与 spec 的 59 行 S 条款无冲突 | 过 | 每个 Task 的 Files 段与 spec §3.5 改动面表一一对应 | 主 agent | 2026-12-08 |

## current.json 条目

本仓暂无 `current.json`。若后续引入任务追踪，按下列条目登记：

```json
{
  "id": "20261208210829-scs-search",
  "spec": "docs/superpowers/specs/20261208210829-scs-search.md",
  "testcase": "docs/superpowers/specs/20261208210829-scs-search-testcase.md",
  "plan": "docs/superpowers/plans/2026-12-08-scs-search.md",
  "tier": "full",
  "n": 3,
  "status": "planned"
}
```
