import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Command } from 'commander';
import { jsonEnvelope } from './json-envelope.js';

export type StampKind = 'datetime14' | 'date' | 'free';
export type LayoutKind = 'dir-index' | 'dir-fixed' | 'file' | 'free';

export interface DocRule {
  dir: string;
  stamp: StampKind;
  layout: LayoutKind;
  index?: string;
  file?: string;
}

export interface DocConfig {
  rules: DocRule[];
  skipDirs?: string[];
  skipRefFiles?: string[];
  skipRefPaths?: string[];
}

export interface DocResult {
  code: 0 | 1 | 2;
  out: string[];
  err: string[];
  result?: unknown;
}

interface Finding {
  rel: string;
  kind: string;
  expect: string;
  suggest?: string;
}

// 默认配置：标准 docs 布局。scs 不写死任何具体仓，仓里可用 doc-placement.json 覆盖。
// skipRefPaths 不进默认值：它按仓布局而变（守 scs 默认值不得指向具体仓）。
export const DEFAULT_CONFIG: DocConfig = {
  rules: [
    { dir: 'docs/prd', stamp: 'datetime14', layout: 'dir-index', index: 'index.md' },
    { dir: 'docs/research', stamp: 'datetime14', layout: 'dir-index', index: 'index.md' },
    { dir: 'docs/handoffs', stamp: 'date', layout: 'file' },
    { dir: 'docs/superpowers/specs', stamp: 'date', layout: 'file' },
    { dir: 'docs/superpowers/plans', stamp: 'date', layout: 'file' },
    { dir: 'docs/devworkflows', stamp: 'datetime14', layout: 'dir-fixed', file: 'gate-record.md' },
    { dir: 'docs/reports', stamp: 'free', layout: 'free' },
  ],
  skipDirs: ['node_modules', '.git', '.session', 'tmp', 'dist', 'output'],
  skipRefFiles: ['*-transcript.md', 'userconversation.md', '*.log'],
};

const CONFIG_NAME = 'doc-placement.json';
const STAMP_FILE_RE = /^\d{14}-[a-z0-9][a-z0-9-]*\.md$/;
const DATE_FILE_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*\.md$/;
// 宽松判据：只判断「有没有戳」（migrate 跳过已带戳目录用）。严格判据按 rule.stamp 分开，见下两行。
const STAMP_DIR_RE = /^(\d{14}|\d{4}-\d{2}-\d{2})-/;
const STAMP_DIR_STRICT_RE = /^\d{14}-[a-z0-9][a-z0-9-]*$/;
const DATE_DIR_STRICT_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/;
const BAD_NAME_RE = /[\u3400-\u9fff\s_]/;
const KEBAB_RE = /^[a-z0-9][a-z0-9-]*$/;
const SINGLETON_RE = /^(README|index|overview)\.md$|^[a-z0-9-]+-index\.md$/;
const STAMP_KINDS = new Set<string>(['datetime14', 'date', 'free']);
const LAYOUT_KINDS = new Set<string>(['dir-index', 'dir-fixed', 'file', 'free']);

const toPosix = (p: string): string => p.replace(/\\/g, '/');
const pad = (n: number): string => String(n).padStart(2, '0');

export function fmt14(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function stampOf(abs: string): Date {
  const st = statSync(abs);
  return st.birthtimeMs > 0 ? new Date(st.birthtimeMs) : new Date(st.ctimeMs);
}

// 只跳符号链接：跟随会扫到仓外 / 递归环（spec §11.7）。
function walkFiles(dir: string, opts: { include?: RegExp; skipDirs?: string[] } = {}): string[] {
  const out: string[] = [];
  const skip = new Set(opts.skipDirs ?? DEFAULT_CONFIG.skipDirs ?? []);
  const walk = (d: string): void => {
    let entries: import('node:fs').Dirent[];
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (skip.has(e.name)) continue;
        walk(join(d, e.name));
      } else if (!opts.include || opts.include.test(e.name)) {
        out.push(join(d, e.name));
      }
    }
  };
  walk(dir);
  return out;
}

