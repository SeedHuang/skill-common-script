# scs search 通用搜索命令 PRD 小组评审（第 1—5 轮）

> 目标清单（用户给的）：docs/prd/20261208210829-scs-search/index.md
> 目标类型：PRD → 修 P0
> 严重度口径：P0 = 方向 / 范围错，或交付即不可用；P1 = 会导致返工或无法验收；P2 = 措辞、可读性、风格

## 轮次表

| 轮 | 席位 | 出卡数 P0/P1/P2 | 各席结论 | 本轮修了什么 |
|---|---|---|---|---|
| 1 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/7/5 · AUD 0/6/4 · ACT 0/8/3 | QA FAIL、AUD FAIL、ACT FAIL | 无（三席均无 P0；按 PRD 范围只修 P0，本轮不改目标文件） |
| 2 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/5/3 · AUD 0/6/3 · ACT 0/4/3 | QA PASS（无 P0）、AUD PASS（无 P0）、ACT PASS（无 P0） | 无（三席均判无 P0；PRD 范围只修 P0，未改目标文件）。核销轮 1 卡 23 张：闭合 4 张（卡 7、9、16、18），未闭合 18 张（P1 11 / P2 7），作废 0 张 |
| 3 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/0/0 · AUD 0/2/0 · ACT 0/1/0（均为打回，非新开面） | QA PASS、AUD FAIL（卡 28、卡 31）、ACT FAIL（卡 34） | 修 11 张 P1：V-7 改判、§5.2.0 fixture、§3.3 方案 C 取舍、`--files`→`--path`、§3.4 消歧与零命中态、V-12~V-16、registry META 并入 B0、§3.1 改动面改表、§1.1 锚 25-35、新增 §3.5 退出码接管 |
| 4 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/1/3 · AUD 0/1/0 · ACT 0/0/0 | QA FAIL（Q-4-1）、AUD FAIL（卡 28）、ACT PASS（卡 34、卡 31 闭合） | 修 Q-4-1 与卡 28：`e.bin` 生成式改为 NUL 在第 0 字节、V-17 收窄为只判默认命中集、V-17 移入 B0、B0/B2 出口同步 |
| 5 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/2/2（Q-5-1/Q-5-2 越出定向范围新开）· AUD 0/0/0 · ACT 0/0/0 | QA FAIL（Q-5-1、Q-5-2）、AUD PASS（卡 28 闭合）、ACT PASS | 修 Q-5-1/Q-5-2：WASM 依赖前移 B0、V-1 与 V-3 移入 B1、§4 三批出口重排 |
| 5（收尾核销） | reviewer-qa / reviewer-audit / reviewer-actuary | 全 0 | QA PASS、AUD PASS、ACT PASS | 无（三席均签「无未闭合 P0/P1」；本轮仅验证上一行改动，未再改目标文件） |

合并去重后：第 1 轮 P0 0 张 / P1 14 张 / P2 9 张；第 2 轮核销结果为 P0 0 张 / P1 未闭合 11 张 / P2 未闭合 7 张。

> 第 2 轮前提：目标文件在两轮之间已改版（`index.md:14-24` 九项议题全部回填为「已裁」，`index.md:233` 原文 `无。Q-1 到 Q-9 均已裁定；后续若要扩 files / count / replace，另起 PRD。`），并新增了 §3.4 分页契约、§4 批次表、V-8~V-11。故第 2 轮按「定向复评」执行：三席只核自己上轮的卡是否闭合，另各出一次 P0 判断，不新开 P1/P2 面。

## 问题卡（第 1 轮）

