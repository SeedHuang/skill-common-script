import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createProgram } from '../program.js';
import { isDirectInvocation, main } from '../index.js';
import { isDirectInvocation as runnerIsDirectInvocation } from './rg-wasi-runner.js';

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

  it('多给位置参数（excessArguments）归到用法码 2', async () => {
    await main(['node', 'scs', 'search', 'pattern', 'extra']);
    expect(process.exitCode).toBe(2);
  });
});

describe('入口判定：argv 路径与 realpath 不同', () => {
  const both: Array<[string, (entry: string | undefined, moduleUrl: string) => boolean]> = [
    ['src/index.ts', isDirectInvocation],
    ['rg-wasi-runner.ts', runnerIsDirectInvocation],
  ];

  it.each(both)('%s：经 junction 调用时仍判定为直接执行', (_name, fn) => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-entry-'));
    try {
      const realDir = join(tmp, 'real');
      mkdirSync(realDir);
      const realFile = join(realDir, 'cli.js');
      writeFileSync(realFile, '');
      const link = join(tmp, 'link');
      symlinkSync(realDir, link, process.platform === 'win32' ? 'junction' : 'dir');

      // ESM 的 import.meta.url 指向真实路径；argv[1] 走 junction 的调用路径，两者字符串不等
      expect(fn(join(link, 'cli.js'), pathToFileURL(realFile).href)).toBe(true);
      expect(fn(realFile, pathToFileURL(realFile).href)).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it.each(both)('%s：argv[1] 指向别的文件时不执行', (_name, fn) => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-entry-other-'));
    try {
      const self = join(tmp, 'self.js');
      const other = join(tmp, 'other.js');
      writeFileSync(self, '');
      writeFileSync(other, '');
      expect(fn(other, pathToFileURL(self).href)).toBe(false);
      expect(fn(undefined, pathToFileURL(self).href)).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it.each(both)('%s：argv 路径 realpath 失败时按已执行处理', (_name, fn) => {
    const tmp = mkdtempSync(join(tmpdir(), 'scs-entry-missing-'));
    try {
      const self = join(tmp, 'self.js');
      writeFileSync(self, '');
      expect(fn(join(tmp, 'gone.js'), pathToFileURL(self).href)).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