function globToRe(glob: string): RegExp {
  const escaped = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\*/g, '.*')}$`);
}

// 所有入参路径解析后都必须落在 --root 内（spec §11.7），越界一律 exit 2。
function insideRoot(root: string, abs: string): boolean {
  const rel = relative(root, abs);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function requireInside(root: string, abs: string, what: string): void {
  if (!insideRoot(root, abs)) throw new Error(`${what}必须落在 --root 内：${toPosix(abs)}`);
}

// 配置合法性（fail-closed，S3）：非法一律整份拒绝，不加载部分规则。
function validateRules(rules: unknown[], abs: string): DocRule[] {
  rules.forEach((raw, i) => {
    const bad = (why: string): never => {
      throw new Error(`配置规则不合法：第 ${i + 1} 条 ${why}（${abs}）`);
    };
    if (!raw || typeof raw !== 'object') bad('不是对象');
    const rule = raw as Partial<DocRule>;
    if (typeof rule.dir !== 'string' || rule.dir.trim() === '') bad('缺 dir');
    const dir = String(rule.dir);
    if (toPosix(dir).split('/').includes('..')) bad(`dir 含 ..（${dir}）`);
    if (!STAMP_KINDS.has(String(rule.stamp))) bad(`stamp 非法（${String(rule.stamp)}）`);
    if (!LAYOUT_KINDS.has(String(rule.layout))) bad(`layout 非法（${String(rule.layout)}）`);
  });
  return rules as DocRule[];
}

function parseConfig(abs: string): DocConfig {
  const parsed = JSON.parse(readFileSync(abs, 'utf8')) as Partial<DocConfig>;
  if (!parsed || !Array.isArray(parsed.rules)) throw new Error(`配置缺 rules 数组：${abs}`);
  return {
    rules: validateRules(parsed.rules, abs),
    ...(parsed.skipDirs ? { skipDirs: parsed.skipDirs } : {}),
    ...(parsed.skipRefFiles ? { skipRefFiles: parsed.skipRefFiles } : {}),
    ...(parsed.skipRefPaths ? { skipRefPaths: parsed.skipRefPaths } : {}),
  };
}

// 缺配置时：显式 --config 不存在 → 报错；默认位置不存在 → 自动生成默认配置再继续。
function ensureConfig(root: string, configPath?: string): { config: DocConfig; note?: string } {
  if (configPath) {
    const abs = resolve(root, configPath);
    requireInside(root, abs, '--config ');
    if (!existsSync(abs)) throw new Error(`配置不存在：${abs}`);
    return { config: parseConfig(abs) };
  }
  const abs = join(root, CONFIG_NAME);
  if (existsSync(abs)) return { config: parseConfig(abs) };
  try {
    writeFileSync(abs, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`, 'utf8');
    return { config: DEFAULT_CONFIG, note: `未找到配置，已生成默认：${toPosix(relative(root, abs))}` };
  } catch {
    return { config: DEFAULT_CONFIG, note: `未找到配置且无法写入，使用内置默认：${toPosix(relative(root, abs))}` };
  }
}

export function findRule(config: DocConfig, rel: string): DocRule | undefined {
  const norm = toPosix(rel).replace(/\/+$/, '');
  let best: DocRule | undefined;
  for (const rule of config.rules) {
    const d = toPosix(rule.dir).replace(/\/+$/, '');
    if (norm === d || norm.startsWith(`${d}/`)) {
      if (!best || d.length > toPosix(best.dir).length) best = rule;
    }
  }
  return best;
}

function hasStampedAncestor(rel: string): boolean {
  return toPosix(rel).split('/').slice(0, -1).some((s) => STAMP_DIR_RE.test(s));
}

export function suggestName(rule: DocRule, name: string, at: Date): string {
  const clean = name.endsWith('.md') ? name : `${name}.md`;
  if (rule.stamp === 'datetime14') return `${fmt14(at)}-${clean}`;
  if (rule.stamp === 'date') return `${fmtDate(at)}-${clean}`;
  return clean;
}

export function judgeFile(abs: string, root: string, config: DocConfig): Finding | null {
  const rel = toPosix(relative(root, abs));
  const name = basename(abs);
  if (!name.endsWith('.md')) return null;
  if (BAD_NAME_RE.test(name)) return { rel, kind: 'generic', expect: '禁中文 / 空格 / 下划线' };
  if (SINGLETON_RE.test(name)) return null;
  const rule = findRule(config, dirname(rel));
  if (!rule || rule.layout === 'free' || rule.stamp === 'free') return null;
  if (hasStampedAncestor(rel)) return null;
  if (rule.layout === 'dir-index' || rule.layout === 'dir-fixed') {
    return { rel, kind: 'loose', expect: `${rule.dir}/<时间戳-主题>/${rule.index ?? rule.file ?? 'index.md'}` };
  }
  const re = rule.stamp === 'datetime14' ? STAMP_FILE_RE : DATE_FILE_RE;
  if (re.test(name)) return null;
  return {
    rel,
    kind: 'stamp',
    expect: rule.stamp === 'datetime14' ? 'YYYYMMDDHHmmss-<主题>.md' : 'YYYY-MM-DD-<主题>.md',
    suggest: suggestName(rule, name, stampOf(abs)),
  };
}

