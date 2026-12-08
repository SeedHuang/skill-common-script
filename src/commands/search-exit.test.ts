import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProgram } from '../program.js';
import { main } from '../index.js';

describe('createProgram({ exitOverride: true })', () => {
  it('缺 pattern 抛 commander.missingArgument', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', 'search'])).rejects.toMatchObject({
      code: 'commander.missingArgument',
    });
  });

  it('未知选项抛 commander.unknownOption', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', 'search', 'x', '--bogus'])).rejects.toMatchObject({
      code: 'commander.unknownOption',
    });
  });

  it('--help 抛 commander.helpDisplayed', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', '--help'])).rejects.toMatchObject({
      code: 'commander.helpDisplayed',
    });
  });

  it('--version 抛 commander.version', async () => {
    const p = createProgram({ exitOverride: true });
    await expect(p.parseAsync(['node', 'scs', '--version'])).rejects.toMatchObject({
      code: 'commander.version',
    });
  });
});

describe('main 退出码接管', () => {
  let stdout: string;
  let stderr: string;

  beforeEach(() => {
    stdout = '';
    stderr = '';
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      stdout += `${args.map((a) => String(a)).join(' ')}\n`;
    });
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
      stderr += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it('缺 pattern：exit 2，stdout 为空（文案走 stderr）', async () => {
    await main(['node', 'scs', 'search']);
    expect(process.exitCode).toBe(2);
    expect(stdout).toBe('');
    expect(stderr).toContain("missing required argument 'pattern'");
  });

  it('缺 pattern + --json：stdout 是单个 parseable 的 USAGE 信封，exit 2', async () => {
    await main(['node', 'scs', 'search', '--json']);
    expect(process.exitCode).toBe(2);
    const env = JSON.parse(stdout);
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(env.data).toBeNull();
    expect(env.errors).toEqual([{ message: "missing required argument 'pattern'" }]);
  });

  it('未知选项 + --json：USAGE 信封，exit 2', async () => {
    await main(['node', 'scs', 'search', 'x', '--json', '--bogus']);
    expect(process.exitCode).toBe(2);
    const env = JSON.parse(stdout);
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(env.errors[0].message).toContain("unknown option '--bogus'");
  });

  it('--help：exit 0 且不开错误通道', async () => {
    await main(['node', 'scs', '--help']);
    expect(process.exitCode).toBe(0);
    expect(stderr).toBe('');
  });

  it('--version：exit 0 且不打印错误', async () => {
    await main(['node', 'scs', '--version']);
    expect(process.exitCode).toBe(0);
    expect(stderr).toBe('');
  });

  it('其余错误（未知命令）落在 exit 1', async () => {
    await main(['node', 'scs', 'hello']);
    expect(process.exitCode).toBe(1);
  });
});
