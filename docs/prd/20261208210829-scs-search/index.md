# scs search 通用搜索命令（PRD）

> **状态**：已定稿
> **定稿**：2026-12-08（用户确认，designing-testcase-first 代签）
> **创建**：2026-12-08 21:08:29
> **来源**：用户原话「你能够在D:\Seed\skill-common-script 中 仅将添加这个通用搜索命令的写进这个项目的prd吗？而且我认为你可以参照ripgrep设计一些比较高频的通用的命令放出来」
> **适用范围**：D:\Seed\skill-common-script 仓库；src/commands、src/program.ts、src/registry.ts、README.md
> **回答目标**：scs 是否应新增 `scs search`，它的命令面、输出契约、分页与截断语义、验收判据是什么？
> **不适用**：不覆盖 files / count / replace 的独立命令实现；不覆盖任何具体调用方的技能正文改造（scs 只提供命令契约，不感知调用方）；不覆盖发布与全局安装流程。

---

## 0 结论摘要（已裁 / 待裁）

| 编号 | 议题 | 裁定 | 前置 / 备注 |
|---|---|---|---|
| Q-1 | 本期范围 | 已裁：只写 `scs search`（用户 2026-12-08） | files / count / replace 只列后续候选，不纳入验收 |
| Q-2 | PRD 短名 | 已裁：`scs-search`（用户 2026-12-08） | 目录 `20261208210829-scs-search` |
| Q-3 | 默认匹配语义 | 已裁：正则；`--fixed-strings` 切字面量（用户 2026-12-08 授权补裁） | 与 ripgrep 默认一致 |
| Q-4 | 输出契约 | 已裁：文本 `path:line:text`；JSON 字段见 §3.4；`path` 统一 `/`，`line` 与 `column` 1 基，`text` 不含换行（用户 2026-12-08 授权补裁） | `files` 形态分模式，见 §3.4 |
| Q-5 | 退出码 | 已裁：0 有命中 / 1 无命中 / 2 用法或读取错误（用户 2026-12-08 授权补裁） | 对齐 ripgrep；README 写明 |
| Q-6 | 底层实现 | 已裁：单引擎 WASM `ripgrep`；不做纯 JS 兜底（用户 2026-12-08 授权补裁） | 避免第二套搜索语义 |
| Q-7 | 分页与截断 | 已裁：`--limit` 默认 200，`--offset` 默认 0，`truncated` 与 `next_offset` 进首行与 JSON（用户 2026-12-08） | 见 §3.4 |
| Q-8 | 大结果落文件 | 已裁：`--out <file>` 写全量 NDJSON，stdout 只回摘要（用户 2026-12-08） | 见 §3.4 |
| Q-9 | 两阶段收敛 | 已裁：`--files-only` 先给文件清单与每文件命中数（用户 2026-12-08） | 见 §3.4 |

一句话结论：本期只新增 `scs search` 一个只读命令，默认正则、单引擎 WASM ripgrep，输出可分页、可判截断、可落文件；命令族其余成员只做设计，不纳入验收。

## 1 事实基线

### 1.1 命令与契约现状

| 项 | 值 | 取数方式 |
|---|---|---|
| scs 版本 | 0.2.2 | `package.json:3`，原文 `"version": "0.2.2",` |
| 运行时 | Node >= 20 | `package.json:13`，原文 `"node": ">=20"` |
| 技术栈 | TypeScript + Commander + Inquirer + Vitest | `README.md:6`，原文 `TypeScript + Commander + Inquirer + Vitest` |
| 现有命令 | time / ledger / check / doc / eval / list / doctor / version / help | `src/program.ts:25-35`，原文含 `registerTimeCommand(program);` 到 `registerHelpCommand(program, registry);` |
| 无 search 命令 | src 下以 `\bsearch` 检索 0 命中 | 检索式 `\bsearch`，范围 `src/`，结果 0 |
| 统一 JSON 信封 | `{ ok, code, data, warnings }` | `src/commands/json-envelope.ts:4`，原文 `{ ok: true, code: 'OK', data, warnings: [] }` |
| 退出码约定 | 0 通过 / 1 有不合格项 / 2 用法或读取错误 | `README.md:40-44`，原文 `0`：通过，无不合格项 |
| 命令元数据 | 每个命令要补 returns / exitCodes / examples / sideEffects | `src/registry.ts:12`，原文 `const META: Record<string, Meta> = {` |
| help 自动生成 | 新增命令后无需改帮助文案 | `README.md:54`，原文 `输出内容直接从命令注册信息生成` |

