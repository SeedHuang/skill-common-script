import { createRequire } from 'node:module';
import type { Command } from 'commander';

const require = createRequire(import.meta.url);
const { version } = require('../../package.json') as { version: string };

/** scs version / scs version --json：版本与最低 skill 版本声明。 */
export function registerVersionCommand(program: Command): void {
  program
    .command('version')
    .description('输出版本、Node 版本与最低 skill 版本')
    .option('--json', '以 JSON 输出', false)
    .action((options: { json?: boolean }) => {
      const data = { name: 'scs', version, node: process.version, minSkillVersion: version };
      if (options.json) {
        console.log(JSON.stringify(data, null, 2));
      } else {
        console.log(`scs ${version}（node ${process.version}，minSkillVersion ${version}）`);
      }
    });
}
