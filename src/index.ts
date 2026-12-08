#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CommanderError } from 'commander';
import { createProgram } from './program.js';
import { jsonEnvelope } from './commands/json-envelope.js';

/** 用法错误：缺参 / 多给位置参数 / 未知选项 / 选项缺值 → 退出码 2。 */
const USAGE_CODES = new Set([
  'commander.missingArgument',
  'commander.excessArguments',
  'commander.unknownOption',
  'commander.optionMissingArgument',
]);
/** 正常终止：help / version → 退出码 0。 */
const OK_CODES = new Set(['commander.helpDisplayed', 'commander.version']);

/** commander 的报错文案带 `error: ` 前缀，进 JSON 信封时去掉。 */
function plainMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/^error: /, '');
}

/** CLI 入口逻辑：commander 级错误统一映射到退出码；`--json` 时用法错误仍输出单个可 parse 的信封。 */
export async function main(argv: string[]): Promise<void> {
  try {
    await createProgram({ exitOverride: true }).parseAsync(argv);
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code !== undefined && USAGE_CODES.has(code)) {
      if (argv.includes('--json')) console.log(jsonEnvelope(2, null, [plainMessage(error)]));
      process.exitCode = 2;
      return;
    }
    if (code !== undefined && OK_CODES.has(code)) {
      process.exitCode = 0;
      return;
    }
    // 其余错误：commander 已把文案写到 stderr，避免重复。
    if (!(error instanceof CommanderError)) console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

/**
 * 入口判定：ESM 会把入口解析成 realpath，而 `argv[1]` 保留调用路径；
 * 经 junction / symlink 安装时两者字符串不等。两侧都先 realpath 再比。
 * 任一侧 realpath 失败时无法证明「不是入口」，按已执行处理，避免整支 CLI 静默 exit 0。
 * （与 `src/commands/rg-wasi-runner.ts` 的 `isDirectInvocation` 同实现，两处都不能省。）
 */
export function isDirectInvocation(entry: string | undefined, moduleUrl: string): boolean {
  if (entry === undefined) return false;
  const realOrNull = (path: string): string | null => {
    try {
      return realpathSync.native(path);
    } catch {
      return null;
    }
  };
  const selfReal = realOrNull(fileURLToPath(moduleUrl));
  const entryReal = realOrNull(resolve(entry));
  if (selfReal === null || entryReal === null) return true;
  return pathToFileURL(selfReal).href === pathToFileURL(entryReal).href;
}

if (isDirectInvocation(process.argv[1], import.meta.url)) void main(process.argv);