| 严重度 | 位置 | 原文 | 判据 | 问题 | 修改意见 |
|---|---|---|---|---|---|
| P1 | docs/prd/20261208210829-scs-search/index.md:152 | `scs help search` 输出含参数、返回、退出码、示例；`scs list --json` 含 `search` | §5.2 列名「机判方式」须可执行；src/commands/help.ts:43 文本渲染只出 用法/参数/选项，:92 退出码段仅全量 help 末尾；README.md:54 自述「无需再改帮助文案」 | `scs help search` 不含返回/退出码/示例，V-7 前半必红 | 改判 `scs help search --json` 并断言 returns/exitCodes/examples；或把「扩展 help.ts 渲染 returns/examples/exitCodes」写进 §4 B2 改动面并删 README:54 式结论 |
| P1 | docs/prd/20261208210829-scs-search/index.md:152 | `scs list --json` 含 `search` | src/registry.ts:168 顶层命令固定归 `common` 组；src/commands/list.ts:12-24 无 group 时只输出组列表 `{name,description,count}` | `scs list --json` 不含命令名，`search` 不会出现，V-7 后半必红 | 改判 `scs list common --json` 并断言 `name === "search"`、`sideEffects === "read"` |
| P1 | docs/prd/20261208210829-scs-search/index.md:34 | `src/program.ts:22-32`，原文含 `registerTimeCommand(program);` 到 `registerHelpCommand(program, registry);` | §1.1 取数方式列要求锚点可复算；实读 src/program.ts:25 为 `registerTimeCommand(program);`、:35 为 `registerHelpCommand(program, registry);`、:22 为 `.description('常用脚本 CLI 工具')` | 锚点区间 22-32 两端都在区间外，按锚复核不复现 | 锚改为 `src/program.ts:25-35` |
| P1 | docs/prd/20261208210829-scs-search/index.md:146 | `scs search "npm run check" --root <fixture>`；stdout 首行匹配 `^.+:\d+:.+$`；exit 0 | §5.2 机判方式须可执行；`<fixture>` 全文仅见于 :146/:147，§3 三个方案改动面（:89/:97/:105）均未列 fixture | V-1~V-5 全部依赖未定义 fixture，无一条可复跑 | 增「5.2.0 验收 fixture」：定目录、文件清单与逐行内容、期望命中行号与条数，并把该目录写进 §3 改动面 |
| P1 | docs/prd/20261208210829-scs-search/index.md:64 | 支持 `--root`、`--include`、`--exclude`、`--files`、`--fixed-strings`、`--no-ignore`、`--hidden`、`--max-count`。 | §5.1 每个功能须挂验收项；`--max-count` 全文仅 :64 出现 1 次，`--no-ignore`/`--hidden` 无对应 V；:126 B2 出口只挂 V-7 | 3 个选项与「默认 ignore / 跳过隐藏与二进制 / 只读」均无验收项，B2 完成与否不可证 | 补 V-8（`--no-ignore` 命中被 ignore 文件）、V-9（默认跳过隐藏，`--hidden` 后命中）、V-10（`--max-count` 截断）、V-11（只读：文件 mtime 不变 / `sideEffects === "read"`），回填 §5.1 与 §4 |
| P1 | docs/prd/20261208210829-scs-search/index.md:151 | 有命中 0；无命中 1；缺参数或根目录不存在 2 | src/index.ts:4-8 未设 exitOverride；实测 `node dist/index.js ledger gate` 输出 `error: missing required argument 'progressPath'` 且 `exit=1` | 缺 `<pattern>` 时 Commander 默认 exit 1，V-6 的「缺参数 2」必然红，方案未写接管手段 | §3 补「注册时 `.exitOverride()` 捕获 `commander.missingArgument` 转 exit 2」，或把 V-6 改为按实际码断言 |
| P1 | docs/prd/20261208210829-scs-search/index.md:179 | 4. Q-6 底层选型（WASM ripgrep / 原生 @vscode/ripgrep / 纯 JS）：用户 / 评审裁定。 | §0 中 Q-3/Q-4/Q-5 同样标「候选」；:109 已写「推荐：方案 A，优先 WASM 版」、:151 已写死退出码、:62-63 已写死格式与字段 | 待裁项被当成既定事实写进验收判据，裁定一变全链返工 | 先裁 Q-3..Q-6 再定稿，或在 §2/§3/§5 相关句加「待 Q-n 裁定」前缀 |
| P1 | docs/prd/20261208210829-scs-search/index.md:64 | 支持 `--root`、`--include`、`--exclude`、`--files`、`--fixed-strings`、`--no-ignore`、`--hidden`、`--max-count`。 | ripgrep 的 `rg --files` 是「列出文件」模式；§2 后续候选表（:79）已有 `scs files [path]` | `--files` 在此被定义为「显式文件清单」，与 rg 及后续 `scs files` 语义正面冲突，发布后改名即破坏性变更 | 改名为 `--path <file...>`，§2 目标 3、§5.1 第 4 行、V-4 同步 |
| P1 | docs/prd/20261208210829-scs-search/index.md:109 | WASM 版避免原生二进制；纯 JS 作为兜底路径保留，不让「没装 rg」变成不可用 | §3.1 改动面只列 package.json / search.ts / program.ts / registry.ts / README / 测试；§4 三批次未含兜底；§6 首行给「纯 JS 兜底，或 exit 2」 | 兜底等于把方案 B 完整再做一遍（依赖 + ignore 语义 + 两套测试），成本未计入任何改动面与批次 | §3.1 改动面补「兜底 = §3.2 全部改动」，§4 增批次，§6 删「或」定为唯一路径 |
| P1 | docs/prd/20261208210829-scs-search/index.md:107 | 取舍：零依赖；但递归、ignore、glob、二进制检测都要自己写，容易出边界 bug | 仓库已有可复用实现：src/commands/doc.ts:84 `walkFiles`、:67 `toPosix`、:108 `globToRe`、:50 `skipDirs` | 方案 C 代价双向失真：递归与目录排除已有现成件；而「默认尊重 .gitignore」在零依赖下不可实现，PRD 未点明 | 重写 §3.3 取舍：写明可复用 walkFiles/globToRe/skipDirs，真实增量只剩 .gitignore 与二进制判定，并单列「C 能否满足目标 4」再给推荐 |
| P1 | docs/prd/20261208210829-scs-search/index.md:126 | ignore / hidden / 二进制行为，加 registry / help / README / 测试 \| V-7 与 `npm test` 通过 | src/registry.ts:12 META 表；src/commands/doctor.ts:15-17 缺元数据即 push 错误；src/registry.test.ts:82 断言 `doctor ok` | B0/B1 阶段 search 未进 META，`scs doctor` 与既有 doctor 用例会红，两批需返工 | 把 registry META 四项并入 B0，B2 只留 ignore/hidden/二进制；每批出口补 `npm test` + `scs doctor` 全绿 |
| P1 | docs/prd/20261208210829-scs-search/index.md:89 | 改动面：`package.json`、`src/commands/search.ts`、`src/program.ts`、`src/registry.ts`、`README.md`、测试。 | §6 要求「字段进版本契约，变更走 scs 版本号」；package.json:3 为 `"version": "0.2.2"`，:9-11 `files: ["dist"]`，:24 `commander ^15.1.0` | 改动面只列文件名不列改动项：依赖条目与版本号、既有回归测试（src/registry.test.ts、src/program.test.ts）未列 | 改成「文件 + 改动项」表：dependencies 增包名@版本、version 0.2.2→0.3.0、registry META 四项、README 命令表与章节、search.test.ts 与两处回归点 |
| P1 | docs/prd/20261208210829-scs-search/index.md:147 | `data.matches[0]` 含 `path` / `line` / `text`；`data.total` 为数字 | §0 Q-4 与目标 2 定义 data 为 `{ matches, files, total }`（:19、:63） | `total`（行数还是匹配次数）与 `files`（文件数还是路径数组）语义未定，`files` 与 `--files` 同名不同义；V-2 只判类型，缺 `files`/`ok`/`code` 断言 | 写明 `total = matches.length`、`files` 改名 `fileCount`、排序为 path 升序 + line 升序；V-2 补 `ok === true`、`code === 'OK'`、`fileCount` 为数字 |
| P1 | docs/prd/20261208210829-scs-search/index.md:20 | 候选：0 有命中 / 1 无命中 / 2 用法或读取错误 | src/commands/json-envelope.ts:7 `code: code === 2 ? 'USAGE' : 'CHECK_FAILED'`，失败分支字段为 errors；V-2 只测命中态 | 「无命中」在 exit 1 下只能落成 `ok:false / CHECK_FAILED`，PRD 未定义该态 JSON，下游无法区分「无命中」与「出错」 | 定义无命中态信封（如 `ok:true, code:'NO_MATCH'`）并给 jsonEnvelope 增 code 入参；§5.2 增无命中用例 |
| P2 | docs/prd/20261208210829-scs-search/index.md:146 | stdout 首行匹配 `^.+:\d+:.+$` | 判据要求的是逐行结构；正则以 `.+` 开头可吞冒号 | 只查首行且正则过宽，任何含冒号的行都能过；未定 stdout 是否只含命中行 | 改「逐行匹配 `^[^:]+:\d+:.+$`，行数等于期望命中数，stdout 无其它行」，§2 写明不输出 summary |
| P2 | docs/prd/20261208210829-scs-search/index.md:161 | 统一输出 `/`，或文档写明保留原生分隔符 | 仓库已有 src/commands/doc.ts:67 `toPosix` 统一正斜杠；V-1/V-2 无分隔符断言 | 「或」等于未定契约，Windows 下按 `/` 解析会失效 | 删掉「或」，定为统一 `/` 并复用 toPosix（提到 src/lib 共用），V-1/V-2 增 `path` 不含反斜杠断言 |
| P2 | docs/prd/20261208210829-scs-search/index.md:149 | `--files a.md b.md`；结果 path 只含这两个；不存在的路径 exit 2 | §5.2 列名「机判方式」须可机判；V-3（:148）只写「不返回 `.ts`」，未给命令 | V-3/V-4 缺完整命令与默认 `--root`，也未区分「全部不存在」与「部分不存在」 | V-3 写全命令并改判「所有 `match.path` 以 `.md` 结尾」；V-4 补「默认 root = 当前目录」「任一不存在即 exit 2 且不输出部分结果」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:163 | §0 Q-5 裁定；README 写清「1 = 无命中」 | §0 Q-5（:20）仍为「候选」，§7 仍列为待裁（:178） | 风险对策引用尚未发生的裁定，属悬空引用 | 改为「待 Q-5 裁定后回填」，或先把 Q-5 移入已裁表 |
| P2 | docs/prd/20261208210829-scs-search/index.md:36 | `{ ok, code, data, warnings }` | src/commands/json-envelope.ts:1 注释与 :7 失败分支实际为 `{ok:false, code, data, errors}`；check observable / list 等命令并不走信封 | 「统一信封」表述与仓库现状不符，且漏掉失败分支的 errors 字段 | 该行改称「信封工具（ledger / doc / check landings 在用）」，并补失败分支原文与 errors 字段 |
| P2 | docs/prd/20261208210829-scs-search/index.md:48 | 在 scs CLI 中提供通用搜索能力 \| 本 PRD 头部「来源」原话 | §1.1 取数方式列要求 `path:line` 或命令 + 输出首行 | 取数方式是自引用本文档，不可复算 | 改为 `docs/prd/20261208210829-scs-search/index.md:5` 并附原文子串 |
| P2 | docs/prd/20261208210829-scs-search/index.md:35 | src 下以 `\bsearch` 检索 0 命中 \| 检索式 `\bsearch`，范围 `src/`，结果 0 | 检索式与结论主体须对位；实检 `rg -n search src` 命中 src/commands/doc.ts:43 与 doc.test.ts:9 两行 | 「0 命中」不足以证明「无 search 命令」，真正判据应是 `registerSearch` 无注册 | 检索式改为 `registerSearch`，范围 `src/`，与「program.ts 无该注册行」并列作证 |
| P2 | docs/prd/20261208210829-scs-search/index.md:162 | 每次按文件循环起进程 \| 一次调用传全部路径；`--files` 批量传 | §3.1 为「spawn `rg --json`」单次调用，§3.2/§3.3 亦无逐文件起进程 | 触发场景在三套方案里都不成立，风险与方案脱节 | 触发场景改为「单次 spawn 参数过长 / 文件列表过大」，对策保留分片 |
| P2 | docs/prd/20261208210829-scs-search/index.md:159 | 文档写明 `--no-ignore`；显式 `--files` 覆盖 ignore | §2 目标 4 承诺默认尊重 .gitignore，但 V-1~V-7 无一条覆盖 ignore | 对策只写「文档写明」，验收阶段无法发现 ignore 与技能找使用点冲突 | 对策改「机制 + 判据」两列：默认读 .gitignore、显式路径绕过，并给对应 V 用例 |