### 1.2 需求来源与使用场景

| 项 | 值 | 取数方式 |
|---|---|---|
| 分发方式 | 全局命令 `scs`；`npm run localG` 构建并全局安装 | `README.md:7`，原文 `全局命令`；`README.md:12-15`，原文 `npm run localG` |
| 消费方式 | 外部调用方通过 stdout 或 `--json` 消费；scs 不感知调用方是谁 | `README.md:40-44` 退出码；`src/commands/json-envelope.ts:4` 信封 |
| 搜索是真实缺口 | 当前命令面无搜索；调用方只能靠各自的 grep 或 IDE 搜索 | `src/program.ts:25-35`；检索式 `registerSearchCommand`，范围 `src/`，结果 0 |
| 用户目标 | 在 scs CLI 中提供通用搜索能力 | 本 PRD 头部「来源」原话 |

### 1.3 背景与根因

- 痛点：调用方要定位「某个模式出现在哪些文件、第几行」，现在只能依赖各自的 grep 或 IDE 搜索，结果不可复现，也无法统一成 JSON。
- 后果：不同机器、不同执行者的命中集可能不同；行号抄错时下游无法复算。
- 为什么现在做：scs 已经是跨仓 CLI，外部调用方通过全局命令 `scs` 调用；新增搜索不需要新的分发通道。
- 边界：scs 不感知调用方是谁。本 PRD 只描述命令契约，不引用任何具体调用方仓库，也不内置调用方专用的正则、路径白名单或业务词表。

**上游一致性核对**：与 README 的退出码约定（0/1/2）和 `json-envelope.ts` 的信封结构一致；与现有命令无冲突。无冲突。

## 2 目标与非目标

**目标**

1. 新增 `scs search <pattern>`，在指定根目录递归搜索，文本模式输出 `path:line:text`。
2. 默认按正则匹配；`--fixed-strings` 切字面量。
3. `--json` 输出统一信封，`data` 含 `matches`、`files`、`total`、`shown`、`truncated`、`next_offset`。
4. 支持 `--root`（缺省为当前目录）、`--include`、`--exclude`、`--path <file...>`、`--fixed-strings`、`--no-ignore`、`--hidden`、`--max-count`、`--limit`、`--offset`、`--out`、`--files-only`。入参统一用 `--path`，与出参 `data.files` 区分。
5. 默认尊重 `.gitignore`，跳过隐藏与二进制文件。
6. 分页可恢复：结果按 `path`、`line`、`column` 稳定排序；`truncated` 与 `next_offset` 明确告诉调用方还有没有、从哪继续。
7. 单引擎 WASM `ripgrep`，不维护第二套纯 JS 搜索语义；加载失败时 exit 2 并给安装提示。
8. 进 registry，`scs help search` 能查到参数、返回、退出码、示例。
9. 只读，不改任何文件。

**非目标**

- 不实现 `files` / `count` / `replace` 独立命令。`--files-only` 只是 search 的一种输出模式，不是 `scs files` 命令。背后假设：先把「搜索」这一条打磨到可验收，再扩命令族。
- 不做全文索引、模糊排序、交互式 TUI。背后假设：这些不是当前需求。
- 不改现有命令行为。背后假设：新增命令能独立上线。
- 不感知调用方：不在 scs 内置任何调用方专用的正则、路径白名单或业务词表。背后假设：调用方自己传 pattern 和 include/exclude。
- 不做纯 JS 兜底。背后假设：单引擎能保证 ignore、glob、正则语义只有一份；WASM 加载失败属于环境问题，应显式报错，不应静默换一套语义。

