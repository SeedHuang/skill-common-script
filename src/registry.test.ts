import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProgram } from './program.js';

function captureLog(): () => string {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  return () => log.mock.calls.map((call) => call.join(' ')).join('\n');
}

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

describe('scs registry', () => {
  it('lists groups and group commands', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'list', '--json']);
    const groups = JSON.parse(output()) as Array<{ name: string; count: number }>;
    expect(groups.map((g) => g.name)).toEqual(['check', 'common', 'doc', 'eval', 'ledger', 'measure']);

    vi.restoreAllMocks();
    const second = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'list', 'check', '--json']);
    const commands = JSON.parse(second()) as Array<{ name: string }>;
    expect(commands.map((c) => c.name)).toContain('observable');
    expect(commands.map((c) => c.name)).toContain('criteria-engine');

    vi.restoreAllMocks();
    const third = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'list', 'doc', '--json']);
    const docCommands = JSON.parse(third()) as Array<{ name: string }>;
    expect(docCommands.map((c) => c.name).sort()).toEqual(['init', 'migrate', 'name', 'new', 'rename', 'tree']);
  });

  it('returns the command spec through help --json', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'help', 'check', 'observable', '--json']);
    const entry = JSON.parse(output()) as {
      spec: { group: string; name: string; returns: { type: string }; exitCodes: Record<string, string> };
      params: Array<{ name: string }>;
    };
    expect(entry.spec.group).toBe('check');
    expect(entry.spec.name).toBe('observable');
    expect(entry.spec.returns.type).toBe('json');
    expect(entry.spec.exitCodes['0']).toBeTruthy();
    expect(entry.params.map((p) => p.name)).toContain('root');
  });

  it('returns the command spec through help --json for a top-level command', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'help', 'time', '--json']);
    const entry = JSON.parse(output()) as {
      group: string;
      name: string;
      spec: { group: string; name: string };
    };
    expect(entry.group).toBe('common');
    expect(entry.name).toBe('time');
    expect(entry.spec.name).toBe('time');
  });

  it('help --json still resolves by group/name (common time)', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'help', 'common', 'time', '--json']);
    const entry = JSON.parse(output()) as { group: string; name: string };
    expect(entry.group).toBe('common');
    expect(entry.name).toBe('time');
  });

  it('list unknown group --json emits a USAGE envelope', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'list', 'nope', '--json']);
    const env = JSON.parse(output()) as { ok: boolean; code: string };
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(process.exitCode).toBe(2);
  });

  it('doctor validates self-description completeness', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'doctor']);
    expect(output()).toContain('doctor ok');
    expect(process.exitCode).toBe(0);
  });

  it('version --json exposes the skill version contract', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'version', '--json']);
    const version = JSON.parse(output()) as { name: string; version: string; node: string; minSkillVersion: string };
    expect(version.name).toBe('scs');
    expect(version.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(version.node).toMatch(/^v\d+/);
    expect(version.minSkillVersion).toBe(version.version);
  });

  it('time --json emits the envelope with iso / datetime / epoch', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'time', '--json']);
    const env = JSON.parse(output()) as { ok: boolean; data: { iso: string; datetime: string; epoch: number } };
    expect(env.ok).toBe(true);
    expect(env.data.iso).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(env.data.datetime).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(typeof env.data.epoch).toBe('number');
  });

  it('ledger gate --json emits a USAGE envelope for missing input', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'ledger', 'gate', 'missing.md', '--json']);
    const env = JSON.parse(output()) as { ok: boolean; code: string };
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(process.exitCode).toBe(2);
  });

  it('check landings --json emits a USAGE envelope without --ledger', async () => {
    const output = captureLog();
    await createProgram().parseAsync(['node', 'scs', 'check', 'landings', '--json']);
    const env = JSON.parse(output()) as { ok: boolean; code: string };
    expect(env.ok).toBe(false);
    expect(env.code).toBe('USAGE');
    expect(process.exitCode).toBe(2);
  });
});
