import type { Command } from 'commander';
import type { RegistryCommand } from '../registry.js';
import { jsonEnvelope } from './json-envelope.js';

/** 三级 help 的第一/二级：scs list [group]。 */
export function registerListCommand(program: Command, registry: RegistryCommand[]): void {
  program
    .command('list [group]')
    .description('列出命令组或组内命令（三级 help 的第一/二级）')
    .option('--json', '以 JSON 输出', false)
    .action((group: string | undefined, options: { json?: boolean }) => {
      if (!group) {
        const names = [...new Set(registry.map((r) => r.group))].sort();
        const rows = names.map((name) => ({
          name,
          description: registry.find((r) => r.group === name)?.groupDescription ?? '',
          count: registry.filter((r) => r.group === name).length,
        }));
        if (options.json) {
          console.log(JSON.stringify(rows, null, 2));
        } else {
          for (const row of rows) console.log(`${row.name}\t${row.count}\t${row.description}`);
        }
        return;
      }

      const rows = registry
        .filter((r) => r.group === group)
        .sort((a, b) => a.name.localeCompare(b.name));
      if (rows.length === 0) {
        const message = `未知 group：${group}`;
        if (options.json) {
          console.log(jsonEnvelope(2, null, [message]));
        } else {
          console.error(message);
        }
        process.exitCode = 2;
        return;
      }
      if (options.json) {
        console.log(JSON.stringify(rows, null, 2));
      } else {
        for (const row of rows) console.log(`${row.name}\t${row.returns.type}\t${row.sideEffects}\t${row.description}`);
      }
    });
}