**后续候选（只做设计，不纳入本期验收）**

| 命令 | 用途 | 对应 ripgrep |
|---|---|---|
| `scs files [path]` | 列出文件，支持 include/exclude | `rg --files` |
| `scs count <pattern>` | 每个文件的命中数 | `rg -c` |
| `scs replace <pattern> <replacement>` | 批量替换，默认 dry-run | `rg` 加 sed |

## 3 技术方案

### 3.1 方案 A：包装 ripgrep

做法：新增 `src/commands/search.ts`，调用 WASM 版 `ripgrep`，把输出的 NDJSON 映射成 `{ path, line, column, text }`；`program.ts` 注册；`registry.ts` 补 META；README 加命令表。

改动面（文件 + 改动项）：

| 文件 | 改动项 |
|---|---|
| `package.json` | dependencies 增 `@ai-ecoverse/wasi-ripgrep@16.0.0-1`；`version` 由 `0.2.2` 升 `0.3.0`（对齐 §6 版本契约） |
| `src/commands/search.ts` | 新增：参数解析、ripgrep 调用、排序、分页、三种输出模式 |
| `src/program.ts` | 增一行 `registerSearchCommand(program);`，位置必须在 `const registry = buildRegistry(program);` 之前（否则 `search` 不进 registry，V-7 与 V-15 必红）；并按 §3.5 给 `createProgram` 加 `exitOverride` 开关 |
| `src/registry.ts` | `META` 增 `search` 四项：`returns` / `exitCodes` / `examples` / `sideEffects: 'read'` |
| `src/index.ts` | 改为 `createProgram({ exitOverride: true })`，catch 按 §3.5 的 `err.code` 分支映射退出码 |
| `src/commands/json-envelope.ts` | `code` 入参由 `number` 扩为 `number \| string`，支持 `'NO_MATCH'`（见 §3.4） |
| `README.md` | 命令表增 `scs search`；退出码章节增「1 = 无命中」 |
| 测试 | 新增 `src/commands/search.test.ts`；回归 `src/registry.test.ts:82` 的 `doctor ok` 与 `src/registry.test.ts:19` 的组清单等值断言 |
| 验收 fixture | 新增 `src/commands/__fixtures__/search/`，内容见 §5.2.0 |

取舍：快，ignore / 二进制 / 编码语义成熟，跨平台；WASM 版无原生二进制，代价是首次调用有实例化成本。

### 3.2 方案 B：纯 JS

做法：`fast-glob` 列文件加 `readFile` 加逐行 `RegExp`，自己算行号与列号。

改动面：`package.json`、`src/commands/search.ts`、`src/program.ts`、`src/registry.ts`、`README.md`、测试。

取舍：零原生依赖、代码可读；但 `.gitignore` 语义要自己维护（`fast-glob` 不读 `.gitignore`），大仓慢，且会形成第二套搜索语义。

### 3.3 方案 C：Node 内置 fs

做法：`fs.readdir` 递归加逐行匹配，不新增依赖。

改动面：只新增 `src/commands/search.ts`，以及注册与文档。

取舍：零依赖，且递归与目录排除可直接复用仓内现成件——`walkFiles`（`src/commands/doc.ts:84`）、`globToRe`（`src/commands/doc.ts:108`）、`skipDirs`（`src/commands/doc.ts:50`）、`toPosix`（`src/commands/doc.ts:67`），真实增量只剩 `.gitignore` 解析与二进制判定。但「默认尊重 `.gitignore`」在零依赖下不可实现，故方案 C 不满足 §2 目标 5；且仍会形成第二套搜索语义。

**推荐**：方案 A 的 WASM 版 `ripgrep`，单引擎。方案 B / C 只作对照，不实现。理由：WASM 版避免原生二进制，跨平台；单引擎保证 ignore、glob、正则语义只有一份，不会出现两套实现各说各话。若 WASM 加载失败，exit 2 并给安装提示，不静默切换到纯 JS。

### 3.4 分页与截断契约

处理顺序：

