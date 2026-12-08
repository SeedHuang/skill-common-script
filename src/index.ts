#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { CommanderError } from 'commander';
import { createProgram } from './program.js';
import { jsonEnvelope } from './commands/json-envelope.js';

/** 用法错误：缺参 / 未知选项 / 选项缺值 → 退出码 2。 */
const USAGE_CODES = new Set([
  'commander.missingArgument',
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

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) void main(process.argv);