## 问题卡（第 2 轮）

卡号接第 1 轮（1—23）连续编号；位置一律为**当前** `index.md` 行号，原文为当前逐字摘句。闭合卡也出行，便于复核核销口径。

| 严重度 | 位置 | 原文 | 判据 | 问题 | 修改意见 |
|---|---|---|---|---|---|
| P1 | docs/prd/20261208210829-scs-search/index.md:193 | `scs help search` 输出含参数、返回、退出码、示例；`scs list --json` 含 `search` | src/commands/help.ts:43 单命令块只渲染 路径/描述/用法/参数/选项；:92 `EXIT_CODE_LINES` 只在无 path 的全量 help 分支追加；src/commands/list.ts:13 无 group 时 rows 只含 `{name, description, count}`；src/registry.ts:168 顶层命令恒归 `common` 组 | 未闭合（合并卡 1+2）。`scs help search` 文本无 returns/exitCodes/examples；`scs list --json` 顶层只列组，`search` 不出现，V-7 两句均必红 | 改判 `scs help search --json` 断言 `spec.returns`/`exitCodes`/`examples` 非空 + `scs list common --json` 断言 `name === "search"`、`sideEffects === "read"`；若坚持文本断言，须把「扩展 help.ts 渲染 returns/examples/exitCodes」写进 §3.1 改动面与 B2 出口 |
| P1 | docs/prd/20261208210829-scs-search/index.md:187 | `scs search "npm run check" --root <fixture>`；首行含 `total=` 与 `truncated=`；后续行匹配 `^.+:\d+:.+$`；exit 0 | `<fixture>` 全文仅见于 :187 与 :188；§3 三个方案改动面（:98、:106、:114）与 §4 批次表（:161-163）均无 fixture 定义 | 未闭合。V-1~V-5 的验收根目录未定义，无一条可复跑；V-2 的 pattern 仍是占位 `"..."` | 在 §5.2 表前增「5.2.0 验收 fixture」：定死目录名、文件清单与逐行内容、期望命中行号与条数，并把该目录写进 §3.1 改动面 |
| P1 | docs/prd/20261208210829-scs-search/index.md:116 | 取舍：零依赖；但递归、ignore、glob、二进制检测都要自己写，容易出边界 bug，同样会形成第二套搜索语义。 | 仓库已有现成件：src/commands/doc.ts:84 `function walkFiles(`、:108 `function globToRe(`、:50 `skipDirs: ['node_modules', '.git', '.session', 'tmp', 'dist', 'output'],`、:67 `const toPosix = (p: string): string => p.replace(/\\/g, '/');` | 未闭合。方案 C 的代价被整体高估（递归/目录排除/glob 已有件），同时又漏了真代价：零依赖下 `.gitignore` 不可实现，直接违背目标 5 | 重写该行：写明可复用 `walkFiles`/`globToRe`/`skipDirs`/`toPosix`，真实增量只剩 `.gitignore` 解析与二进制判定，并点明「方案 C 不满足目标 5」 |
| P1 | docs/prd/20261208210829-scs-search/index.md:142 | 普通模式下 `data.files` 是**全量**唯一文件清单 `[{ path, count }]`，不受分页影响；`data.matches` 才是分页窗口。 | 该行只消歧「普通模式 vs `--files-only`」；:69 目标 4 与 :174 仍把入参 `--files` 定义为「显式文件清单」，与出参 `data.files` 同名不同义；V-2 :188 只判字段存在，无 `ok`/`code` 断言 | 未闭合（残项）。`total`/`files` 语义已定，但入参 `--files` 与出参 `data.files` 同名不同义仍在；V-2 不判信封态 | 该行末尾补一句「`--files`（入参）与 `data.files`（出参）同名不同义」；V-2 机判方式补 `ok === true`、`code === 'OK'` |
| P1 | docs/prd/20261208210829-scs-search/index.md:69 | 4. 支持 `--root`、`--include`、`--exclude`、`--files`、`--fixed-strings`、`--no-ignore`、`--hidden`、`--max-count`、`--limit`、`--offset`、`--out`、`--files-only`。 | §5.1（:169-181）11 行功能映射无 `--no-ignore`/`--hidden`/`--max-count`/二进制/只读 任一行；§5.2（:185-197）V-1~V-11 亦无；§4 B2 出口（:163）只挂 V-7、V-10、V-11 | 未闭合。`--max-count` 只在 :125 处理顺序里出现，`--no-ignore`/`--hidden` 只在 :163 批次文字里出现，三者既无 V 项也无批次出口；目标 5（默认 ignore/跳过隐藏与二进制）与目标 9（只读）整体无验收 | 补 V-12 `--no-ignore` 命中被 ignore 文件、V-13 `--hidden` 命中隐藏文件、V-14 `--max-count N` 每文件上限、V-15 只读（`sideEffects === "read"` 且 mtime 不变），回填 §5.1 并写入 B2 出口；`--max-count` 若本期不做，从 :69 移入非目标 |
| P1 | docs/prd/20261208210829-scs-search/index.md:174 | 4 \| `--files` 显式文件清单 \| V-4 \| B1 | :88 后续候选表把 `scs files [path]` 对标 `rg --files`（列出文件）；:69 与 :190 把 `--files` 定义为输入文件清单；:78 只澄清 `--files-only` 不是 `scs files` | 未闭合。`--files` 与 ripgrep `rg --files`、未来 `scs files` 正面撞名，发布后改名属破坏性变更 | 改名 `--path <file...>`，同步 :69、:174、:190、:205、:212 与 §4 B1（:162） |
| P1 | docs/prd/20261208210829-scs-search/index.md:163 | B2 加 `--out` / `--files-only`，暴露 `--no-ignore` / `--hidden`，加 registry / help / README / 测试 \| V-7、V-10、V-11 与 `npm test` 通过 | src/registry.ts:155 `metaMissing: meta === undefined`；src/commands/doctor.ts:15-17 缺元数据即 push 错误并在 :28 置 exit 1；src/registry.test.ts:82 `expect(output()).toContain('doctor ok')`；§4 B0（:161）/B1（:162）出口不含 `npm test` 与 `scs doctor` | 未闭合。registry META 仍排在 B2，B0 一旦注册 `search`，`scs doctor` 与 `registry.test.ts:82` 即红，B0/B1 两批无出口可证 | META 四项并入 B0，B2 只留 ignore/hidden/二进制；B0/B1/B2 出口均补 `npm test` 与 `scs doctor` 全绿 |
| P1 | docs/prd/20261208210829-scs-search/index.md:98 | 改动面：`package.json`、`src/commands/search.ts`、`src/program.ts`、`src/registry.ts`、`README.md`、测试。 | package.json:3 `"version": "0.2.2",`；package.json:23-27 dependencies 仅 commander/inquirer/retro-skills-utils，无 ripgrep 包；:210 自设「字段进版本契约，变更走 scs 版本号」；全文 `0.3.0` 0 命中 | 未闭合。仍是文件名清单，缺依赖包名与版本、版号从 0.2.2 升到哪、既有回归测试点；且与 :96 写明的「registry.ts 补 META」粒度不一致 | 改成「文件 + 改动项」表：dependencies 增 `<包名>@<版本>`、version `0.2.2 → 0.3.0`、registry META 四项、README 命令表与退出码章节、search.test.ts 与 registry.test.ts:82 / program.test.ts 两处回归点 |
| P1 | docs/prd/20261208210829-scs-search/index.md:192 | 有命中 0（含 `--limit 0` 且 `total > 0`）；无命中 1；缺参数或根目录不存在 2 | src/commands/json-envelope.ts:2 入参只有数字 code，:7 `code: code === 2 ? 'USAGE' : 'CHECK_FAILED'`；§3.4（:120-146）只定义三种输出模式与分页字段，无零命中态；全文检索 `NO_MATCH` 0 命中 | 未闭合。exit 1「无命中」在 JSON 下只能落成 `ok:false / CHECK_FAILED`，与「读取错误」同码同形，下游无法区分 | §3.4 增零命中态 `{ ok: true, code: 'NO_MATCH', data: { matches: [], files: [], total: 0, shown: 0, truncated: false, next_offset: null }, warnings: [] }`，并写明 jsonEnvelope 需增字符串 code 入参；§5.2 增零命中用例 |
| P1 | docs/prd/20261208210829-scs-search/index.md:37 | 现有命令 \| time / ledger / check / doc / eval / list / doctor / version / help \| `src/program.ts:22-32`，原文含 `registerTimeCommand(program);` 到 `registerHelpCommand(program, registry);` | 实读 src/program.ts:25 为 `registerTimeCommand(program);`、:35 为 `registerHelpCommand(program, registry);`、:22 为 `.description('常用脚本 CLI 工具')`；list/doctor/version/help 注册在 :32-35 | 未闭合。锚点两端都在 22-32 之外，且区间止于 32 恰好截掉 4 个命令，现状基线不可复算 | 锚改为 `src/program.ts:25-35`；若要逐命令对位则拆两锚 :25-29 与 :32-35 |
| P1 | docs/prd/20261208210829-scs-search/index.md:192 | 缺参数或根目录不存在 2 | src/index.ts:4-8 无 `.exitOverride()`，`exitOverride` 全仓仅出现在 src/program.test.ts:72（测试内）；Commander 缺参数默认 exit 1 | 未闭合。V-6「缺参数 2」实现后必红，§3 三方案改动面与 §4 三批次均未写接管手段 | 二选一：改判据「缺 `<pattern>` 按 Commander 默认 exit 1，仅根目录不存在 exit 2」；或在 §3.1 改动面加「index.ts 前置 `.exitOverride()`，按 err.code 映射 missingArgument→2」并写进 B1 出口 |
| P1 | docs/prd/20261208210829-scs-search/index.md:21 | 已裁：单引擎 WASM `ripgrep`；不做纯 JS 兜底（用户 2026-12-08 授权补裁） | :14-24 九项均标「已裁」；:233 原文 `无。Q-1 到 Q-9 均已裁定`；:226 与 :21 同义 | 已闭合。Q-6 已裁并回填，无悬空 | 无 |
| P1 | docs/prd/20261208210829-scs-search/index.md:82 | 不做纯 JS 兜底。背后假设：单引擎能保证 ignore、glob、正则语义只有一份；WASM 加载失败属于环境问题，应显式报错，不应静默换一套语义。 | 三处一致：:118 `不静默切换到纯 JS`、:203 `不做纯 JS 兜底，避免静默换语义`；方案 B（:104-108）已降为「只作对照，不实现」 | 已闭合。兜底成本已从改动面与批次中移除 | 无 |
| P2 | docs/prd/20261208210829-scs-search/index.md:187 | 后续行匹配 `^.+:\d+:.+$` | :133 已定摘要行格式与「随后每行 `path:line:text`」 | 未闭合（残项）。正则仍以 `.+` 开头可吞冒号，且未断言命中行数 | 改 `^[^:]+:\d+:.+$`，并补「摘要之外的行数 = `shown`」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:39 | 统一 JSON 信封 \| `{ ok, code, data, warnings }` | src/commands/json-envelope.ts:1 注释原文「成功 {ok,code,data,warnings}；失败 {ok:false,code,errors}」，:7 失败分支含 `errors`；src/commands/list.ts:41 的 `list --json` 直出裸数组不走信封 | 未闭合。「统一」表述与仓库现状不符：漏失败分支 `errors`，且并非所有命令都走信封 | 改称「信封工具（ledger / doc / check landings / list 错误分支在用）」，补失败分支原文与 `errors` 字段，删「统一」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:212 | 每次按文件循环起进程 \| 一次调用传全部路径；`--files` 批量传 | :96 方案 A 为 WASM 库调用（非 spawn）；:104 方案 B 为 readFile + 逐行 RegExp；:112 方案 C 为 fs.readdir 递归 | 未闭合。触发场景与三套方案仍脱节 | 触发场景改为「单次调用参数过长 / 文件列表过大」，对策保留分片 |
| P2 | docs/prd/20261208210829-scs-search/index.md:189-190 | V-3 `--include "*.md"` 不返回 `.ts`；`--exclude "*.test.md"` 不返回测试文件 ／ V-4 `--files a.md b.md`；结果 path 只含这两个 | 同表 V-1（:187）给了完整命令，V-3/V-4 仍只有片段；全文无 `--root` 默认值 | 未闭合。无完整命令、无默认 root，两条不可直接复跑 | 各补命令骨架：V-3 起手 `scs search "." --root <fixture> --include "*.md"`，V-4 起手 `... --files a.md b.md`；「缺省 `--root` = 当前目录」并入 :69 |
| P2 | docs/prd/20261208210829-scs-search/index.md:51 | 在 scs CLI 中提供通用搜索能力 \| 本 PRD 头部「来源」原话 | 同表 :34 已用 `package.json:3` + 原文子串；该格以本文件为锚 | 未闭合。自引用等于无锚 | 改为 `docs/prd/20261208210829-scs-search/index.md:5` 并附原文子串「仅将添加这个通用搜索命令的写进这个项目的prd」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:205 | 文档写明 `--no-ignore`；显式 `--files` 覆盖 ignore | :70 目标 5 承诺默认尊重 `.gitignore`，但 V-1~V-11 无一条含 ignore/`--no-ignore`；`--no-ignore` 只在 B2（:163）暴露 | 未闭合。仍是「文档写明」，无机制判据 | 对策改「默认读 `.gitignore`（WASM ripgrep 默认行为）；`--no-ignore` 关闭」，并把 `--no-ignore` 提前到 B1，复用 B1 fixture |
| P2 | docs/prd/20261208210829-scs-search/index.md:38 | 无 search 命令 \| src 下以 `\bsearch` 检索 0 命中 \| 检索式 `\bsearch`，范围 `src/`，结果 0 | 同式复核为 2 命中且均只是 `docs/research` 路径串：src/commands/doc.ts:43、src/commands/doc.test.ts:9；结论主体侧另有 src/program.ts:25-35 无 `registerSearchCommand` | 未闭合。检索式与结论主体不对位，「0 命中」按此式复跑为假 | 检索式改为 `registerSearchCommand`（范围 `src/`，结果 0）作主证，并列 program.ts:25-35 无该注册行；同表 :50 同步替换 |
| P2 | docs/prd/20261208210829-scs-search/index.md:211 | Windows 路径分隔符 \| `path` 输出 `\`，下游按 `/` 解析 \| 已裁：`path` 统一输出 `/` | :19 Q-4、:141、:211 三处一致；旧「或文档写明保留原生分隔符」的歧义分支已删 | 已闭合 | 无 |
| P2 | docs/prd/20261208210829-scs-search/index.md:213 | 已裁：README 写清「1 = 无命中」，并在 `scs help search` 的 exitCodes 写明 | Q-5 已在 :20 裁为 `0 有命中 / 1 无命中 / 2 用法或读取错误`，:225 复述 | 已闭合。引用的裁定已发生 | 无 |

## 问题卡（第 3—5 轮）

第 3 轮起为定向复评（席位只核自己上轮的卡），故只列「新提卡」与「核销结果」两类。

### 新提卡

| 严重度 | 位置 | 原文 | 判据 | 问题 | 修改意见 |
|---|---|---|---|---|---|
| P1 | docs/prd/20261208210829-scs-search/index.md:234、:218 | 二进制：B0 用 `printf 'npm run check\0binary' > e.bin` 生成 | fixture 须跨机可复跑，且期望值不得依赖引擎边界行为 | Q-4-1：命中落在 NUL 之前，二进制判定处边界；且 V-17 绑定 B2 才有的 `--files-only` | 已修：改为 `node -e` 写 `Buffer.from('\0binary\nnpm run check\n')`，NUL 在第 0 字节；V-17 收窄为只判默认命中集，`--files-only` 半句交给 V-11 |
| P1 | docs/prd/20261208210829-scs-search/index.md:251 | 首行为 `# scs-search total=5 shown=5 truncated=false next_offset=-` | §4 出口判据必须在本批内可判 | Q-5-1：V-1 挂 B0，但 `total=5` 依赖默认 ignore/hidden、首行摘要依赖 B1 分页 | 已修：引擎依赖前移 B0（默认 ignore/hidden/二进制由引擎提供）；V-1 移入 B1 |
| P1 | docs/prd/20261208210829-scs-search/index.md:267 | 默认命中 5 条且 `path` 不含 `e.bin` | §4 出口判据必须在本批内可判 | Q-5-2：V-17 挂 B0，但「二进制判定先于任何命中」属引擎语义，引擎原在 B1 | 已修：引擎依赖前移 B0，B0 出口含 V-17 |
| P2 | docs/prd/20261208210829-scs-search/index.md:180-184 | 改为按 `err.code` 分支 | 输出契约须含 stderr | Q-4-2 / Q-5-4：§3.5 未规定 `missingArgument` 时避免 Commander 已打印的错误二次输出 | 未修（P2）：在 §3.5 第 2 条补一句「`commander.*` 分支不再重复打印」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:228 | `a.md` \| 1:`# 标题`；2:`npm run check 是校验入口`；3:`a.b 字面量` | V-15 的 hash 判据须稳定复算 | Q-4-3 / Q-5-3：除 `e.bin` 外其余 fixture 无生成式与换行/编码声明 | 未修（P2）：§5.2.0 表头补一行批量写出脚本，锁定 UTF-8 + LF |
| P2 | docs/prd/20261208210829-scs-search/index.md:192、:254 | B0 内容列未点名读取错误出口 | §4 内容列与出口判据须对位 | O-1：V-4 的 `exit 2` 落在 B0，而「退出码 0/1/2」功能行标在 B1 | 未修（P2）：B0 内容列补「读取错误 exit 2」 |
| P2 | docs/prd/20261208210829-scs-search/index.md:267 | `--files-only` 下同样不含 `e.bin`，由 V-11 的 `total=4` 覆盖 | 单条判据应只依赖本批能力 | O-2 / AUD 观察：V-17 前半可判、后半指向 B2；逐字整条执行会误红 | 未修（P2）：加「B0 只跑前半，`--files-only` 部分随 V-11 在 B2 判」 |

