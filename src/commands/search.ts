import type { Command } from 'commander';
import { existsSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { jsonEnvelope } from './json-envelope.js';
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

export function paginate<T>(all: T[], limit: number, offset: number) {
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

/**
 * 把全量命中写成 NDJSON，返回实际写入的绝对路径。
 * 相对路径按调用方 cwd 解析；先写同目录暂存文件再改名，失败时删暂存，目标文件不会半成品。
 */
export function writeNdjson(all: Match[], target: string): string {
  const file = resolve(target);
  const dir = dirname(file);
  let dirOk = false;
  try {
    dirOk = existsSync(dir) && statSync(dir).isDirectory();
  } catch {
    dirOk = false;
  }
  if (!dirOk) throw new Error(`--out 的目录不存在或不是目录：${dir}`);
  const body = all
    .map((m) => `${JSON.stringify({ path: m.path, line: m.line, column: m.column, text: m.text })}\n`)
    .join('');
  const staging = join(dir, `.${basename(file)}.${process.pid}.ndjson.tmp`);
  try {
    writeFileSync(staging, body, 'utf8');
    renameSync(staging, file);
  } catch (error) {
    rmSync(staging, { force: true });
    throw new Error(`--out 写入失败：${error instanceof Error ? error.message : String(error)}`);
  }
  return file;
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
  if (input.out !== null) {
    const out = writeNdjson(all, input.out);
    return { matches: [], files: [], total: all.length, shown: 0, truncated: false, next_offset: null, out };
  }
  if (input.filesOnly) {
    const p = paginate(toFileCounts(all), input.limit, input.offset);
    return {
      matches: [],
      files: p.window,
      total: p.total,
      shown: p.shown,
      truncated: p.truncated,
      next_offset: p.next_offset,
    };
  }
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

/** 成功信封：有命中 `OK`，零命中 `NO_MATCH`（仍是 ok:true，退出码另算）。 */
export function toEnvelope(r: SearchResult) {
  return {
    ok: true as const,
    code: (r.total === 0 ? 'NO_MATCH' : 'OK') as 'NO_MATCH' | 'OK',
    data: r,
    warnings: [] as string[],
  };
}

/** 注册 `scs search`：文本 / `--json` 输出 + 排序 + --root/--path/--include/--exclude/--fixed-strings 接线。 */
export function registerSearchCommand(program: Command): void {
  program
    .command('search')
    .description('在目录中搜索文本（默认遵守 .gitignore、跳过隐藏与二进制文件）')
    .argument('<pattern>', '搜索模式（正则，--fixed-strings 时按字面量）')
    .option('--root <dir>', '搜索根目录', '.')
    .option('--path <file...>', '只搜索指定路径（相对 --root）')
    .option('--include <glob...>', '只保留路径匹配该 glob 的文件')
    .option('--exclude <glob...>', '排除路径匹配该 glob 的文件')
    .option('--fixed-strings', '把 pattern 当字面量而不是正则', false)
    .option('--no-ignore', '不遵守 .gitignore 等忽略规则')
    .option('--hidden', '搜索隐藏文件与目录', false)
    .option('--max-count <n>', '每个文件最多保留多少条命中')
    .option('--files-only', '只输出文件清单（须与 --json 同用）', false)
    .option('--out <file>', '把全量命中写成 NDJSON 到该文件（相对调用方当前目录）')
    .option('--json', '以 JSON 输出', false)
    .option('--limit <n>', '最多输出多少条命中', '200')
    .option('--offset <n>', '跳过前多少条命中', '0')
    .action(
      async (
        pattern: string,
        options: {
          root: string;
          path?: string[];
          include?: string[];
          exclude?: string[];
          fixedStrings?: boolean;
          ignore?: boolean;
          hidden?: boolean;
          maxCount?: string;
          filesOnly?: boolean;
          out?: string;
          json?: boolean;
          limit: string;
          offset: string;
        },
      ) => {
        const json = options.json === true;
        const filesOnly = options.filesOnly === true;
        /** 用法错误：JSON 模式下把 USAGE 信封写到 stdout，绝不发 ok:true。 */
        const fail = (message: string): void => {
          if (json) console.log(jsonEnvelope(2, null, [message]));
          else console.error(message);
          process.exitCode = 2;
        };
        const limit = parseCount(options.limit);
        if (limit === null) {
          fail(`--limit 需要 >= 0 的整数，收到：${options.limit}`);
          return;
        }
        const offset = parseCount(options.offset);
        if (offset === null) {
          fail(`--offset 需要 >= 0 的整数，收到：${options.offset}`);
          return;
        }
        let maxCount: number | null = null;
        if (options.maxCount !== undefined) {
          const parsed = parseCount(options.maxCount);
          if (parsed === null || parsed < 1) {
            fail(`--max-count 需要 >= 1 的整数，收到：${options.maxCount}`);
            return;
          }
          maxCount = parsed;
        }
        if (filesOnly && !json) {
          fail('--files-only 须与 --json 同用：文件清单只在 JSON 的 data.files 里输出');
          return;
        }
        try {
          const result = await runSearch({
            pattern,
            root: options.root,
            include: options.include ?? [],
            exclude: options.exclude ?? [],
            paths: options.path ?? [],
            fixedStrings: options.fixedStrings === true,
            // commander 的 `--no-ignore` 落到 options.ignore=false
            noIgnore: options.ignore === false,
            hidden: options.hidden === true,
            maxCount,
            limit,
            offset,
            out: options.out ?? null,
            filesOnly,
          });
          if (json) console.log(JSON.stringify(toEnvelope(result)));
          else for (const line of renderText(result)) console.log(line);
          process.exitCode = result.total === 0 ? 1 : 0;
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
        }
      },
    );
}

