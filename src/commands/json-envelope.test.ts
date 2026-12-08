import { describe, expect, it } from 'vitest';
import { jsonEnvelope } from './json-envelope.js';

describe('jsonEnvelope', () => {
  it('字符串 code 走成功通道并原样透出', () => {
    const j = JSON.parse(jsonEnvelope('NO_MATCH', { total: 0 }));
    expect(j).toEqual({ ok: true, code: 'NO_MATCH', data: { total: 0 }, warnings: [] });
  });

  it('0 映射 OK', () => {
    expect(JSON.parse(jsonEnvelope(0, null)).code).toBe('OK');
  });

  it('2 映射 USAGE 且带 errors', () => {
    const j = JSON.parse(jsonEnvelope(2, null, ['bad']));
    expect(j).toEqual({ ok: false, code: 'USAGE', data: null, errors: [{ message: 'bad' }] });
  });

  it('其他数字映射 CHECK_FAILED', () => {
    expect(JSON.parse(jsonEnvelope(1, null, ['x'])).code).toBe('CHECK_FAILED');
  });
});