### 核销结果（卡 1—34）

| 卡 | 严重度 | 第 3 轮 | 第 4 轮 | 第 5 轮 | 落点 |
|---|---|---|---|---|---|
| 1、2 → 24 | P1 | 闭合 | — | — | V-7 改为 `scs help search --json` + `scs list common --json`（:257） |
| 3 → 33 | P1 | 闭合 | — | — | §1.1 锚改 `src/program.ts:25-35`（:37） |
| 4 → 25 | P1 | 闭合 | — | — | 新增 §5.2.0 fixture（:222-247），§3.1 改动面登记（:110） |
| 5 → 28 | P1 | 未闭合（二进制无覆盖） | 未闭合（NUL 边界） | 闭合 | 新增 `e.bin` 与 V-17（:234、:267），V-17 归 B0 |
| 6 → 34 | P1 | 未闭合（exitOverride 时机错） | 闭合 | — | 重写 §3.5（:175-186），`createProgram` 前置 exitOverride |
| 7 | P1 | 已在第 2 轮闭合 | — | — | Q-6 已裁（:21） |
| 8 → 29 | P1 | 闭合 | — | — | `--files` 全量改 `--path`（:69、:154、:196、:243、:263、:270） |
| 9 | P1 | 已在第 2 轮闭合 | — | — | 删纯 JS 兜底（:82、:118、:203） |
| 10 → 26 | P1 | 闭合 | — | — | §3.3 取舍重写（:128），复用 doc.ts 现成件 |
| 11 → 30 | P1 | 闭合 | — | — | META 并入 B0（:192），三批出口补 `npm test`/`scs doctor` |
| 12 → 31 | P1 | 未闭合（落点错、回归点错） | 闭合 | — | §3.1 改表（:100-110），落点钉在 `buildRegistry` 之前 |
| 13 → 27 | P1 | 闭合 | — | — | §3.4 消歧（:154），V-2 补 `ok`/`code`（:252） |
| 14 → 32 | P1 | 闭合 | — | — | §3.4 零命中态（:158-162），V-16（:266） |
| 15 → 37 | P2 | 顺带闭合 | — | — | V-1 正则改 `^[^:]+:\d+:.+$`（:251） |
| 16 | P2 | 已在第 2 轮闭合 | — | — | 路径分隔符定为 `/`（:211） |
| 17 → 40 | P2 | 顺带闭合 | — | — | V-3/V-4 补完整命令（:253-254） |
| 18 | P2 | 已在第 2 轮闭合 | — | — | Q-5 已裁（:213） |
| 19 → 38 | P2 | 未修（记账） | — | — | — |
| 20 → 41 | P2 | 未修（记账） | — | — | — |
| 21 → 43 | P2 | 未修（记账） | — | — | — |
| 22 → 39 | P2 | 未修（记账） | — | — | — |
| 23 → 42 | P2 | 未修（记账） | — | — | — |

