import type { Argument, Command, Option } from 'commander';
import type { CommandParam, CommandSpec } from '@seedhuang/retro-skills-utils/cli/spec';

export interface RegistryCommand extends CommandSpec {
  path: string[];
  groupDescription: string;
  metaMissing?: boolean;
}

type Meta = Pick<CommandSpec, 'returns' | 'exitCodes' | 'examples' | 'sideEffects'>;

const META: Record<string, Meta> = {
  time: {
    returns: { type: 'json', example: '{"iso":"...","datetime":"...","epoch":0}' },
    exitCodes: { 0: '成功', 1: '未使用', 2: '未使用' },
    examples: ['scs time', 'scs time --datetime', 'scs time --json'],
    sideEffects: 'read',
  },
  'ledger gate': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '轮次账有问题', 2: '用法或读取错误' },
    examples: ['scs ledger gate <progressPath>', 'scs ledger gate <progressPath> --json'],
    sideEffects: 'read',
  },
  'ledger numbers': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '数字不一致', 2: '用法或读取错误' },
    examples: ['scs ledger numbers <dir>', 'scs ledger numbers <dir> --json'],
    sideEffects: 'read',
  },
  'check observable': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check observable --check'],
    sideEffects: 'read',
  },
  'check skills': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check skills --root <项目根> --json'],
    sideEffects: 'read',
  },
  'check rules': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check rules --root <项目根> --terms <词表 JSON> --json'],
    sideEffects: 'read',
  },
  'check criteria-engine': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check criteria-engine --root <项目根>'],
    sideEffects: 'read',
  },
  'check landings': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check landings --ledger <评审目录> --root <项目根>', 'scs check landings --ledger <评审目录> --root <项目根> --json'],
    sideEffects: 'read',
  },
  'eval rule': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs eval rule --cases <cases.json> --answers <answers.json> --json'],
    sideEffects: 'read',
  },
  'eval agent': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs eval agent --cases <cases.json> --answers <answers.json> --json'],
    sideEffects: 'read',
  },
  'measure text': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '未使用', 2: '用法或输入错' },
    examples: ['scs measure text --file README.md', 'scs measure text --file README.md --json'],
    sideEffects: 'read',
  },
  search: {
    returns: {
      type: 'json',
      example:
        '{"ok":true,"code":"OK","data":{"matches":[],"files":[],"total":0,"shown":0,"truncated":false,"next_offset":null},"warnings":[]}',
    },
    exitCodes: { 0: '有命中', 1: '无命中', 2: '用法或读取错误' },
    examples: [
      'scs search "npm run check" --root src/commands/__fixtures__/search',
      'scs search "TODO" --root . --json --limit 20',
      'scs search "foo" --root . --out ../out.ndjson',
    ],
    sideEffects: 'read',
  },
  'doc init': {
    returns: { type: 'json' },
    exitCodes: { 0: '成功', 1: '配置已存在', 2: '用法或写入错' },
    examples: ['scs doc init --root <项目根>', 'scs doc init --root <项目根> --force'],
    sideEffects: 'write',
  },
  'doc name': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs doc name --check docs', 'scs doc name --suggest --dir docs/prd --name my-topic'],
    sideEffects: 'read',
  },
  'doc new': {
    returns: { type: 'json' },
    exitCodes: { 0: '成功', 1: '目标已存在', 2: '用法或输入错' },
    examples: ['scs doc new --dir docs/prd --topic my-topic --template <模板>'],
    sideEffects: 'write',
  },
  'doc tree': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs doc tree --dir docs/prd --require-index'],
    sideEffects: 'read',
  },
  'doc rename': {
    returns: { type: 'json' },
    exitCodes: { 0: '成功（dry-run 也算）', 1: '有同名冲突', 2: '用法或输入错' },
    examples: ['scs doc rename docs/prd/a.md docs/prd/b.md', 'scs doc rename docs/prd/a.md docs/prd/b.md --apply'],
    sideEffects: 'write',
  },
  'doc migrate': {
    returns: { type: 'json' },
    exitCodes: { 0: '成功（dry-run 也算）', 1: '有冲突', 2: '用法或输入错' },
    examples: ['scs doc migrate --dir docs/prd', 'scs doc migrate --dir docs/prd --apply'],
    sideEffects: 'write',
  },
};

const SKIP = new Set(['help', 'list', 'doctor', 'version']);

function paramOfArgument(arg: Argument): CommandParam {
  return { name: arg.name(), type: 'string', required: arg.required, description: arg.description ?? '' };
}

function paramOfOption(option: Option): CommandParam {
  const flags = option.flags;
  const takesValue = /<[^>]+>|\[[^\]]+\]/.test(flags);
  const name = option.long ? option.long.replace(/^--/, '') : flags.replace(/^--/, '').split(/[ <\[]/)[0] ?? flags;
  const base: CommandParam = {
    name,
    type: takesValue ? 'string' : 'boolean',
    required: false,
    description: option.description,
  };
  return option.defaultValue === undefined ? base : { ...base, default: option.defaultValue };
}

function paramsOf(cmd: Command): CommandParam[] {
  const args = cmd.registeredArguments.map(paramOfArgument);
  const options = cmd.options.filter((o) => !o.flags.includes('--help')).map(paramOfOption);
  return [...args, ...options];
}

function makeEntry(group: string, groupDescription: string, cmd: Command, path: string[]): RegistryCommand {
  const meta = META[path.join(' ')];
  return {
    group,
    name: path[path.length - 1] ?? cmd.name(),
    path,
    groupDescription,
    description: cmd.description(),
    params: paramsOf(cmd),
    returns: meta?.returns ?? { type: 'text' },
    exitCodes: meta?.exitCodes ?? { 0: '成功', 1: '判定红', 2: '用法或输入错' },
    examples: meta?.examples ?? [`scs ${path.join(' ')}`],
    sideEffects: meta?.sideEffects ?? 'read',
    metaMissing: meta === undefined,
  };
}

/** 从已注册的 commander 命令生成 registry；params 由命令定义派生，元数据由 META 补充。 */
export function buildRegistry(program: Command): RegistryCommand[] {
  const out: RegistryCommand[] = [];
  for (const cmd of program.commands) {
    if (SKIP.has(cmd.name())) continue;
    const subs = cmd.commands.filter((c) => c.name() !== 'help');
    if (subs.length > 0) {
      for (const sub of subs) out.push(makeEntry(cmd.name(), cmd.description(), sub, [cmd.name(), sub.name()]));
    } else {
      out.push(makeEntry('common', '通用命令', cmd, [cmd.name()]));
    }
  }
  return out;
}

/** 去掉 registry 专属字段，得到共享库的 CommandSpec。 */
export function toSpec(entry: RegistryCommand): CommandSpec {
  const { group, name, description, params, returns, exitCodes, examples, sideEffects } = entry;
  return { group, name, description, params, returns, exitCodes, examples, sideEffects };
}