export function checkTree(targetRel: string, root: string, config: DocConfig): Finding[] {
  const findings: Finding[] = [];
  const target = resolve(root, targetRel);
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    return [{ rel: toPosix(targetRel), kind: 'missing', expect: '目录存在' }];
  }
  const tRel = toPosix(relative(root, target));
  // target 本身就是规则下的具体文档目录时也要校验它自己，否则 `tree --dir <某个 PRD 目录>` 等于空跑。
  if (tRel !== '') {
    const owner = findRule(config, tRel);
    const ownerRel = owner ? toPosix(owner.dir).replace(/\/+$/, '') : '';
    if (owner && owner.layout !== 'free' && owner.stamp !== 'free' && ownerRel !== tRel) {
      const dirRe = owner.stamp === 'date' ? DATE_DIR_STRICT_RE : STAMP_DIR_STRICT_RE;
      const name = basename(tRel);
      if (!dirRe.test(name)) {
        const at = stampOf(target);
        findings.push({
          rel: `${tRel}/`,
          kind: 'dir-stamp',
          expect: owner.stamp === 'date' ? 'YYYY-MM-DD-<kebab-主题>/' : 'YYYYMMDDHHmmss-<kebab-主题>/',
          suggest: `${owner.stamp === 'date' ? fmtDate(at) : fmt14(at)}-${name.replace(STAMP_DIR_RE, '')}/`,
        });
      } else {
        const need = owner.layout === 'dir-index' ? (owner.index ?? 'index.md') : owner.file;
        if (need && !existsSync(join(target, need))) {
          findings.push({ rel: `${tRel}/${need}`, kind: 'dir-missing-file', expect: `目录内必须有 ${need}` });
        }
      }
    }
  }
  for (const rule of config.rules) {
    const ruleRel = toPosix(rule.dir);
    if (!(tRel === '' || ruleRel === tRel || ruleRel.startsWith(`${tRel}/`))) continue;
    const ruleAbs = resolve(root, rule.dir);
    if (!existsSync(ruleAbs) || !statSync(ruleAbs).isDirectory()) continue;
    if (rule.layout !== 'dir-index' && rule.layout !== 'dir-fixed') continue;
    if (rule.stamp === 'free') continue;
    const dirRe = rule.stamp === 'date' ? DATE_DIR_STRICT_RE : STAMP_DIR_STRICT_RE;
    for (const e of readdirSync(ruleAbs, { withFileTypes: true })) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      const childRel = `${ruleRel}/${e.name}`;
      if (!dirRe.test(e.name)) {
        const at = stampOf(join(ruleAbs, e.name));
        const bare = e.name.replace(STAMP_DIR_RE, '');
        findings.push({
          rel: `${childRel}/`,
          kind: 'dir-stamp',
          expect: rule.stamp === 'date' ? 'YYYY-MM-DD-<kebab-主题>/' : 'YYYYMMDDHHmmss-<kebab-主题>/',
          suggest: `${rule.stamp === 'date' ? fmtDate(at) : fmt14(at)}-${bare}/`,
        });
        continue;
      }
      const need = rule.layout === 'dir-index' ? (rule.index ?? 'index.md') : rule.file;
      if (need && !existsSync(join(ruleAbs, e.name, need))) {
        findings.push({ rel: `${childRel}/${need}`, kind: 'dir-missing-file', expect: `目录内必须有 ${need}` });
      }
    }
  }
  for (const f of walkFiles(target, { include: /\.md$/, skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })) {
    const v = judgeFile(f, root, config);
    if (v) findings.push(v);
  }
  return findings;
}