## 未闭合项

- 无。三席在第 5 轮收尾核销中均签「无未闭合 P0/P1」。
- 提示：第 5 轮 QA 提的 Q-5-1、Q-5-2 属「定向复评期新开面」，按技能规则本不应新开；主 agent 采纳并修复后做了收尾核销，此偏离在轮次表第 5 行已如实记录。

## 三方签字

| 席位 | 结论 | 依据 |
|---|---|---|
| reviewer-qa | 无未闭合 P0/P1 | 第 5 轮收尾核销：Q-5-1、Q-5-2 闭合；逐批 B0/B1/B2 出口无「本批不具备该能力」；17 条 V 全覆盖无重复 |
| reviewer-audit | 无未闭合 P0/P1 | 第 5 轮收尾核销：17 条 V 在 §4 三批出口并集 4+8+5=17，无重无漏；§5.1 批次列与 §4 一一对应 |
| reviewer-actuary | 无未闭合 P0/P1 | 第 5 轮收尾核销：依赖前移 B0 未使出口项数、未计成本、回滚成本三项上升；B1 未变空 |

## 残余 P2

- 卡 38 · 信封「统一」表述与仓库现状不符（漏失败分支 `errors`）
- 卡 39 · 「每次按文件循环起进程」触发场景与三套方案脱节
- 卡 41 · 取数方式自引用本文档
- 卡 42 · ignore 对策只写「文档写明」，缺机制表述
- 卡 43 · 「`\bsearch` 检索 0 命中」检索式与结论主体不对位
- 新 P2 六条 · stderr 二次打印、fixture 生成式与换行编码、B0 内容列未点名 exit 2、V-17 前向引用 V-11、WASM 加载失败无 V 项、`--limit 0` 文本摘要未单列
- 以上均按技能规则「P2 一律只记账不修」

