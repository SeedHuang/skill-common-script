/** 统一 JSON 信封：成功 {ok,code,data,warnings}；失败 {ok:false,code,errors}。 */
export function jsonEnvelope(code: number | string, data: unknown, errors: string[] = []): string {
  if (typeof code === 'string') {
    return JSON.stringify({ ok: true, code, data, warnings: [] }, null, 2);
  }
  if (code === 0) {
    return JSON.stringify({ ok: true, code: 'OK', data, warnings: [] }, null, 2);
  }
  return JSON.stringify(
    { ok: false, code: code === 2 ? 'USAGE' : 'CHECK_FAILED', data, errors: errors.map((message) => ({ message })) },
    null,
    2,
  );
}
