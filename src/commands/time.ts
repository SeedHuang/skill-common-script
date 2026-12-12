import type { Command } from 'commander';
import { ok } from '@seedhuang/retro-skills-utils/cli/envelope';

/**
 * 把时刻格式化为 HH:MM:SS（本地时区）。
 * 为什么要有它：agent 无内置时钟，账本里的时间必须经工具取，防凭感觉填。
 */
export function formatTime(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** 本地时区 YYYY-MM-DD HH:MM:SS。 */
export function formatDateTime(date: Date = new Date()): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${formatTime(date)}`;
}

/** 机器可读时刻：iso / datetime / epoch（秒）。 */
export function timeData(date: Date = new Date()): { iso: string; datetime: string; epoch: number } {
  return { iso: date.toISOString(), datetime: formatDateTime(date), epoch: Math.floor(date.getTime() / 1000) };
}

export function registerTimeCommand(program: Command): void {
  program
    .command('time')
    .description('输出当前时间（默认 HH:MM:SS）')
    .option('--datetime', '输出 YYYY-MM-DD HH:MM:SS')
    .option('--iso', '输出 ISO 8601')
    .option('--json', '以 JSON 信封输出 {iso,datetime,epoch}', false)
    .action((options: { datetime?: boolean; iso?: boolean; json?: boolean }) => {
      const now = new Date();
      if (options.json) {
        console.log(JSON.stringify(ok(timeData(now)), null, 2));
        return;
      }
      if (options.iso) {
        console.log(now.toISOString());
        return;
      }
      if (options.datetime) {
        console.log(formatDateTime(now));
        return;
      }
      console.log(formatTime(now));
    });
}