export function newDoc(opts: { root: string; config: DocConfig; dir: string; topic: string; template?: string }): DocResult {
  const { root, config, dir, topic, template } = opts;
  if (!KEBAB_RE.test(topic) || BAD_NAME_RE.test(topic)) {
    return { code: 2, out: [], err: [`主题名必须是 kebab-case 英文短名：${topic}`] };
  }
  if (template && !existsSync(resolve(root, template))) {
    return { code: 2, out: [], err: [`模板不存在：${template}`] };
  }
  const rule = findRule(config, dir);
  if (!rule) return { code: 2, out: [], err: [`目录不在配置里：${dir}`] };
  const now = new Date();
  const prefix = rule.stamp === 'datetime14' ? `${fmt14(now)}-` : rule.stamp === 'date' ? `${fmtDate(now)}-` : '';
  const body = template ? readFileSync(resolve(root, template), 'utf8') : '';
  let target: string;
  if (rule.layout === 'dir-index' || rule.layout === 'dir-fixed') {
    const folder = join(root, rule.dir, `${prefix}${topic}`);
    if (existsSync(folder)) return { code: 1, out: [], err: [`目标已存在：${toPosix(relative(root, folder))}`] };
    const fileName = rule.layout === 'dir-index' ? (rule.index ?? 'index.md') : (rule.file ?? 'index.md');
    target = join(folder, fileName);
    try {
      mkdirSync(folder, { recursive: true });
      writeFileSync(target, body, 'utf8');
    } catch {
      return { code: 2, out: [], err: [`无法写入：${toPosix(relative(root, target))}`] };
    }
  } else {
    target = join(root, rule.dir, `${prefix}${topic}.md`);
    if (existsSync(target)) return { code: 1, out: [], err: [`目标已存在：${toPosix(relative(root, target))}`] };
    try {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body, 'utf8');
    } catch {
      return { code: 2, out: [], err: [`无法写入：${toPosix(relative(root, target))}`] };
    }
  }
  const rel = toPosix(relative(root, target));
  return { code: 0, out: [rel], err: [], result: { path: rel } };
}

// skipRefFiles / skipRefPaths 只作用于改写：归档区与对话件不被回写，同名检测仍扫全仓。
function rewriteRefs(root: string, config: DocConfig, from: string, to: string): number {
  const skipFiles = (config.skipRefFiles ?? DEFAULT_CONFIG.skipRefFiles ?? []).map(globToRe);
  const skipPaths = (config.skipRefPaths ?? []).map(globToRe);
  let changed = 0;
  // 扫面与旧 doc-migrate 一致（md/mjs/json）：目录迁移会波及配置与数据面，只改 md 会留静默死链。
  for (const f of walkFiles(root, { include: /\.(md|mjs|json)$/, skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })) {
    const rel = toPosix(relative(root, f));
    if (skipFiles.some((re) => re.test(basename(f)))) continue;
    if (skipPaths.some((re) => re.test(rel))) continue;
    const text = readFileSync(f, 'utf8');
    if (!text.includes(from)) continue;
    writeFileSync(f, text.split(from).join(to), 'utf8');
    changed += 1;
  }
  return changed;
}

