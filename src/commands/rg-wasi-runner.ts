/**
 * WASI ripgrep 执行层：把 `bin/rg.wasm` 当作独立进程跑起来。
 * 为什么单独起一个进程：wasm 直接写宿主 fd，且 `wasi.start()` 会接管退出码，
 * 放子进程里跑才不会污染当前 CLI 进程的 stdout / 退出码。
 */
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WASI } from 'node:wasi';

type HostFn = (...args: any[]) => number;

export type Dirent = { d_next: number; d_ino: number; d_type: number; name: string };

/** WASI preview1 errno 编号（不是宿主 errno）。 */
const WASI_EACCES = 2;
const WASI_EBADF = 8;
const WASI_ENOENT = 44;
const WASI_ENOSYS = 52;
const WASI_EPERM = 63;

/**
 * WASI preview1 `dirent.d_type` 取值，按 `__wasi_filetype_t` 定义逐个列出。
 * 注意与 POSIX 的 `DT_*` 不同：WASI 的 1 是块设备、3 才是目录，照 POSIX 写成 1 会让 walker 不递归。
 */
export const DT_UNKNOWN = 0;
export const DT_BLOCK_DEVICE = 1;
export const DT_CHARACTER_DEVICE = 2;
export const DT_DIRECTORY = 3;
export const DT_REGULAR_FILE = 4;
export const DT_SOCKET = 6;
export const DT_SYMBOLIC_LINK = 7;

const WASM_SPEC = '@ai-ecoverse/wasi-ripgrep/bin/rg.wasm';
const INSTALL_HINT = 'npm i @ai-ecoverse/wasi-ripgrep@16.0.0-1';

/** d_type 按「不跟随链接」语义给：链接本身就是 DT_SYMBOLIC_LINK，由 walker 自己决定是否跟。 */
export function direntsOf(dir: string): Dirent[] {
  const out: Dirent[] = [];
  readdirSync(dir).forEach((name, index) => {
    let type = DT_UNKNOWN;
    try {
      const st = lstatSync(resolve(dir, name));
      type = st.isSymbolicLink()
        ? DT_SYMBOLIC_LINK
        : st.isDirectory()
          ? DT_DIRECTORY
          : st.isFile()
            ? DT_REGULAR_FILE
            : DT_UNKNOWN;
    } catch {
      type = DT_UNKNOWN;
    }
    out.push({ d_next: index + 1, d_ino: index + 1, d_type: type, name });
  });
  return out;
}

/**
 * 把 guest 相对路径解析成宿主路径，并保证不越出 preopen 根。
 * WASI 里 `/sub` 仍是 preopen 内的相对路径，所以先去掉前导 `/`；
 * 越界（`../x`、跨盘符）返回 null，由调用方转成 EPERM，不静默放行。
 * 字符串在根内不代表真实路径也在根内：根里一个指向外部的 junction / 符号链接就能穿沙箱，
 * 因此解析出目标后再比一次 realpath；目标不存在时无法 realpath，退化为上面的字符串校验。
 */
export function resolveInPreopen(base: string, rel: string): string | null {
  const cleaned = rel.replace(/^\/+/, '');
  const target = resolve(base, cleaned === '' ? '.' : cleaned);
  const back = relative(base, target);
  if (back !== '' && (back.startsWith('..') || isAbsolute(back))) return null;

  let baseReal: string;
  try {
    baseReal = realpathSync.native(base);
  } catch {
    return target;
  }
  let targetReal: string;
  try {
    targetReal = realpathSync.native(target);
  } catch {
    // 目标（或其中一段）不存在：没有真实路径可比，按字符串校验的结论放行。
    return target;
  }
  const realBack = relative(baseReal, targetReal);
  if (realBack === '') return target;
  if (realBack.startsWith('..') || isAbsolute(realBack)) return null;
  return target;
}

