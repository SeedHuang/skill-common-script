import type { Argument, Command, Option } from 'commander';
import type { CommandParam, CommandSpec } from 'retro-skills-utils/cli/spec';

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
    examples: ['scs check rules --root <项目根> --json'],
    sideEffects: 'read',
  },
  'check criteria-engine': {
    returns: { type: 'json' },
    exitCodes: { 0: '通过', 1: '有不合格项', 2: '用法或输入错' },
    examples: ['scs check criteria-engine --root <项目根> --json'],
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
    examples: ['scs measure text --text "..." --json'],
    sideEffects: 'read',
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