export function renameDoc(opts: { root: string; config: DocConfig; oldPath: string; newPath: string; apply: boolean }): DocResult {
  const { root, config, oldPath, newPath, apply } = opts;
  const oldAbs = resolve(root, oldPath);
  const newAbs = resolve(root, newPath);
  if (!existsSync(oldAbs)) return { code: 2, out: [], err: [`旧路径不存在：${oldPath}`] };
  if (existsSync(newAbs)) return { code: 2, out: [], err: [`新路径已存在：${newPath}`] };
  const oldName = basename(oldAbs);
  const newName = basename(newAbs);
  const skipFiles = (config.skipRefFiles ?? DEFAULT_CONFIG.skipRefFiles ?? []).map(globToRe);
  const skipPaths = (config.skipRefPaths ?? []).map(globToRe);
  const hits: { file: string; line: number; skipped: boolean }[] = [];
  for (const f of walkFiles(root, { include: /\.md$/, skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })) {
    const rel = toPosix(relative(root, f));
    const skipped = skipFiles.some((re) => re.test(basename(f))) || skipPaths.some((re) => re.test(rel));
    readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (line.includes(oldName)) hits.push({ file: rel, line: i + 1, skipped });
    });
  }
  const changes = hits.filter((h) => !h.skipped);
  const same = walkFiles(root, { skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })
    .map((f) => toPosix(relative(root, f)))
    .filter((rel) => rel !== toPosix(relative(root, oldAbs)) && basename(rel) === oldName);
  if (same.length > 0) {
    return { code: 1, out: [], err: [`仓库内有 ${same.length} 个同名文件，按文件名匹配会改错引用：${same.join(', ')}`] };
  }
  if (!apply) {
    return {
      code: 0,
      out: [`[DRY-RUN] ${oldName} → ${newName}：命中 ${changes.length} 处 / 跳过 ${hits.length - changes.length} 处`, ...changes.map((h) => `  ${h.file}:${h.line}`)],
      err: [],
      result: { hits },
    };
  }
  const touched = [...new Set(changes.map((h) => h.file))];
  const rewrite = (from: string, to: string): void => {
    for (const rel of touched) {
      const abs = resolve(root, rel);
      writeFileSync(abs, readFileSync(abs, 'utf8').split(from).join(to), 'utf8');
    }
  };
  mkdirSync(dirname(newAbs), { recursive: true });
  try {
    // 先改名、后回写；回写失败把名字改回去，避免「引用已改、文件未动」。
    renameSync(oldAbs, newAbs);
  } catch (e) {
    return { code: 2, out: [], err: [`改名失败：${e instanceof Error ? e.message : String(e)}`] };
  }
  try {
    rewrite(oldName, newName);
  } catch (e) {
    try {
      renameSync(newAbs, oldAbs);
    } catch {
      // 回滚也失败：保持现状交人工，不掩盖首个错误
    }
    return { code: 2, out: [], err: [`回写失败：${e instanceof Error ? e.message : String(e)}`] };
  }
  const out = [`已改名 ${oldName} → ${newName}（改写 ${changes.length} 处）`];
  // rename 只改 .md（旧口径）：其余代码 / 数据面仍有旧名时给提示，不静默留死链。
  const leftover = walkFiles(root, { include: /\.(mjs|json|ts)$/, skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })
    .map((f) => toPosix(relative(root, f)))
    .filter((rel) => {
      try {
        return readFileSync(resolve(root, rel), 'utf8').includes(oldName);
      } catch {
        return false;
      }
    });
  if (leftover.length > 0) {
    out.push(`提示：${leftover.length} 个 mjs/json/ts 文件仍含旧名，需人工确认（${leftover.slice(0, 5).join(', ')}）`);
  }
  return { code: 0, out, err: [], result: { hits } };
}

interface MigrateTask {
  from: string;
  to: string;
  kind: 'dir' | 'file' | 'file-to-dir';
}