/**
 * Node 的 WASI 在 Windows 上 `fd_readdir` 返回 ENOSYS(52)，ripgrep 因此无法遍历目录
 * （报 `IO error for operation on .: Function not implemented`）。这里用宿主 fs 补一个实现：
 * 靠 fd_prestat_dir_name / path_open / fd_close 维护 fd → 宿主目录的映射，再按 WASI dirent 布局写回线性内存。
 *
 * 垫片不是无条件覆盖：第一次 `fd_readdir` 调用先转发给原生实现，只有原生回 ENOSYS 才接管；
 * 原生实现可用（将来的 Node）则一直透传，避免静默劣化。探测结论只在 `SCS_RG_DEBUG` 打开时输出。
 */
export function installReaddirShim(
  ns: Record<string, HostFn>,
  root: string,
  getMemory: () => { buffer: ArrayBuffer } | undefined,
  onDebug: (message: string) => void,
): void {
  const dirOfFd = new Map<number, string>();
  const view = (): DataView => new DataView(getMemory()!.buffer);
  const bytes = (): Uint8Array => new Uint8Array(getMemory()!.buffer);
  const readString = (ptr: number, len: number): string =>
    Buffer.from(bytes().subarray(ptr, ptr + len)).toString('utf8');

  const realPrestatDirName = ns['fd_prestat_dir_name'];
  if (realPrestatDirName !== undefined) {
    ns['fd_prestat_dir_name'] = (fd: number, path: number, len: number) => {
      const code = realPrestatDirName(fd, path, len);
      if (code === 0) dirOfFd.set(fd, root);
      return code;
    };
  }

  const realPathOpen = ns['path_open'];
  if (realPathOpen !== undefined) {
    ns['path_open'] = (
      fd: number,
      dirflags: number,
      path: number,
      pathLen: number,
      oflags: number,
      rightsBase: number,
      rightsInheriting: number,
      fdflags: number,
      out: number,
    ) => {
      const rel = readString(path, pathLen);
      const base = dirOfFd.get(fd);
      const target = base === undefined ? null : resolveInPreopen(base, rel);
      if (base !== undefined && target === null) {
        onDebug(`path_open 越出 preopen：${rel}`);
        return WASI_EPERM;
      }
      const code = realPathOpen(
        fd,
        dirflags,
        path,
        pathLen,
        oflags,
        rightsBase,
        rightsInheriting,
        fdflags,
        out,
      );
      if (code === 0 && target !== null) dirOfFd.set(view().getUint32(out, true), target);
      return code;
    };
  }

  const realFdClose = ns['fd_close'];
  if (realFdClose !== undefined) {
    ns['fd_close'] = (fd: number) => {
      const code = realFdClose(fd);
      dirOfFd.delete(fd);
      return code;
    };
  }

  const realReaddir = ns['fd_readdir'];
  let nativeWorks: boolean | null = null;

  ns['fd_readdir'] = (fd: number, buf: number, bufLen: number, cookie: number, bufused: number) => {
    if (nativeWorks === null) {
      const code = realReaddir === undefined ? WASI_ENOSYS : realReaddir(fd, buf, bufLen, cookie, bufused);
      nativeWorks = code !== WASI_ENOSYS;
      onDebug(
        nativeWorks
          ? `原生 fd_readdir 可用（首次返回 ${code}），不启用垫片`
          : `原生 fd_readdir 返回 ENOSYS(${WASI_ENOSYS})，启用宿主 fs 垫片`,
      );
      if (nativeWorks) return code;
    }
    if (nativeWorks) return realReaddir!(fd, buf, bufLen, cookie, bufused);

    const dir = dirOfFd.get(fd);
    if (dir === undefined) return WASI_EBADF;
    let entries: Dirent[];
    try {
      entries = direntsOf(dir);
    } catch (error) {
      return (error as { code?: string }).code === 'ENOENT' ? WASI_ENOENT : WASI_EACCES;
    }
    let used = 0;
    for (let i = Number(cookie); i < entries.length; i += 1) {
      const entry = entries[i];
      if (entry === undefined) break;
      const name = Buffer.from(entry.name, 'utf8');
      const raw = Buffer.alloc(24 + name.length);
      raw.writeUInt32LE(entry.d_next, 0);
      raw.writeUInt32LE(0, 4);
      raw.writeUInt32LE(entry.d_ino, 8);
      raw.writeUInt32LE(0, 12);
      raw.writeUInt32LE(name.length, 16);
      raw.writeUInt8(entry.d_type, 20);
      name.copy(raw, 24);
      const room = bufLen - used;
      const written = Math.min(room, raw.length);
      raw.copy(bytes(), buf + used, 0, written);
      used += written;
      if (written < raw.length) break;
    }
    view().setUint32(bufused, used, true);
    return 0;
  };
}

