import type { Command } from 'commander';
import { validateSpec } from '@seedhuang/retro-skills-utils/cli/spec';
import { toSpec, type RegistryCommand } from '../registry.js';

/** 校验 registry 自描述完整性：缺字段即红。 */
export function registerDoctorCommand(program: Command, registry: RegistryCommand[]): void {
  program
    .command('doctor')
    .description('校验命令自描述完整性（params / returns / exitCodes / examples）')
    .option('--json', '以 JSON 输出', false)
    .action((options: { json?: boolean }) => {
      const errors: string[] = [];
      if (registry.length === 0) errors.push('registry 为空');
      for (const entry of registry) {
        if (entry.metaMissing) {
          errors.push(`${entry.group} ${entry.name}: 缺元数据（returns / exitCodes / examples / sideEffects）`);
        }
        for (const error of validateSpec(toSpec(entry))) {
          errors.push(`${entry.group} ${entry.name}: ${error}`);
        }
      }
      if (options.json) {
        console.log(JSON.stringify({ ok: errors.length === 0, commands: registry.length, errors }, null, 2));
      } else {
        console.log(`doctor ${errors.length === 0 ? 'ok' : 'fail'}（${registry.length} commands）`);
        for (const error of errors) console.error(error);
      }
      process.exitCode = errors.length === 0 ? 0 : 1;
    });
}
