import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EngineInput, Match, SearchEngine } from './search.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);

const WASM_SPEC = '@ai-ecoverse/wasi-ripgrep/bin/rg.wasm';
const INSTALL_HINT = 'npm i @ai-ecoverse/wasi-ripgrep@16.0.0-1';
const NODE_MAJOR = Number(process.versions.node.split('.')[0]);
const debugEnabled = (process.env['SCS_RG_DEBUG'] ?? '') !== '';

/** 依赖缺失要在起进程之前拦下：给出安装命令，而不是把 node 的 resolve 堆栈抛给用户。 */
export function requireWasm(): string {
  try {
    return require.resolve(WASM_SPEC);
  } catch {
    throw new Error(
      `WASM 引擎不可用：依赖缺失，无法解析 ${WASM_SPEC}。请先安装：${INSTALL_HINT}`,
    );
  }
}

/** `--disable-warning=ExperimentalWarning` 是 Node 22+ 才有的开关，低版本不能带。 */
function nodeFlags(): string[] {
  return NODE_MAJOR >= 22 ? ['--disable-warning=ExperimentalWarning'] : [];
}

/** 构建时是 .js（dist），源码跑测试时是 .ts（Node 24 直接剥类型执行）。 */
function runnerPath(): string {
  const built = resolve(HERE, 'rg-wasi-runner.js');
  return existsSync(built) ? built : resolve(HERE, 'rg-wasi-runner.ts');
}

/** 把 EngineInput 翻成 ripgrep 参数；pattern 用 -e 传入，避免以 - 开头时被当成选项。 */
export function buildRgArgs(o: EngineInput): string[] {
  const args = ['--json', '--line-number', '--column'];
  if (o.fixedStrings) args.push('--fixed-strings');
  if (o.noIgnore) args.push('--no-ignore');
  if (o.hidden) args.push('--hidden');
  for (const glob of o.include) args.push('--glob', glob);
  for (const glob of o.exclude) args.push('--glob', `!${glob}`);
  args.push('-e', o.pattern);
  args.push(...(o.paths.length > 0 ? o.paths : ['.']));
  return args;
}

/** `path` 交给调用方的写法是相对 --root 且用 `/`。 */
function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** 把 ripgrep 的 NDJSON 事件流映射成 Match[]；列号从 0 基转 1 基，text 去掉行尾换行。 */
export function parseRgJson(stdout: string): Match[] {
  const out: Match[] = [];
  for (const line of stdout.split('\n')) {
    if (line.trim() === '') continue;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    const record = event as {
      type?: unknown;
      data?: { path?: { text?: unknown }; lines?: { text?: unknown }; line_number?: unknown; submatches?: Array<{ start?: unknown }> };
    };
    if (record.type !== 'match') continue;
    const start = record.data?.submatches?.[0]?.start;
    out.push({
      path: normalizePath(String(record.data?.path?.text ?? '')),
      line: Number(record.data?.line_number ?? 0),
      column: (typeof start === 'number' ? start : 0) + 1,
      text: String(record.data?.lines?.text ?? '').replace(/\r?\n$/, ''),
    });
  }
  return out;
}

interface RgRun {
  stdout: string;
  stderr: string;
  code: number;
}

function runRg(root: string, args: string[]): Promise<RgRun> {
  return new Promise((done, fail) => {
    const child = spawn(
      process.execPath,
      [...nodeFlags(), runnerPath(), root, ...args],
      { cwd: root },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
      // runner 的诊断（含 fd_readdir 原生探测结论）默认静默，只在 SCS_RG_DEBUG 打开时透出。
      if (debugEnabled) process.stderr.write(chunk);
    });
    // spawn 失败（找不到 node、runner 脚本不存在、cwd 不可用）也走 'error'；
    // ENOENT 原样抛出会变成「spawn node ENOENT」，看不出是引擎没起来。
    child.on('error', (error: Error & { code?: string }) => {
      fail(
        new Error(
          error.code === 'ENOENT'
            ? `引擎进程启动失败：找不到可执行文件或 runner 脚本（${runnerPath()}）`
            : `引擎进程启动失败：${error.message}`,
        ),
      );
    });
    child.on('close', (code) => done({ stdout, stderr, code: code ?? 0 }));
  });
}

/** 真实引擎：WASI ripgrep。 */
export function loadRgEngine(): Promise<SearchEngine> {
  return Promise.resolve({
    async search(o: EngineInput): Promise<Match[]> {
      requireWasm();
      const { stdout, stderr, code } = await runRg(resolve(o.root), buildRgArgs(o));
      if (code === 1) return []; // ripgrep 约定：无命中
      if (code !== 0) {
        const detail = stderr.trim() === '' ? '(no stderr)' : stderr.trim();
        throw new Error(`rg 搜索失败（exit ${code}）：${detail}`);
      }
      return parseRgJson(stdout);
    },
  });
}