1. 扫描，得到全部命中。
2. 按 `--max-count` 做每文件上限（默认不限）。
3. 按 `path` 升序、`line` 升序、`column` 升序排序。
4. `total` 为排序后的命中总数。
5. 用 `--offset` 与 `--limit` 取窗口，`shown` 为窗口内条数。
6. `truncated` 为 `offset + shown < total`；`next_offset` 为 `truncated` 时的 `offset + shown`，否则为 `null`。

三种输出模式：

- 默认（stdout 分页）：摘要固定在匹配行之前，格式为 `# scs-search total=<N> shown=<M> truncated=<true 或 false> next_offset=<N 或 ->`；随后每行 `path:line:text`。
- `--files-only`：`data.files` 为窗口内的 `[{ path, count }]`，`total` 是文件数，分页针对文件列表；`matches` 为空。
- `--out <file>`：文件写全量 NDJSON，每行 `{ path, line, column, text }`；stdout 只回摘要，`matches` 为空，`shown=0`，`truncated=false`，`next_offset=null`，摘要里带 `out` 路径。

`--limit 0`：只回摘要，`matches` 为空，`shown=0`，`truncated` 为 `total > 0`，`next_offset` 等于当前 `--offset`（`--limit 0 --offset 3` 给 3，即拿同一个 offset 再来一次）。用于先取计数、再决定是否翻页。

字段细节：

- `path` 统一用 `/` 分隔；`line` 与 `column` 为 1 基；`text` 是完整行，不含行尾换行。
- 普通模式下 `data.files` 是**全量**唯一文件清单 `[{ path, count }]`，不受分页影响；`data.matches` 才是分页窗口。入参 `--path`（显式文件清单）与出参 `data.files`（命中文件清单）语义不同，禁止混用。
- `--files-only` 模式下 `data.files` 是分页窗口，`data.total` 为文件数。
- JSON `data` 字段：`{ matches, files, total, shown, truncated, next_offset, out 可选 }`。

零命中态：`total = 0` 时按 §0 Q-5 返回 exit 1，但信封不得落成「读取错误」：

`{ ok: true, code: 'NO_MATCH', data: { matches: [], files: [], total: 0, shown: 0, truncated: false, next_offset: null }, warnings: [] }`

为此 `src/commands/json-envelope.ts` 的 `code` 入参由 `number` 扩为 `number | string`：`code === 2` 仍映射 `'USAGE'`，字符串入参原样透出。

稳定性：`--offset` 基于排序后的索引，不基于文件系统遍历顺序，保证翻页不重不漏。

**外部设计文档指针**

| 要看什么 | 读哪一节 |
|---|---|
| 行号与 JSON 字段 | ripgrep Output Formatting 的 Line Numbers and Filenames、JSON Output Structure |
| 退出码与 ignore 规则 | ripgrep man page 的 EXIT STATUS、`--no-ignore`、`--hidden` |
| scs 的 JSON 信封 | `src/commands/json-envelope.ts:1-9` |
| scs 的命令元数据 | `src/registry.ts:12-115` |

### 3.5 退出码接管

Commander 在缺必填参数时默认 exit 1，与 Q-5「2 = 用法或读取错误」冲突。三处必须一起改，缺一处 V-6 仍红：

1. `src/program.ts`：`createProgram(opts: { exitOverride?: boolean } = {})`，在 `new Command()` 之后、任何 `register*Command` 之前调用 `program.exitOverride()`。必须在子命令创建前设——Commander 只在子命令创建那一刻复制 `_exitCallback`，事后再对根 program 调用不会传给已建的 `search`。
2. `src/index.ts`：改为 `createProgram({ exitOverride: true })`，并把现有 catch（`:6-9` 现为无条件 `process.exitCode = 1`）改为按 `err.code` 分支：
   - `commander.missingArgument` / `commander.unknownOption` → exit 2
   - `commander.helpDisplayed` / `commander.version` → exit 0，且不打印错误
   - 其余 → 保持 exit 1
3. 测试：`createProgram()` 默认不设 `exitOverride`，`src/program.test.ts:71-72` 现有写法不受影响。