export function migrateDocs(opts: { root: string; config: DocConfig; dirs: string[]; apply: boolean }): DocResult {
  const { root, config, dirs, apply } = opts;
  const tasks: MigrateTask[] = [];
  const skipped: { rel: string; why: string }[] = [];
  for (const dir of dirs) {
    const rule = findRule(config, dir);
    if (!rule) {
      skipped.push({ rel: dir, why: '不在配置里' });
      continue;
    }
    // --dir 就是扫描根：不再悄悄扩张到 rule.dir；已是带戳目录则只提示去处理父目录。
    const relDir = toPosix(dir).replace(/\/+$/, '');
    if (STAMP_DIR_RE.test(basename(relDir))) {
      skipped.push({ rel: dir, why: '已是带戳目录：迁移只处理其父目录' });
      continue;
    }
    const abs = resolve(root, relDir);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) {
      skipped.push({ rel: relDir, why: '目录不存在' });
      continue;
    }
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (rule.layout !== 'dir-index' && rule.layout !== 'dir-fixed') continue;
        if (STAMP_DIR_RE.test(e.name)) continue;
        if (BAD_NAME_RE.test(e.name)) {
          skipped.push({ rel: `${relDir}/${e.name}/`, why: '需人工起名：含中文 / 空格 / 下划线' });
          continue;
        }
        const at = stampOf(join(abs, e.name));
        const prefix = rule.stamp === 'date' ? fmtDate(at) : fmt14(at);
        tasks.push({ from: `${relDir}/${e.name}/`, to: `${relDir}/${prefix}-${e.name}/`, kind: 'dir' });
        continue;
      }
      if (!e.isFile() || !e.name.endsWith('.md')) continue;
      if (SINGLETON_RE.test(e.name)) {
        skipped.push({ rel: `${relDir}/${e.name}`, why: '单份确定版 / 索引，不进迁移' });
        continue;
      }
      if (rule.layout === 'dir-index') {
        const base = e.name.replace(/\.md$/, '');
        // 旧实现会在这里列 skipped；静默迁会造出中文 / 大写目录名，gate 无法自愈。
        if (BAD_NAME_RE.test(base) || !KEBAB_RE.test(base)) {
          skipped.push({ rel: `${relDir}/${e.name}`, why: '需人工起名：含非 kebab 字符（中文 / 空格 / 下划线 / 大写）' });
          continue;
        }
        const dirName = STAMP_DIR_RE.test(base)
          ? base
          : `${rule.stamp === 'date' ? fmtDate(stampOf(join(abs, e.name))) : fmt14(stampOf(join(abs, e.name)))}-${base}`;
        tasks.push({ from: `${relDir}/${e.name}`, to: `${relDir}/${dirName}/${rule.index ?? 'index.md'}`, kind: 'file-to-dir' });
      } else if (rule.layout === 'file') {
        if (judgeFile(join(abs, e.name), root, config) === null) continue;
        if (BAD_NAME_RE.test(e.name)) {
          skipped.push({ rel: `${relDir}/${e.name}`, why: '需人工起名：含中文 / 空格 / 下划线' });
          continue;
        }
        const same = walkFiles(root, { skipDirs: config.skipDirs ?? DEFAULT_CONFIG.skipDirs })
          .map((f) => toPosix(relative(root, f)))
          .filter((rel) => rel !== `${relDir}/${e.name}` && basename(rel) === e.name);
        if (same.length > 0) {
          skipped.push({ rel: `${relDir}/${e.name}`, why: `仓库内有 ${same.length} 个同名文件，按文件名匹配会改错引用` });
          continue;
        }
        const at = stampOf(join(abs, e.name));
        const prefix = rule.stamp === 'date' ? fmtDate(at) : fmt14(at);
        tasks.push({ from: `${relDir}/${e.name}`, to: `${relDir}/${prefix}-${e.name}`, kind: 'file' });
      }
    }
  }
  if (!apply) {
    return {
      code: 0,
      out: [`[DRY-RUN] 迁移 ${tasks.length} 项 / 跳过 ${skipped.length} 项`, ...tasks.map((t) => `  ${t.from} → ${t.to}`)],
      err: [],
      result: { tasks, skipped },
    };
  }
  // 目标已存在不覆盖：转 skipped（why = 目标已存在），有冲突即 exit 1。
  const conflicts: { rel: string; why: string }[] = [];
  for (const t of tasks) {
    const toAbs = resolve(root, t.to);
    if (existsSync(toAbs)) {
      conflicts.push({ rel: t.to, why: '目标已存在' });
      continue;
    }
    const refFrom = t.kind === 'file' ? basename(t.from) : t.from;
    const refTo = t.kind === 'file' ? basename(t.to) : t.to;
    try {
      // 先改名、后回写：改名失败时文件原封不动；回写失败再把名字改回去，避免「引用已改、文件未动」。
      if (t.kind === 'file-to-dir') mkdirSync(dirname(toAbs), { recursive: true });
      renameSync(resolve(root, t.from), toAbs);
    } catch (e) {
      conflicts.push({ rel: t.to, why: `改名失败：${e instanceof Error ? e.message : String(e)}` });
      continue;
    }
    try {
      rewriteRefs(root, config, refFrom, refTo);
    } catch (e) {
      try {
        renameSync(toAbs, resolve(root, t.from));
      } catch {
        // 回滚也失败：保持现状交人工，不掩盖首个错误
      }
      conflicts.push({ rel: t.to, why: `回写失败：${e instanceof Error ? e.message : String(e)}` });
    }
  }
  const allSkipped = [...skipped, ...conflicts];
  return {
    code: conflicts.length > 0 ? 1 : 0,
    out: [`已迁移 ${tasks.length - conflicts.length} 项 / 跳过 ${allSkipped.length} 项`],
    err: conflicts.map((c) => `目标已存在：${c.rel}`),
    result: { tasks, skipped: allSkipped },
  };
}

