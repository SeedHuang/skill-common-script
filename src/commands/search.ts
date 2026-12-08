import type { Command } from 'commander';
import { loadRgEngine } from './rg-engine.js';

export interface Match {
  path: string;
  line: number;
  column: number;
  text: string;
}
export interface FileCount {
  path: string;
  count: number;
}
export interface SearchResult {
  matches: Match[];
  files: FileCount[];
  total: number;
  shown: number;
  truncated: boolean;
  next_offset: number | null;
  out?: string;
}
export interface EngineInput {
  pattern: string;
  root: string;
  paths: string[];
  fixedStrings: boolean;
  noIgnore: boolean;
  hidden: boolean;
  include: string[];
  exclude: string[];
}
export interface SearchEngine {
  search(opts: EngineInput): Promise<Match[]>;
}
export interface SearchInput extends EngineInput {
  maxCount: number | null;
  limit: number;
  offset: number;
  out: string | null;
  filesOnly: boolean;
}

const cmp = (a: Match, b: Match): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || a.column - b.column;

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
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([path, count]) => ({ path, count }));
}

export async function runSearch(
  input: SearchInput,
  deps: { loadEngine?: () => Promise<SearchEngine> } = {},
): Promise<SearchResult> {
  const engine = await (deps.loadEngine ?? loadRgEngine)();
  const raw = await engine.search(input);
  const sorted = [...raw].sort(cmp);
  const maxCount = input.maxCount;
  const all =
    maxCount === null
      ? sorted
      : (() => {
          const used = new Map<string, number>();
          return sorted.filter((m) => {
            const n = (used.get(m.path) ?? 0) + 1;
            used.set(m.path, n);
            return n <= maxCount;
          });
        })();
  const p = paginate(all, input.limit, input.offset);
  return {
    matches: p.window,
    files: toFileCounts(all),
    total: p.total,
    shown: p.shown,
    truncated: p.truncated,
    next_offset: p.next_offset,
  };
}

/** 分页参数只接受 >= 0 的整数；`abc` / `-1` / `1.5` 一律当用法错误。 */
export function parseCount(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}

/** 注册 `scs search`：文本输出 + 排序 + --root/--path 接线。 */
export function registerSearchCommand(program: Command): void {
  program
    .command('search')
    .description('在目录中搜索文本（默认遵守 .gitignore、跳过隐藏与二进制文件）')
    .argument('<pattern>', '搜索模式（正则）')
    .option('--root <dir>', '搜索根目录', '.')
    .option('--path <file...>', '只搜索指定路径（相对 --root）')
    .option('--limit <n>', '最多输出多少条命中', '200')
    .option('--offset <n>', '跳过前多少条命中', '0')
    .action(
      async (
        pattern: string,
        options: { root: string; path?: string[]; limit: string; offset: string },
      ) => {
        const limit = parseCount(options.limit);
        if (limit === null) {
          console.error(`--limit 需要 >= 0 的整数，收到：${options.limit}`);
          process.exitCode = 2;
          return;
        }
        const offset = parseCount(options.offset);
        if (offset === null) {
          console.error(`--offset 需要 >= 0 的整数，收到：${options.offset}`);
          process.exitCode = 2;
          return;
        }
        try {
          const result = await runSearch({
            pattern,
            root: options.root,
            include: [],
            exclude: [],
            paths: options.path ?? [],
            fixedStrings: false,
            noIgnore: false,
            hidden: false,
            maxCount: null,
            limit,
            offset,
            out: null,
            filesOnly: false,
          });
          for (const line of renderText(result)) console.log(line);
          process.exitCode = result.total === 0 ? 1 : 0;
        } catch (error) {
          console.error(error instanceof Error ? error.message : String(error));
          process.exitCode = 2;
        }
      },
    );
}