该改动属 B1 出口。

## 4 落地顺序

| 批次 | 内容 | 出口判据 | 回滚 |
|---|---|---|---|
| B0 | 接 WASM `ripgrep` 依赖（默认 ignore / 跳过隐藏与二进制由引擎默认提供），命令骨架加文本输出，加 `--root` / `--include` / `--exclude` / `--path`；registry META 四项随命令一起进；落验收 fixture | V-4、V-7、V-15、V-17；`npm test` 与 `scs doctor` 全绿 | 删除依赖、`search.ts`、注册行与 META 条目 |
| B1 | 加 `--json`、首行摘要与分页截断（§3.4）、退出码接管（§3.5）、零命中态、`--fixed-strings` | V-1、V-2、V-3、V-5、V-6、V-8、V-9、V-16；`npm test` 与 `scs doctor` 全绿 | 回退到 B0 的提交 |
| B2 | 加 `--out` / `--files-only` / `--max-count`，暴露 `--no-ignore` / `--hidden`，加 README | V-10、V-11、V-12、V-13、V-14；`npm test` 与 `scs doctor` 全绿 | 回退到 B1 的提交 |

## 5 功能与验收（可机判）

### 5.1 功能映射

| # | 功能 | 验收项 | 批次 |
|---|---|---|---|
| 1 | 文本搜索并输出 `path:line:text` | V-1 | B1 |
| 2 | `--json` 统一信封 | V-2 | B1 |
| 3 | `--root` / `--include` / `--exclude` | V-3 | B1 |
| 4 | `--path` 显式文件清单 | V-4 | B0 |
| 5 | 默认正则，`--fixed-strings` 切字面量 | V-5 | B1 |
| 6 | 退出码 0 / 1 / 2 | V-6 | B1 |
| 7 | registry 与 `scs help search --json` / `scs list common --json` | V-7 | B0 |
| 8 | 分页与截断信号 | V-8 | B1 |
| 9 | 稳定排序与翻页不重不漏 | V-9 | B1 |
| 10 | `--out` 全量落文件加 stdout 摘要 | V-10 | B2 |
| 11 | `--files-only` 文件清单 | V-11 | B2 |
| 12 | 默认遵守 `.gitignore`，`--no-ignore` 关闭 | V-12 | B2 |
| 13 | 默认跳过隐藏文件，`--hidden` 纳入 | V-13 | B2 |
| 14 | `--max-count` 每文件上限 | V-14 | B2 |
| 15 | 只读，不改任何文件 | V-15 | B0 |
| 16 | 零命中 JSON 态 | V-16 | B1 |
| 17 | 默认跳过二进制文件 | V-17 | B0 |

### 5.2 验收判据

#### 5.2.0 验收 fixture

目录：`src/commands/__fixtures__/search/`（B0 落地，路径相对仓库根）。

| 文件 | 行号:内容 |
|---|---|
| `a.md` | 1:`# 标题`；2:`npm run check 是校验入口`；3:`a.b 字面量` |
| `b.md` | 1:`npm run check 也出现在 b`；2:`axb 正则用例` |
| `c.test.md` | 1:`npm run check 测试文件第一处`；2:`npm run check 测试文件第二处` |
| `d.ts` | 1:`npm run check ts 文件` |
| `ignored/ignored.md` | 1:`npm run check 在忽略目录` |
| `.hidden/hidden.md` | 1:`npm run check 在隐藏目录` |
| `e.bin` | 二进制：B0 用 `node -e "require('fs').writeFileSync('e.bin', Buffer.from('\0binary\nnpm run check\n'))"` 生成；第 0 字节为 `0x00`（先于任何命中），第 2 行含一处 `npm run check` |
| `.gitignore` | 单行：`ignored/` |

默认命中集（pattern `npm run check`，共 5 条，按 `path`/`line`/`column` 升序）：

| 序 | 命中 |
|---|---|
| 1 | `a.md:2` |
| 2 | `b.md:1` |
| 3 | `c.test.md:1` |
| 4 | `c.test.md:2` |
| 5 | `d.ts:1` |