export function initConfig(root: string, force: boolean): DocResult {
  const abs = join(root, CONFIG_NAME);
  if (existsSync(abs) && !force) return { code: 1, out: [], err: [`配置已存在：${abs}（--force 覆盖）`] };
  const rel = toPosix(relative(root, abs));
  try {
    writeFileSync(abs, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`, 'utf8');
  } catch {
    return { code: 2, out: [], err: [`无法写入：${rel}`] };
  }
  return { code: 0, out: [`已生成 ${rel}`], err: [], result: { path: rel } };
}

// --json 模式不往 stderr 打任何自由文本：提示走 data.note，保证 2>&1 可整体解析。
function emit(result: DocResult, json: boolean, note?: string): void {
  if (json) {
    const data = result.result ?? { out: result.out, err: result.err };
    const payload = note ? { ...(data as Record<string, unknown>), note } : data;
    console.log(jsonEnvelope(result.code, payload, result.err));
  } else {
    for (const line of result.out) console.log(line);
    if (note) console.error(`[doc] ${note}`);
    for (const line of result.err) console.error(line);
  }
  process.exitCode = result.code;
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

interface CommonOpt {
  root?: string;
  config?: string;
  json?: boolean;
}

interface NameOpt extends CommonOpt {
  check?: boolean;
  suggest?: boolean;
  dir?: string;
  name?: string;
  birthtime?: string;
}

export function registerDocCommands(program: Command): void {
  const doc = program.command('doc').description('文档路径与命名：建目录 / 校验 / 改名 / 迁移（缺配置时自动生成 doc-placement.json）');

  doc
    .command('init')
    .description('生成默认 doc-placement.json')
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--force', '覆盖已存在配置', false)
    .option('--json', 'JSON 输出', false)
    .action((o: CommonOpt & { force?: boolean }) => {
      emit(initConfig(resolve(o.root ?? process.cwd()), o.force ?? false), o.json ?? false);
    });

  doc
    .command('name')
    .description('校验命名 / 按目录规则给建议名')
    .argument('[dirs...]', '要检查的目录（默认 docs）')
    .option('--check', '检查模式（默认即检查）', false)
    .option('--suggest', '建议模式', false)
    .option('--dir <dir>', '--suggest 用：目标目录')
    .option('--name <name>', '--suggest 用：待建议的名字')
    .option('--birthtime <file>', '--suggest 用：取该文件创建时刻')
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--config <file>', '配置文件（默认 <root>/doc-placement.json）')
    .option('--json', 'JSON 输出', false)
    .action((dirs: string[], o: NameOpt) => {
      const root = resolve(o.root ?? process.cwd());
      const json = o.json ?? false;
      try {
        const { config, note } = ensureConfig(root, o.config);
        if (o.suggest) {
          if (!o.dir || !o.name) {
            emit({ code: 2, out: [], err: ['用法：scs doc name --suggest --dir <dir> --name <name>'] }, json, note);
            return;
          }
          requireInside(root, resolve(root, o.dir), '--dir ');
          const rule = findRule(config, o.dir);
          if (!rule) {
            emit({ code: 2, out: [], err: [`目录不在配置里：${o.dir}`] }, json, note);
            return;
          }
          const at = o.birthtime ? stampOf(resolve(root, o.birthtime)) : new Date();
          const suggested = suggestName(rule, o.name, at);
          emit({ code: 0, out: [suggested], err: [], result: { name: suggested } }, json, note);
          return;
        }
        const targets = dirs.length > 0 ? dirs : ['docs'];
        for (const d of targets) requireInside(root, resolve(root, d), '--dir ');
        const findings = targets.flatMap((d) => checkTree(d, root, config));
        if (findings.length === 0) {
          emit({ code: 0, out: [`命名检查通过（${targets.join(', ')}）`], err: [], result: { violations: 0, findings: [] } }, json, note);
        } else {
          emit(
            {
              code: 1,
              out: [],
              err: findings.map((f) => `[命名] ${f.rel}  期望：${f.expect}${f.suggest ? `  建议：${f.suggest}` : ''}`),
              result: { violations: findings.length, findings },
            },
            json,
            note,
          );
        }
      } catch (e) {
        emit({ code: 2, out: [], err: [e instanceof Error ? e.message : String(e)] }, json);
      }
    });

  doc
    .command('new')
    .description('按目录布局新建文档')
    .requiredOption('--dir <dir>', '目标目录')
    .requiredOption('--topic <kebab>', '英文短名（kebab-case）')
    .option('--template <file>', '模板文件')
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--config <file>', '配置文件（默认 <root>/doc-placement.json）')
    .option('--json', 'JSON 输出', false)
    .action((o: CommonOpt & { dir: string; topic: string; template?: string }) => {
      const root = resolve(o.root ?? process.cwd());
      const json = o.json ?? false;
      try {
        requireInside(root, resolve(root, o.dir), '--dir ');
        if (o.template) requireInside(root, resolve(root, o.template), '--template ');
        const { config, note } = ensureConfig(root, o.config);
        emit(newDoc({ root, config, dir: o.dir, topic: o.topic, ...(o.template ? { template: o.template } : {}) }), json, note);
      } catch (e) {
        emit({ code: 2, out: [], err: [e instanceof Error ? e.message : String(e)] }, json);
      }
    });

  doc
    .command('tree')
    .description('校验目录结构（目录带戳 + 必需文件）')
    .requiredOption('--dir <dir>', '目标目录')
    .option('--require-index', '要求目录布局为 dir-index', false)
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--config <file>', '配置文件（默认 <root>/doc-placement.json）')
    .option('--json', 'JSON 输出', false)
    .action((o: CommonOpt & { dir: string; requireIndex?: boolean }) => {
      const root = resolve(o.root ?? process.cwd());
      const json = o.json ?? false;
      try {
        requireInside(root, resolve(root, o.dir), '--dir ');
        const { config, note } = ensureConfig(root, o.config);
        const findings = checkTree(o.dir, root, config);
        if (o.requireIndex) {
          const rule = findRule(config, o.dir);
          if (!rule || rule.layout !== 'dir-index') {
            findings.push({ rel: o.dir, kind: 'require-index', expect: '该目录的 layout 必须是 dir-index' });
          }
        }
        emit(
          findings.length === 0
            ? { code: 0, out: [`结构检查通过（${o.dir}）`], err: [], result: { violations: 0, findings: [] } }
            : { code: 1, out: [], err: findings.map((f) => `[结构] ${f.rel}  期望：${f.expect}`), result: { violations: findings.length, findings } },
          json,
          note,
        );
      } catch (e) {
        emit({ code: 2, out: [], err: [e instanceof Error ? e.message : String(e)] }, json);
      }
    });

  doc
    .command('rename')
    .description('改名并回写引用（默认 dry-run）')
    .argument('<old>', '旧路径')
    .argument('<new>', '新路径')
    .option('--apply', '实际执行', false)
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--config <file>', '配置文件（默认 <root>/doc-placement.json）')
    .option('--json', 'JSON 输出', false)
    .action((oldPath: string, newPath: string, o: CommonOpt & { apply?: boolean }) => {
      const root = resolve(o.root ?? process.cwd());
      const json = o.json ?? false;
      try {
        requireInside(root, resolve(root, oldPath), '--old 路径');
        requireInside(root, resolve(root, newPath), '--new 路径');
        const { config, note } = ensureConfig(root, o.config);
        emit(renameDoc({ root, config, oldPath, newPath, apply: o.apply ?? false }), json, note);
      } catch (e) {
        emit({ code: 2, out: [], err: [e instanceof Error ? e.message : String(e)] }, json);
      }
    });

  doc
    .command('migrate')
    .description('批量补时间戳 / 单文件转目录（默认 dry-run）')
    .option('--dir <dir>', '目录（可重复）', collect, [] as string[])
    .option('--apply', '实际执行', false)
    .option('--root <dir>', '项目根（默认当前目录）')
    .option('--config <file>', '配置文件（默认 <root>/doc-placement.json）')
    .option('--json', 'JSON 输出', false)
    .action((o: CommonOpt & { dir: string[]; apply?: boolean }) => {
      const root = resolve(o.root ?? process.cwd());
      const json = o.json ?? false;
      try {
        if (o.dir.length === 0) {
          emit({ code: 2, out: [], err: ['用法：scs doc migrate --dir <目录> [--dir <目录>...] [--apply]'] }, json);
          return;
        }
        for (const d of o.dir) requireInside(root, resolve(root, d), '--dir ');
        const { config, note } = ensureConfig(root, o.config);
        emit(migrateDocs({ root, config, dirs: o.dir, apply: o.apply ?? false }), json, note);
      } catch (e) {
        emit({ code: 2, out: [], err: [e instanceof Error ? e.message : String(e)] }, json);
      }
    });
}
