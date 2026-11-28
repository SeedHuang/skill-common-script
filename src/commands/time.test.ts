import { describe, expect, it } from 'vitest';
import { formatDateTime, formatTime, timeData } from './time.js';

describe('formatTime', () => {
  it('补零到 HH:MM:SS', () => {
    expect(formatTime(new Date(2026, 0, 2, 3, 4, 5))).toBe('03:04:05');
  });

  it('两位数原样输出', () => {
    expect(formatTime(new Date(2026, 9, 20, 14, 0, 0))).toBe('14:00:00');
  });

  it('输出恒为 8 个字符', () => {
    expect(formatTime(new Date(2026, 11, 31, 23, 59, 59))).toHaveLength(8);
  });
});

describe('formatDateTime / timeData', () => {
  it('formatDateTime 输出本地日期时间', () => {
    expect(formatDateTime(new Date(2026, 0, 2, 3, 4, 5))).toBe('2026-01-02 03:04:05');
  });

  it('timeData 给 iso / datetime / epoch（秒）', () => {
    const date = new Date(2026, 0, 2, 3, 4, 5);
    expect(timeData(date)).toEqual({
      iso: date.toISOString(),
      datetime: '2026-01-02 03:04:05',
      epoch: Math.floor(date.getTime() / 1000),
    });
  });
});