下文 `<fixture>` 一律指 `src/commands/__fixtures__/search`。

| 编号 | 判据 | 机判方式 |
|---|---|---|
| V-1 | 文本模式首行摘要之后，命中行格式为 `path:line:text` | `scs search "npm run check" --root <fixture>`；首行为 `# scs-search total=5 shown=5 truncated=false next_offset=-`；其后 5 行逐行匹配 `^[^:]+:\d+:.+$` 且行序等于 §5.2.0 命中集；exit 0 |
| V-2 | JSON 可解析且字段齐 | `scs search "npm run check" --root <fixture> --json`；`JSON.parse` 成功；`ok === true`、`code === 'OK'`；`data.matches[0]` 含 `path` / `line` / `column` / `text`；`data.files` 为 `[{ path, count }]` 且 `count` 之和等于 `data.total`；`data.total=5`、`data.shown=5`、`data.truncated=false`、`data.next_offset=null` |
| V-3 | include / exclude 生效 | `scs search "npm run check" --root <fixture> --include "*.md" --json` 命中 4 条且 `path` 全以 `.md` 结尾；`scs search "npm run check" --root <fixture> --exclude "*.test.md" --json` 命中 3 条且无 `c.test.md` |
| V-4 | 显式文件清单只搜指定文件 | `scs search "npm run check" --root <fixture> --path a.md b.md` 命中 2 条且 `path` 只含这两个文件；`--path nope.md` 时 exit 2 且 stdout 无命中行 |
| V-5 | 默认正则，字面量模式不解释正则 | `scs search "a.b" --root <fixture> --json` 命中 2 条（`a.md:3`、`b.md:2`）；`--fixed-strings "a.b"` 命中 1 条（只 `a.md:3`） |
| V-6 | 退出码 | 有命中 0（含 `--limit 0` 且 `total > 0`）；`scs search "zzz-not-exist" --root <fixture>` 为 1；缺 `<pattern>` 为 2；`--root` 不存在为 2 |
| V-7 | help 与 registry | `scs help search --json` 输出的 `spec.returns` / `spec.exitCodes` / `spec.examples` 三项非空且 `spec.sideEffects === "read"`；`scs list common --json` 中存在 `name === "search"` 且 `sideEffects === "read"` 的条目 |
| V-8 | 截断信号可判 | `--limit 1` 时 `data.truncated=true`、`data.next_offset=1`；`--limit 0` 时 `matches` 为空、`truncated=true`、`next_offset=0`；文本模式首行含 `truncated=true` 与 `next_offset=1` |
| V-9 | 翻页不重不漏 | `--offset 1 --limit 1` 返回排序后的第二条；连续两页无重复、无遗漏；整体按 path、line、column 升序 |
| V-10 | `--out` 写全量并只回摘要 | `--out <file>` 时 stdout 摘要含 `total` 与 `out`；文件行数等于 `total`；每行可 JSON.parse 且含 `path` / `line` / `column` / `text`；`data.matches` 为空、`data.shown=0`、`data.truncated=false`、`data.next_offset=null` |
| V-11 | `--files-only` 文件清单 | `scs search "npm run check" --root <fixture> --files-only --json`；`data.matches` 为空；`data.files` 为 `[{ path, count }]`，`data.total=4`（`a.md`/`b.md`/`c.test.md`/`d.ts`，`c.test.md` 的 `count` 为 2）；`--limit 1` 时 `truncated=true`、`next_offset=1` |
| V-12 | 默认遵守 `.gitignore`，`--no-ignore` 关闭 | 默认命中 5 条且不含 `ignored/`；`scs search "npm run check" --root <fixture> --no-ignore --json` 命中 6 条且含 `ignored/ignored.md:1` |
| V-13 | 默认跳过隐藏文件，`--hidden` 纳入 | 默认命中 5 条且不含 `.hidden/`；`--hidden` 后命中 6 条且含 `.hidden/hidden.md:1` |
| V-14 | `--max-count` 每文件上限 | `scs search "npm run check" --root <fixture> --max-count 1 --json` 命中 4 条，`c.test.md` 只出现 1 条（`:1`） |
| V-15 | 只读 | 跑一次搜索前后，`src/commands/__fixtures__/search/` 下所有文件内容 hash 与 mtime 不变；`scs list common --json` 中 `search` 的 `sideEffects === "read"` |
| V-16 | 零命中 JSON 态 | `scs search "zzz-not-exist" --root <fixture> --json`；exit 1；`ok === true`、`code === 'NO_MATCH'`；`data.total=0`、`data.matches` 为空数组、`data.next_offset=null` |
| V-17 | 默认跳过二进制 | 默认命中 5 条且 `path` 不含 `e.bin`（`e.bin` 第 0 字节为 NUL，二进制判定先于任何命中）；`--files-only` 下同样不含 `e.bin`，由 V-11 的 `total=4` 覆盖 |