/** tsconfig 的 lib 只有 ES2022（没有 DOM），WebAssembly 的全局类型得自己声明一下。 */
interface WasmApi {
  instantiate(
    bytes: Uint8Array,
    imports: object,
  ): Promise<{ instance: { exports: Record<string, unknown> } }>;
}

/**
 * 沙箱补偿参数：把搜索根 preopen 成 `/` 之后，ripgrep 无法向上探测 `.git`，会误判「不在 git 仓库」
 * 而整体放弃 `.gitignore`。`--no-require-git` 去掉该前提，让忽略规则在 WASI 沙箱内仍然生效。
 * 覆盖范围仅限 `--root` 自身及以下的 `.gitignore`：祖先目录的忽略规则不在沙箱里，读不到（需要时把
 * `--root` 指到仓库根）；`--no-ignore` 仍然可以显式关掉全部忽略规则。
 */
const SANDBOX_RG_ARGS = ['--no-require-git'];

async function main(): Promise<void> {
  const require = createRequire(import.meta.url);
  const debugEnabled = (process.env['SCS_RG_DEBUG'] ?? '') !== '';
  const debug = (message: string): void => {
    if (debugEnabled) console.error(`[rg-wasi-runner] ${message}`);
  };

  const [rootArg, ...rgArgs] = process.argv.slice(2);
  if (rootArg === undefined) {
    console.error('usage: rg-wasi-runner <root> <rg args...>');
    process.exit(2);
  }
  const root = resolve(rootArg);

  let wasmPath: string;
  try {
    wasmPath = require.resolve(WASM_SPEC);
  } catch {
    console.error(`WASM 引擎不可用：依赖缺失，无法解析 ${WASM_SPEC}。请先安装：${INSTALL_HINT}`);
    process.exit(2);
  }

  const wasi = new WASI({
    version: 'preview1',
    args: ['rg', ...SANDBOX_RG_ARGS, ...rgArgs],
    preopens: { '/': root },
    returnOnExit: true,
  });

  const importObject = wasi.getImportObject() as unknown as Record<string, Record<string, HostFn>>;
  const wasiNs = importObject['wasi_snapshot_preview1'];
  let memory: { buffer: ArrayBuffer } | undefined;
  if (wasiNs !== undefined) installReaddirShim(wasiNs, root, () => memory, debug);

  const wasm = (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly;
  const { instance } = await wasm.instantiate(readFileSync(wasmPath), importObject);
  memory = instance.exports['memory'] as { buffer: ArrayBuffer };
  process.exitCode = wasi.start(instance);
}

/**
 * 直接执行才起 wasm；被测试 import 时只拿导出，不跑宿主。
 * 入口判定必须走 realpath：ESM 的 `import.meta.url` 是真实路径，`argv[1]` 是调用路径，
 * 经 junction / symlink 调用时字符串不等，直接比会让 runner 静默不执行。
 * 任一侧 realpath 失败按「已执行」处理，不静默跳过。
 * （与 `src/index.ts` 的 `isDirectInvocation` 同实现，两处都不能省。）
 */
export function isDirectInvocation(entry: string | undefined, moduleUrl: string): boolean {
  if (entry === undefined) return false;
  const realOrNull = (path: string): string | null => {
    try {
      return realpathSync.native(path);
    } catch {
      return null;
    }
  };
  const selfReal = realOrNull(fileURLToPath(moduleUrl));
  const entryReal = realOrNull(resolve(entry));
  if (selfReal === null || entryReal === null) return true;
  return pathToFileURL(selfReal).href === pathToFileURL(entryReal).href;
}

if (isDirectInvocation(process.argv[1], import.meta.url)) await main();
