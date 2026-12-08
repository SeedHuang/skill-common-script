import { createRequire } from 'node:module';
import { Command } from 'commander';
import { registerTimeCommand } from './commands/time.js';
import { registerLedgerCommands } from './commands/ledger.js';
import { registerCheckCommands } from './commands/check.js';
import { registerDocCommands } from './commands/doc.js';
import { registerEvalCommands } from './commands/eval.js';
import { registerHelpCommand } from './commands/help.js';
import { registerSearchCommand } from './commands/search.js';
import { registerListCommand } from './commands/list.js';
import { registerDoctorCommand } from './commands/doctor.js';
import { registerVersionCommand } from './commands/version.js';
import { buildRegistry } from './registry.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

export function createProgram(opts: { exitOverride?: boolean } = {}): Command {
  const program = new Command();
  if (opts.exitOverride) program.exitOverride();

  program
    .name('scs')
    .description('常用脚本 CLI 工具')
    .version(version);

  registerTimeCommand(program);
  registerLedgerCommands(program);
  registerCheckCommands(program);
  registerDocCommands(program);
  registerEvalCommands(program);
  registerSearchCommand(program);

  const registry = buildRegistry(program);
  registerListCommand(program, registry);
  registerDoctorCommand(program, registry);
  registerVersionCommand(program);
  registerHelpCommand(program, registry);

  return program;
}