## 6 风险与对策

| 风险 | 触发场景 | 对策 |
|---|---|---|
| WASM ripgrep 加载失败 | 运行环境不支持 WASI 或依赖安装不完整 | exit 2 并给安装提示；不做纯 JS 兜底，避免静默换语义 |
| WASM 首次实例化慢 | 每个进程第一次调用 | 模块编译结果进程内缓存；批量搜索一次调用传全部路径 |
| 漏搜 | 文件被 `.gitignore` 忽略 | 文档写明 `--no-ignore`；显式 `--path` 覆盖 ignore |
| 输出被调用方宿主截断 | 工具输出有长度上限，长结果被砍 | 默认 `--limit 200`；首行摘要带 `total` / `shown` / `truncated` / `next_offset`；大结果用 `--out` 读文件 |
| 分页不稳定 | 文件系统遍历顺序变化导致翻页重复或遗漏 | 先排序再分页；`--offset` 基于排序后的索引 |
| `--out` 文件过大 | 全量命中写入单文件 | 用 NDJSON 按行读；文档写明文件位置、格式与清理方式 |
| 摘要被截断 | 摘要放末尾，尾部被砍掉 | 摘要固定放首行，匹配行在后 |
| 输出被下游依赖后漂移 | 下游按 `--json` 字段写死 | 字段进版本契约，变更走 scs 版本号 |
| Windows 路径分隔符 | `path` 输出 `\`，下游按 `/` 解析 | 已裁：`path` 统一输出 `/` |
| 大仓变慢 | 每次按文件循环起进程 | 一次调用传全部路径；`--path` 批量传 |
| 退出码与 check 命令混淆 | 用户把 `scs search` 的 1 当成「检查失败」 | 已裁：README 写清「1 = 无命中」，并在 `scs help search` 的 exitCodes 写明 |

## 7 已裁结论与遗留

**已裁（2026-12-08，用户授权补裁）**

| 编号 | 结论 |
|---|---|
| Q-1 | 本期范围只写 `scs search` |
| Q-2 | PRD 短名 `scs-search` |
| Q-3 | 默认正则；`--fixed-strings` 切字面量 |
| Q-4 | 文本 `path:line:text`；JSON 字段按 §3.4；`path` 统一 `/`，`line` 与 `column` 1 基，`text` 不含换行 |
| Q-5 | 退出码 0 有命中 / 1 无命中 / 2 用法或读取错误；`--limit 0` 且 `total > 0` 仍为 0 |
| Q-6 | 单引擎 WASM `ripgrep`；不做纯 JS 兜底；加载失败 exit 2 |
| Q-7 | 分页与截断：`--limit` 默认 200，`--offset` 默认 0，`truncated` 与 `next_offset` 进首行与 JSON |
| Q-8 | `--out` 写全量 NDJSON，stdout 只回摘要 |
| Q-9 | `--files-only` 先给文件清单与每文件命中数 |

**遗留待确认**

无。Q-1 到 Q-9 均已裁定；后续若要扩 files / count / replace，另起 PRD。

## 附录 A 预先设计的 demo 代码与模板（参考）

不适用。本 PRD 没有预先设计的 demo 代码，设计阶段不落实现。
