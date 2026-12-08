# scs search 测试用例（testcase）

> **设计档**：全量｜**N**：3
> **来源 PRD**：docs/prd/20261208210829-scs-search/index.md
> **编写者**：senior-sdet（子代理，独立于 spec 作者与施工者）
> **独立性声明**：本用例只依据 PRD 的 §3.4 / §3.5 / §4 / §5.1 / §5.2（含 §5.2.0 验收 fixture）与 README 的退出码约定编写，未阅读任何 search 实现代码（编写时 `src/commands/search.ts` 与 `src/commands/__fixtures__/search/` 均不存在，`src/` 下检索式 `search` 无实现文件），因此用例只描述外部可观察行为。
> **统计**：正例 **24** 条 / 负例+边界 **38** 条（38 ≥ 24，满足硬判据）；用例总数 **62** 条；R1–R17 全覆盖。
> **执行环境**：Windows / PowerShell，工作目录固定为仓库根 `d:\Seed\skill-common-script`；`scs` 为已构建的全局命令；`<fixture>` 恒指 `src/commands/__fixtures__/search`；`<tmp>` 指仓库外临时目录（如 `$env:TEMP\scs-search-tc`）。
> **锚约定**：`docs/prd/20261208210829-scs-search/index.md:L<n>` 为 PRD 锚，`./README.md:L<n>` 为 README 锚；每条判据自带锚与原文子串。
> **越界声明**：本轮（评审修订轮）只修改本文件，未修改、未删除、未新建任何其它文件（spec / PRD / 源码均未动）；未执行任何命令（本席无命令授权）。

---

## 1 覆盖总表

| R | 需求一句话 | 覆盖的 TC | 正例数 | 负例+边界数 |
|---|---|---|---|---|
| R1 | 文本模式：首行摘要 + 逐行 `path:line:text` | TC-001, TC-002, TC-003 | 2 | 1 |
| R2 | `--json` 统一信封，`data` 含六字段 | TC-004, TC-005, TC-006, TC-007, TC-008 | 3 | 2 |
| R3 | `--root` / `--include` / `--exclude` 生效 | TC-009, TC-010, TC-011, TC-012, TC-013 | 3 | 2 |
| R4 | `--path <file...>` 只搜指定文件；不存在则 exit 2 | TC-014, TC-015, TC-016 | 1 | 2 |
| R5 | 默认正则；`--fixed-strings` 切字面量 | TC-017, TC-018, TC-019 | 1 | 2 |
| R6 | 退出码 0 / 1 / 2（含缺 `<pattern>`） | TC-020, TC-021, TC-022, TC-023, TC-024 | 1 | 4 |
| R7 | registry META 齐全；help / list 可查到 | TC-025, TC-026, TC-027, TC-028 | 2 | 2 |
| R8 | 分页与截断信号 | TC-029, TC-030, TC-031, TC-032, TC-033 | 1 | 4 |
| R9 | 稳定排序与翻页不重不漏 | TC-034, TC-035, TC-036, TC-037 | 2 | 2 |
| R10 | `--out` 写全量 NDJSON，stdout 只回摘要 | TC-038, TC-039, TC-040, TC-041, TC-062 | 1 | 4 |
| R11 | `--files-only` 给文件清单与每文件命中数 | TC-042, TC-043, TC-044, TC-061 | 1 | 3 |
| R12 | 默认遵守 `.gitignore`；`--no-ignore` 关闭 | TC-045, TC-046 | 1 | 1 |
| R13 | 默认跳过隐藏文件；`--hidden` 纳入 | TC-047, TC-048 | 1 | 1 |
| R14 | `--max-count` 每文件上限 | TC-049, TC-050, TC-051, TC-060 | 1 | 3 |
| R15 | 只读，不改任何文件 | TC-052, TC-053 | 1 | 1 |
| R16 | 零命中 JSON 态 `code: 'NO_MATCH'` 且 exit 1 | TC-054, TC-055, TC-056 | 1 | 2 |
| R17 | 默认跳过二进制文件 | TC-057, TC-058, TC-059 | 1 | 2 |
| **合计** | 17 条需求 | 62 条用例 | **24** | **38** |

## 2 需求依据锚（多源）

| R | 依据锚 1（PRD 原文子串） | 依据锚 2（PRD / README 原文子串） |
|---|---|---|
| R1 | docs/prd/20261208210829-scs-search/index.md:L146「摘要固定在匹配行之前」 | docs/prd/20261208210829-scs-search/index.md:L252「其后 5 行逐行匹配」 |
| R2 | docs/prd/20261208210829-scs-search/index.md:L157「JSON `data` 字段」 | docs/prd/20261208210829-scs-search/index.md:L253「count` 之和等于 `data.total`」 |
| R3 | docs/prd/20261208210829-scs-search/index.md:L254「命中 4 条且 `path` 全以 `.md` 结尾」 | docs/prd/20261208210829-scs-search/index.md:L70「`--root`（缺省为当前目录）」 |
| R4 | docs/prd/20261208210829-scs-search/index.md:L255「`--path nope.md` 时 exit 2 且 stdout 无命中行」 | docs/prd/20261208210829-scs-search/index.md:L276「显式 `--path` 覆盖 ignore」 |
| R5 | docs/prd/20261208210829-scs-search/index.md:L256「命中 2 条（`a.md:3`、`b.md:2`）」 | docs/prd/20261208210829-scs-search/index.md:L68「2. 默认按正则匹配；`--fixed-strings` 切字面量。」 |
| R6 | docs/prd/20261208210829-scs-search/index.md:L257「缺 `<pattern>` 为 2」 | ./README.md:L44「`2`：用法错误或文件读取失败」 |
| R7 | docs/prd/20261208210829-scs-search/index.md:L258「`spec.sideEffects === "read"`」 | docs/prd/20261208210829-scs-search/index.md:L106「`META` 增 `search` 四项」 |
| R8 | docs/prd/20261208210829-scs-search/index.md:L141「`shown` 为窗口内条数」 | docs/prd/20261208210829-scs-search/index.md:L150「`--limit 0`：只回摘要」 |
| R9 | docs/prd/20261208210829-scs-search/index.md:L139「按 `path` 升序、`line` 升序、`column` 升序排序」 | docs/prd/20261208210829-scs-search/index.md:L165「`--offset` 基于排序后的索引」 |
| R10 | docs/prd/20261208210829-scs-search/index.md:L148「文件写全量 NDJSON」 | docs/prd/20261208210829-scs-search/index.md:L261「文件行数等于 `total`」 |
| R11 | docs/prd/20261208210829-scs-search/index.md:L147「`data.files` 为窗口内的 `[{ path, count }]`」 | docs/prd/20261208210829-scs-search/index.md:L262「`c.test.md` 的 `count` 为 2」 |
| R12 | docs/prd/20261208210829-scs-search/index.md:L263「默认命中 5 条且不含 `ignored/`」 | docs/prd/20261208210829-scs-search/index.md:L71「默认尊重 `.gitignore`」 |
| R13 | docs/prd/20261208210829-scs-search/index.md:L264「`--hidden` 后命中 6 条且含 `.hidden/hidden.md:1`」 | docs/prd/20261208210829-scs-search/index.md:L234「`.hidden/hidden.md`」+「1:`npm run check 在隐藏目录`」 |
| R14 | docs/prd/20261208210829-scs-search/index.md:L265「`c.test.md` 只出现 1 条（`:1`）」 | docs/prd/20261208210829-scs-search/index.md:L138「按 `--max-count` 做每文件上限」 |
| R15 | docs/prd/20261208210829-scs-search/index.md:L266「所有文件内容 hash 与 mtime 不变」 | docs/prd/20261208210829-scs-search/index.md:L75「只读，不改任何文件」 |
| R16 | docs/prd/20261208210829-scs-search/index.md:L161「code: 'NO_MATCH'」 | docs/prd/20261208210829-scs-search/index.md:L267「`data.total=0`」 |
| R17 | docs/prd/20261208210829-scs-search/index.md:L268「`path` 不含 `e.bin`」 | docs/prd/20261208210829-scs-search/index.md:L235「第 0 字节为 `0x00`」 |

## 3 术语（中文解释）

| 术语 | 中文解释 |
|---|---|
| fixture（验收夹具） | 被固定下来、内容已知的测试输入目录；本档为 `src/commands/__fixtures__/search`，其 8 个文件与 5 条默认命中由 PRD §5.2.0 写死。 |
| 信封（envelope） | `--json` 时最外层的统一 JSON 外壳 `{ ok, code, data, warnings }`，调用方只依赖这一层结构。 |
| 摘要行 | 文本模式 stdout 的第一行 `# scs-search total=... shown=... truncated=... next_offset=...`，用来在输出被下游截断前先告知总量。 |
| truncated（截断标志） | 布尔值，表示「本次窗口之外还有命中没取到」。 |
| next_offset（下一页起点） | 下一次翻页应传的 `--offset` 值；`truncated=false` 时为 `null`，文本模式显示为 `-`。 |
| 窗口（page / window） | 由 `--offset` 与 `--limit` 切出的那一段命中；`shown` 是窗口内实际条数。 |
| NDJSON | 每行一个独立 JSON 对象、行内不含换行的文本格式；`--out` 的产物格式。 |
| `--max-count` | 单个文件最多贡献几条命中，超出部分直接丢弃（在排序与分页之前生效）。 |
| 命中集 | 一次搜索得到的全量 `(path, line, column)` 集合；本档默认命中集为 `a.md:2`、`b.md:1`、`c.test.md:1`、`c.test.md:2`、`d.ts:1`。 |
| 正例 | 验证「按 PRD 正常使用时应成立」的用例。 |
| 负例 + 边界 | 验证「错误输入、极端取值、参数组合」下行为的用例；本档数量不得少于正例。 |
| 依据锚 | 判据所依赖的原文位置，形如 `文件路径:行号` 并附该行原文子串。 |

---

## 4 用例正文

### TC-001 文本模式首行摘要精确匹配

- **覆盖**：R1（正例）
- **前置**：`<fixture>` 已按 PRD §5.2.0 落地；`scs` 可用。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture>`；2) 取 stdout 第 1 行。
- **预期**：第 1 行严格等于 `# scs-search total=5 shown=5 truncated=false next_offset=-`；退出码 0。
- **判据**：`stdout.split("\n")[0] === "# scs-search total=5 shown=5 truncated=false next_offset=-"` 且 exit 0 ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L252「首行为 `# scs-search total=5 shown=5 truncated=false next_offset=-`」；docs/prd/20261208210829-scs-search/index.md:L146「摘要固定在匹配行之前」
- **给开发的建议**：摘要键名与顺序写死，不加 ANSI 颜色、时间戳、耗时等易漂移内容。

### TC-002 文本模式命中行格式与行序等于默认命中集

- **覆盖**：R1（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture>`；2) 取第 2 行起的全部非空行；3) 逐行正则匹配；4) 抽取 `(path, line)` 与 PRD 命中集比对。
- **预期**：共 5 行；每行匹配 `^[^:]+:\d+:.+$`；`(path, line)` 依次为 `a.md:2`、`b.md:1`、`c.test.md:1`、`c.test.md:2`、`d.ts:1`；退出码 0。
- **判据**：`lines.length === 5 && lines.every(l => /^[^:]+:\d+:.+$/.test(l))` 且 `lines.map(l => l.split(":").slice(0,2).join(":"))` 深度等于上述序列 ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L252「其后 5 行逐行匹配 `^[^:]+:\d+:.+$` 且行序等于 §5.2.0 命中集」
- **给开发的建议**：`text` 内可能含 `:`，判据只切前两段，故实现不要对 `text` 做转义。

### TC-003 摘要行必须是 stdout 第一行

- **覆盖**：R1（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> 2> stderr.txt`；2) 检查 stdout 第 1 个字符。
- **预期**：stdout 第 1 行以 `# scs-search ` 开头，其前无空行、无提示语；任何加载/警告信息只出现在 stderr。
- **判据**：`stdout.startsWith("# scs-search ")` 为 true 且 `stdout.split("\n")[0].trim() !== ""` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L280「摘要固定放首行，匹配行在后」；docs/prd/20261208210829-scs-search/index.md:L146「摘要固定在匹配行之前」
- **给开发的建议**：不要把 WASM 首次实例化的提示打到 stdout，否则首个字符判据必红。

### TC-004 `--json` 信封字段齐全

- **覆盖**：R2（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) `JSON.parse(stdout)`；3) 检查顶层与 `data` 字段。
- **预期**：解析成功；`ok === true`、`code === 'OK'`、`warnings` 为数组；`data` 同时含 `matches`、`files`、`total`、`shown`、`truncated`、`next_offset`；`data.total === 5`、`data.shown === 5`、`data.truncated === false`、`data.next_offset === null`；退出码 0。
- **判据**：`Object.keys(data)` 包含六字段；`ok===true && code==='OK' && data.total===5 && data.shown===5 && data.truncated===false && data.next_offset===null` 且 exit 0 ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L157「JSON `data` 字段」；docs/prd/20261208210829-scs-search/index.md:L253「`data.total=5`、`data.shown=5`、`data.truncated=false`、`data.next_offset=null`」
- **给开发的建议**：`--json` 时 stdout 只允许这一个 JSON 文档，禁止前后附加摘要在文本行里。

### TC-005 `matches` 元素字段与 1 基行列

- **覆盖**：R2（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 取 `data.matches[0]`；3) 检查四个键与取值。
- **预期**：`matches[0]` 含 `path`、`line`、`column`、`text`；`path === "a.md"`、`line === 2`、`column === 1`（`npm` 位于行首，1 基）；`text === "npm run check 是校验入口"`。
- **判据**：`m.path==='a.md' && m.line===2 && m.column===1 && m.text==='npm run check 是校验入口'` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L253「`data.matches[0]` 含 `path` / `line` / `column` / `text`」；docs/prd/20261208210829-scs-search/index.md:L154「`line` 与 `column` 为 1 基」
- **给开发的建议**：行列从 1 开始，不要透出引擎的 0 基内部值。

### TC-006 `data.files` 为全量唯一文件清单且计数自洽

- **覆盖**：R2（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 检查 `data.files`。
- **预期**：`data.files.length === 4`；元素形状为 `{ path, count }`；`path` 集合为 `{a.md, b.md, c.test.md, d.ts}`；`c.test.md` 的 `count === 2`；`sum(count) === data.total === 5`。
- **判据**：`files.length===4 && files.every(f=>'path' in f && 'count' in f) && files.reduce((s,f)=>s+f.count,0)===5` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L253「`data.files` 为 `[{ path, count }]` 且 `count` 之和等于 `data.total`」；docs/prd/20261208210829-scs-search/index.md:L155「普通模式下 `data.files` 是**全量**唯一文件清单」
- **给开发的建议**：`files` 去重按 `path` 字符串，不要把同一文件写两条。

### TC-007 `text` 不含行尾换行且 `path` 统一用 `/`

- **覆盖**：R2（负例+边界）
- **前置**：Windows 环境（路径分隔符默认为 `\`）。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 检查每个元素。
- **预期**：所有 `text` 均不以 `\r` 或 `\n` 结尾、不含 `\r`；所有 `path` 不含 `\` 且不含盘符前缀，形如 `a.md` / `c.test.md`。
- **判据**：`matches.every(m => !/[\r\n]$/.test(m.text) && !m.text.includes('\r'))` 且 `matches.every(m => !m.path.includes('\\'))` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L154「`text` 是完整行，不含行尾换行」；docs/prd/20261208210829-scs-search/index.md:L282「已裁：`path` 统一输出 `/`」
- **给开发的建议**：CRLF 文件要剥掉 `\r`，只剥 `\n` 会让 `text` 尾带 `\r`。

### TC-008 `data.files` 不受分页影响（边界）

- **覆盖**：R2（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 1 --json`；2) 比较 `matches.length` 与 `files.length`。
- **预期**：`matches.length === 1`（窗口），但 `data.files.length === 4`（全量），`data.total === 5`、`data.shown === 1`。
- **判据**：`d.matches.length===1 && d.files.length===4 && d.total===5 && d.shown===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L155「普通模式下 `data.files` 是**全量**唯一文件清单 `[{ path, count }]`，不受分页影响」
- **给开发的建议**：别把 `files` 也按窗口裁剪，否则调用方无法做「先看文件、再翻页」。

### TC-009 `--include "*.md"` 只留 md 文件

- **覆盖**：R3（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --include "*.md" --json`；2) 统计并检查 path 后缀。
- **预期**：`data.total === 4`；全部 `path` 以 `.md` 结尾；不含 `d.ts`；退出码 0。
- **判据**：`d.total===4 && d.matches.every(m=>m.path.endsWith('.md')) && !d.matches.some(m=>m.path==='d.ts')` 且 exit 0 ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L254「命中 4 条且 `path` 全以 `.md` 结尾」
- **给开发的建议**：`--include` 按 glob 语义匹配整条相对路径，不要在文件名上做子串包含。

### TC-010 `--exclude "*.test.md"` 排除测试文件

- **覆盖**：R3（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --exclude "*.test.md" --json`；2) 检查总数与存在的 path。
- **预期**：`data.total === 3`；无任何 `c.test.md` 命中；命中集为 `a.md:2`、`b.md:1`、`d.ts:1`。
- **判据**：`d.total===3 && !d.matches.some(m=>m.path==='c.test.md') && deepEqual(paths, ['a.md','b.md','d.ts'])` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L254「命中 3 条且无 `c.test.md`」
- **给开发的建议**：`--exclude` 优先于 `--include`，两者同时给时先 include 后 exclude，并在 help 中写明。

### TC-011 `--root` 指向不存在目录时 exit 2（负例）

- **覆盖**：R3（负例+边界）
- **前置**：确认 `<fixture>/nope-dir` 不存在。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture>/nope-dir`；2) 记录 exit code 与 stdout。
- **预期**：退出码 2；stdout 不含任何匹配行、不含摘要行以外的伪命中；stderr 有可读错误信息。
- **判据**：`exit === 2` 且 `!/^[^:]+:\d+:.+$/m.test(stdout)` 且 `stderr.length > 0` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L257「`--root` 不存在为 2」；./README.md:L44「`2`：用法错误或文件读取失败」
- **给开发的建议**：`--json` 下该分支也应 exit 2 并给 `code: 'USAGE'`，不要落成 `NO_MATCH`。

### TC-012 `--include` 不匹配任何文件时为零命中（边界）

- **覆盖**：R3（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --include "*.nope" --json`；2) 记录 exit code。
- **预期**：`data.total === 0`、`matches === []`、`files === []`；退出码 1（零命中，不是读取错误）。
- **判据**：`d.total===0 && d.matches.length===0 && d.files.length===0` 且 `exit===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L159「零命中态：`total = 0` 时按 §0 Q-5 返回 exit 1」
- **给开发的建议**：include 全落空是「无命中」而非「参数错误」，别返回 2。

### TC-013 `--root` 缺省为当前目录（正例）

- **覆盖**：R3（正例）
- **前置**：shell 工作目录切换到 `<fixture>`。
- **步骤**：1) 在 `<fixture>` 内执行 `scs search "npm run check" --json`（不传 `--root`）；2) 与 TC-004 的输出比较命中集。
- **预期**：`data.total === 5`；`(path, line)` 集合与传 `--root <fixture>` 时完全相同；退出码 0。
- **判据**：`d.total===5` 且 `set(paths_from_cwd) === set(['a.md','b.md','c.test.md','d.ts'])` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L70「`--root`（缺省为当前目录）」；docs/prd/20261208210829-scs-search/index.md:L238「默认命中集（pattern `npm run check`，共 5 条」
- **给开发的建议**：路径相对于 `--root` 输出（见附录 P-1），否则本条的 path 相等断言会失败。

### TC-014 `--path a.md b.md` 只搜指定文件

- **覆盖**：R4（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --path a.md b.md --json`；2) 检查命中集。
- **预期**：`data.total === 2`；`path` 只含 `a.md` 与 `b.md`；不含 `c.test.md`、`d.ts`；退出码 0。
- **判据**：`d.total===2 && deepEqual(new Set(matches.map(m=>m.path)), new Set(['a.md','b.md']))` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L255「命中 2 条且 `path` 只含这两个文件」
- **给开发的建议**：`--path` 接受多个值（一次性传完，不要逐文件起进程，见 PRD §6 大仓变慢风险）。

### TC-015 `--path` 指向不存在文件时 exit 2（负例）

- **覆盖**：R4（负例+边界）
- **前置**：确认 `<fixture>/nope.md` 不存在。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --path nope.md`；2) 记录 exit code 与 stdout。
- **预期**：退出码 2；stdout 无匹配行（不返回 `total=0` 的伪成功摘要）。
- **判据**：`exit === 2` 且 `!/^[^:]+:\d+:.+$/m.test(stdout)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L255「`--path nope.md` 时 exit 2 且 stdout 无命中行」
- **给开发的建议**：显式文件清单中任一文件不可读即判 2，不要「跳过坏的、继续搜好的」。

### TC-016 `--path` 显式指定时可越过 `.gitignore`（边界）

- **覆盖**：R4（负例+边界）
- **前置**：`<fixture>/.gitignore` 内容为单行 `ignored/`。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --path ignored/ignored.md --json`；2) 检查命中。
- **预期**：`data.total === 1`；命中 `ignored/ignored.md` 第 1 行；退出码 0。
- **判据**：`d.total===1 && d.matches[0].path==='ignored/ignored.md' && d.matches[0].line===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L276「显式 `--path` 覆盖 ignore」
- **给开发的建议**：显式路径清单优先级高于 ignore 规则；与 TC-045 对照，默认模式仍必须排除该文件。

### TC-017 默认正则：`a.b` 命中两点

- **覆盖**：R5（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "a.b" --root <fixture> --json`；2) 检查命中集。
- **预期**：`data.total === 2`；命中共 `a.md:3`（`a.b 字面量`）与 `b.md:2`（`axb 正则用例`）。
- **判据**：`d.total===2 && deepEqual(pairs, [['a.md',3],['b.md',2]])` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L256「命中 2 条（`a.md:3`、`b.md:2`）」
- **给开发的建议**：默认不要偷偷把 pattern 转义成字面量，否则只剩 1 条。

### TC-018 `--fixed-strings "a.b"` 按字面量匹配（边界）

- **覆盖**：R5（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "a.b" --root <fixture> --fixed-strings --json`；2) 检查命中集。
- **预期**：`data.total === 1`；只有 `a.md:3`；不含 `b.md:2`；退出码 0。
- **判据**：`d.total===1 && d.matches[0].path==='a.md' && d.matches[0].line===3` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L256「`--fixed-strings "a.b"` 命中 1 条（只 `a.md:3`）」
- **给开发的建议**：字面量模式要整体转义（含 `\`、`.`、`*`），不要只处理 `.`。

### TC-019 非法正则表达式时 exit 2（负例）

- **覆盖**：R5（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "[" --root <fixture>`；2) 记录 exit code、stdout、stderr。
- **预期**：退出码 2；stdout 无匹配行；stderr 含可读的正则错误说明。
- **判据**：`exit === 2` 且 `stderr.length > 0` 且 `!/^[^:]+:\d+:.+$/m.test(stdout)` ｜ 依据锚：./README.md:L44「`2`：用法错误或文件读取失败」；docs/prd/20261208210829-scs-search/index.md:L178「Commander 在缺必填参数时默认 exit 1，与 Q-5「2 = 用法或读取错误」冲突」
- **给开发的建议**：正则编译失败必须显式报错退出，不能静默按字面量搜（否则与单引擎语义冲突）。PRD 未逐字写明此分支，见附录 P-4。

### TC-020 `--limit 0` 且 `total > 0` 时退出码为 0

- **覆盖**：R6（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 0 --json`；2) 记录 exit code。
- **预期**：退出码 0（用于先取计数、再决定是否翻页）；`data.total === 5`、`data.shown === 0`。
- **判据**：`exit===0 && d.total===5 && d.shown===0` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L257「有命中 0（含 `--limit 0` 且 `total > 0`）」；docs/prd/20261208210829-scs-search/index.md:L296「`--limit 0` 且 `total > 0` 仍为 0」
- **给开发的建议**：`shown` 为 0 不等于「无命中」，退出码只看 `total`。

### TC-021 零命中时退出码为 1（负例）

- **覆盖**：R6（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "zzz-not-exist" --root <fixture>`；2) 记录 exit code。
- **预期**：退出码 1；stdout 首行为 `# scs-search total=0 shown=0 truncated=false next_offset=-`；无匹配行。
- **判据**：`exit===1` 且 `stdout.split("\n")[0]==="# scs-search total=0 shown=0 truncated=false next_offset=-"` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L257「`scs search "zzz-not-exist" --root <fixture>` 为 1」；docs/prd/20261208210829-scs-search/index.md:L159「`total = 0` 时按 §0 Q-5 返回 exit 1」
- **给开发的建议**：1 在本命令表示「无命中」，与 `scs check` 的「有不合格项」语义不同，README 需并列写明。

### TC-022 缺 `<pattern>` 时 exit 2（负例）

- **覆盖**：R6（负例+边界）
- **前置**：`scs` 已构建（含 `exitOverride` 接管，见 PRD §3.5）。
- **步骤**：1) 执行 `scs search`；2) 记录 exit code。
- **预期**：退出码 2（不是 Commander 默认的 1）；stderr 含缺失参数提示。
- **判据**：`exit === 2` 且 `stderr` 非空 ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L257「缺 `<pattern>` 为 2」；docs/prd/20261208210829-scs-search/index.md:L178「Commander 在缺必填参数时默认 exit 1」
- **给开发的建议**：`exitOverride` 必须在子命令创建前设置，事后再设对已建的 `search` 无效。

### TC-023 非法 `--limit` 取值时 exit 2（负例）

- **覆盖**：R6（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit abc`；2) 再执行 `--limit -1`；3) 分别记录 exit code。
- **预期**：两次均退出码 2；stdout 无匹配行。
- **判据**：`exit1===2 && exit2===2` 且两轮 `!/^[^:]+:\d+:.+$/m.test(stdout)` ｜ 依据锚：./README.md:L44「`2`：用法错误或文件读取失败」；docs/prd/20261208210829-scs-search/index.md:L23「`--limit` 默认 200，`--offset` 默认 0」
- **给开发的建议**：把 `--limit` / `--offset` 声明为整数类型并在解析层报错，别等到计算窗口时抛异常。

### TC-024 `--json` 与用法错误同时出现时 stdout 不落半截信封（边界）

- **覆盖**：R6（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search --json`（缺 pattern）；2) 尝试 `JSON.parse(stdout)`；3) 记录 exit code。
- **预期**：退出码 2；stdout 不能是一个可解析且 `ok === true` 的完整信封（允许为空）。
- **判据**：`exit===2` 且 `(() => { try { const j = JSON.parse(stdout); return j.ok !== true } catch { return true } })()` 为 true ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L182「`commander.missingArgument` / `commander.unknownOption` → exit 2」；docs/prd/20261208210829-scs-search/index.md:L159「但信封不得落成「读取错误」」
- **给开发的建议**：用法错误时不要输出 `ok:true` 的信封，否则调用方会误判为成功。

### TC-025 `scs help search --json` 的 spec 字段齐全

- **覆盖**：R7（正例）
- **前置**：`search` 已注册且 `META` 四项已补。
- **步骤**：1) 执行 `scs help search --json`；2) `JSON.parse(stdout)`；3) 检查 `spec`。
- **预期**：`spec.returns`、`spec.exitCodes`、`spec.examples` 三项均非空；`spec.sideEffects === "read"`；退出码 0。
- **判据**：`s.returns.length>0 && s.exitCodes.length>0 && s.examples.length>0 && s.sideEffects==='read'`（三项为空数组同样判红）｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L258「`spec.returns` / `spec.exitCodes` / `spec.examples` 三项非空且 `spec.sideEffects === "read"`」
- **给开发的建议**：`examples` 至少含一条带 `--root` 的真实可跑命令，别放占位符。

### TC-026 `scs list common --json` 中存在 search 且只读

- **覆盖**：R7（正例）
- **前置**：同 TC-025。
- **步骤**：1) 执行 `scs list common --json`；2) 在数组里找 `name === "search"`。
- **预期**：存在该条目且 `sideEffects === "read"`；退出码 0。
- **判据**：`list.some(x => x.name==='search' && x.sideEffects==='read') === true` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L258「`scs list common --json` 中存在 `name === "search"` 且 `sideEffects === "read"` 的条目」
- **给开发的建议**：注册行必须在 `buildRegistry(program)` 之前，否则本条必红（PRD §3.1 已注明）。

### TC-027 `help search` 的 exitCodes 写明「1 = 无命中」（边界）

- **覆盖**：R7（负例+边界）
- **前置**：同 TC-025。
- **步骤**：1) 执行 `scs help search --json`；2) 在 `spec.exitCodes` 中检索 `1` 的说明文本。
- **预期**：`spec.exitCodes` 同时含 `0`、`1`、`2` 三条；`1` 那条文案含「无命中」或「NO_MATCH」字样。
- **判据**：`exitCodes` 键集合含 `'0','1','2'` 且 `String(exitCodes['1']).match(/无命中|NO_MATCH/) !== null` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L284「README 写清「1 = 无命中」，并在 `scs help search` 的 exitCodes 写明」
- **给开发的建议**：`exitCodes` 用「码 → 文案」映射而不是纯数组，否则下游无法按码取值。

### TC-028 `help search` 自身退出码为 0（边界）

- **覆盖**：R7（负例+边界）
- **前置**：同 TC-025。
- **步骤**：1) 执行 `scs help search --json`；2) 记录 exit code 与 stderr。
- **预期**：退出码 0；stderr 为空（help 展示不应打印错误）。
- **判据**：`exit===0 && stderr.trim()===''` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L183「`commander.helpDisplayed` / `commander.version` → exit 0，且不打印错误」
- **给开发的建议**：`helpDisplayed` 分支要在 catch 里先判再判其余，否则会被兜底成 1。

### TC-029 `--limit 1` 产生截断信号

- **覆盖**：R8（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 1 --json`；2) 检查分页字段。
- **预期**：`data.total === 5`、`data.shown === 1`、`data.truncated === true`、`data.next_offset === 1`；`matches.length === 1` 且为 `a.md:2`。
- **判据**：`d.total===5 && d.shown===1 && d.truncated===true && d.next_offset===1 && d.matches[0].path==='a.md'` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L259「`--limit 1` 时 `data.truncated=true`、`data.next_offset=1`」
- **给开发的建议**：`truncated` 用 `offset + shown < total` 计算，不要用 `shown < limit`。

### TC-030 `--limit 0` 的截断语义（边界）

- **覆盖**：R8（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 0 --json`；2) 检查字段。
- **预期**：`matches === []`、`shown === 0`、`truncated === true`、`next_offset === 0`、`total === 5`。
- **判据**：`d.matches.length===0 && d.shown===0 && d.truncated===true && d.next_offset===0 && d.total===5` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L259「`--limit 0` 时 `matches` 为空、`truncated=true`、`next_offset=0`」
- **给开发的建议**：`next_offset` 为 0 而不是 `null`——它会让调用方拿同一个 offset 继续，语义是「先要计数再翻页」。

### TC-031 `--limit` 超过总数时不截断（边界）

- **覆盖**：R8（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 100 --json`；2) 检查字段。
- **预期**：`total === 5`、`shown === 5`、`truncated === false`、`next_offset === null`；`matches.length === 5`。
- **判据**：`d.total===5 && d.shown===5 && d.truncated===false && d.next_offset===null && d.matches.length===5` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L142「`truncated` 为 `offset + shown < total`；`next_offset` 为 `truncated` 时的 `offset + shown`，否则为 `null`」
- **给开发的建议**：`next_offset` 必须显式为 `null`（JSON null），不要省略该键。

### TC-032 `--offset` 超过总数时窗口为空（边界）

- **覆盖**：R8（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --offset 100 --json`；2) 检查字段与 exit code。
- **预期**：`matches === []`、`shown === 0`、`truncated === false`、`next_offset === null`、`total === 5`；退出码 0（`total > 0`，仍属「有命中」）。
- **判据**：`d.matches.length===0 && d.shown===0 && d.truncated===false && d.next_offset===null && exit===0` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L142「`truncated` 为 `offset + shown < total`；`next_offset` 为 `truncated` 时的 `offset + shown`，否则为 `null`」
- **给开发的建议**：越界 offset 不要报错、不要回绕到第一页。退出码取值 PRD 未逐字写明，见附录 P-3。

### TC-033 文本模式首行带 truncated / next_offset（边界）

- **覆盖**：R8（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 1`；2) 取第 1 行。
- **预期**：第 1 行等于 `# scs-search total=5 shown=1 truncated=true next_offset=1`；其后恰 1 行命中。
- **判据**：`stdout.split("\n")[0]==='# scs-search total=5 shown=1 truncated=true next_offset=1' && 命中行数===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L259「文本模式首行含 `truncated=true` 与 `next_offset=1`」
- **给开发的建议**：文本模式的 `next_offset` 无下一页时为 `-`，有值时输出纯数字，不要输出 `null`。

### TC-034 `--offset 1 --limit 1` 取排序后的第二条

- **覆盖**：R9（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --offset 1 --limit 1 --json`；2) 检查命中。
- **预期**：`matches.length === 1`；唯一命中为 `b.md:1`（排序后索引 1）；`shown === 1`、`next_offset === 2`。
- **判据**：`d.matches.length===1 && d.matches[0].path==='b.md' && d.matches[0].line===1 && d.next_offset===2` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L260「`--offset 1 --limit 1` 返回排序后的第二条」
- **给开发的建议**：offset 作用在排序后的索引上，不能作用在引擎原始输出顺序上。

### TC-035 两页拼接不重不漏（正例）

- **覆盖**：R9（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `--offset 0 --limit 3 --json`；2) 执行 `--offset 3 --limit 3 --json`；3) 拼接两页 `(path, line)` 并去重计数。
- **预期**：第一页 3 条、第二页 2 条；拼接去重后仍为 5 条；合并序列等于默认命中集全序；无重复项。
- **判据**：`p1.length===3 && p2.length===2 && new Set([...p1,...p2]).size===5 && deepEqual([...p1,...p2], 命中集全序)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L260「连续两页无重复、无遗漏；整体按 path、line、column 升序」
- **给开发的建议**：翻页要在同一排序快照上进行；不要在两次调用间依赖文件系统遍历顺序。

### TC-036 `--no-ignore --hidden` 下 7 条仍严格升序（边界）

- **覆盖**：R9（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --no-ignore --hidden --json`；2) 检查条数与序列单调性。
- **预期**：`total === 7`；序列按 `path` 码点、再 `line`、再 `column` 非降；集合等于默认 5 条加 `.hidden/hidden.md:1`、`ignored/ignored.md:1`。
- **判据**：`d.total===7 && isMonotonic(matches.map(m=>[m.path,m.line,m.column])) && setEq(paths, 7 条期望集合)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L139「按 `path` 升序、`line` 升序、`column` 升序排序」
- **给开发的建议**：排序键用 `(path, line, column)` 三元组的字节序比较；`path` 排序规则 PRD 未指定 collation，见附录 P-2。

### TC-037 同一命令连续两次输出逐字节一致（边界）

- **覆盖**：R9（负例+边界）
- **前置**：同 TC-001；期间不改动 `<fixture>`。
- **步骤**：1) 连续执行两次 `scs search "npm run check" --root <fixture> --json`；2) 比较两次 stdout 文本。
- **预期**：两次 stdout 完全相等（同排序、同字段顺序）；退出码均为 0。
- **判据**：`run1.stdout === run2.stdout` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L165「稳定性：`--offset` 基于排序后的索引，不基于文件系统遍历顺序」
- **给开发的建议**：不要引入时间戳或随机顺序的键；`files` 也要稳定排序。

### TC-038 `--out` 写全量 NDJSON（正例）

- **覆盖**：R10（正例）
- **前置**：`<tmp>\out.ndjson` 不存在或已清空。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --out <tmp>\out.ndjson`；2) 读该文件；3) 按行 `JSON.parse`。
- **预期**：文件存在且行数 5；每行可 parse 且含 `path` / `line` / `column` / `text`；行序等于默认命中集；退出码 0。
- **判据**：`lines.length===5 && lines.every(l=>['path','line','column','text'].every(k=>k in JSON.parse(l)))` 且 `deepEqual(pairs, 命中集全序)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L261「文件行数等于 `total`；每行可 JSON.parse 且含 `path` / `line` / `column` / `text`」
- **给开发的建议**：写文件用 `\n` 分行并以换行结尾，最后一行为完整 JSON；不要写数组包一层。

### TC-039 `--out` 时 stdout 只回摘要且分页字段归零（边界）

- **覆盖**：R10（负例+边界）
- **前置**：同 TC-038。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --out <tmp>\out.ndjson --json`；2) 检查 `data` 与 stdout 摘要。
- **预期**：`data.matches === []`、`data.shown === 0`、`data.truncated === false`、`data.next_offset === null`；`data.out` 含输出路径；文本模式下摘要含 `out=`。
- **判据**：`d.matches.length===0 && d.shown===0 && d.truncated===false && d.next_offset===null && typeof d.out==='string' && d.out.includes('out.ndjson')` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L261「`data.matches` 为空、`data.shown=0`、`data.truncated=false`、`data.next_offset=null`」
- **给开发的建议**：`--out` 与 `--json` 同时给时，摘要仍要是合法 JSON，`out` 放在 `data` 内（PRD §3.4 允许可选字段）。

### TC-040 `--out` 目标不可写时 exit 2（负例）

- **覆盖**：R10（负例+边界）
- **前置**：确认 `<tmp>\no-such-dir\` 不存在（不预先创建）。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --out <tmp>\no-such-dir\out.ndjson`；2) 记录 exit code。
- **预期**：退出码 2；不产生半成品文件；stderr 有可读错误。
- **判据**：`exit===2 && !fs.existsSync('<tmp>/no-such-dir/out.ndjson')` ｜ 依据锚：./README.md:L44「`2`：用法错误或文件读取失败」；docs/prd/20261208210829-scs-search/index.md:L274「exit 2 并给安装提示」
- **给开发的建议**：写入失败要报错退出，不能「假装成功只回摘要」；也不建议自动 mkdir -p。

### TC-041 `--out` 产物是全量，不受 `--limit` 影响（边界）

- **覆盖**：R10（负例+边界）
- **前置**：同 TC-038。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --limit 1 --out <tmp>\out.ndjson --json`；2) 统计文件行数。
- **预期**：文件 5 行（全量）；`data.total === 5`；`data.matches === []`、`shown === 0`。
- **判据**：`lines.length===5 && d.total===5 && d.shown===0` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L148「文件写全量 NDJSON，每行 `{ path, line, column, text }`；stdout 只回摘要」
- **给开发的建议**：`--out` 与 `--limit` 组合语义是「文件全量、stdout 归零」，`limit` 不裁剪文件。

### TC-042 `--files-only` 给文件清单与每文件计数

- **覆盖**：R11（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --files-only --json`；2) 检查 `data`。
- **预期**：`data.matches === []`；`data.files.length === 4`；`data.total === 4`（文件数）；`c.test.md` 的 `count === 2`；退出码 0。
- **判据**：`d.matches.length===0 && d.files.length===4 && d.total===4 && d.files.find(f=>f.path==='c.test.md').count===2` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L262「`data.total=4`（`a.md`/`b.md`/`c.test.md`/`d.ts`，`c.test.md` 的 `count` 为 2）」
- **给开发的建议**：`--files-only` 下 `total` 的单位从「命中条数」切成「文件数」，需在 help 里写明，否则调用方会误解。

### TC-043 `--files-only` 的分页作用在文件列表上（边界）

- **覆盖**：R11（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --files-only --limit 1 --json`；2) 检查分页字段。
- **预期**：`files.length === 1`（窗口）；`shown === 1`（`--files-only` 下 `shown` 是窗口内**文件数**，不是命中数）；`total === 4`（全量文件数）；`truncated === true`；`next_offset === 1`。
- **判据**：`d.files.length===1 && d.shown===1 && d.total===4 && d.truncated===true && d.next_offset===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L262「`--limit 1` 时 `truncated=true`、`next_offset=1`」；docs/prd/20261208210829-scs-search/index.md:L156「`--files-only` 模式下 `data.files` 是分页窗口」
- **给开发的建议**：`--files-only` 的 offset/limit 单位是文件，不要先按命中分页再聚合。

### TC-044 `--files-only` 零命中时文件数为 0（边界）

- **覆盖**：R11（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "zzz-not-exist" --root <fixture> --files-only --json`；2) 检查字段与 exit code。
- **预期**：`data.files === []`、`data.matches === []`、`data.total === 0`、`truncated === false`、`next_offset === null`；退出码 1。
- **判据**：`d.files.length===0 && d.total===0 && d.truncated===false && d.next_offset===null && exit===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L262「`data.matches` 为空；`data.files` 为 `[{ path, count }]`」；docs/prd/20261208210829-scs-search/index.md:L267「exit 1」
- **给开发的建议**：`--files-only` 的零命中沿用 `NO_MATCH` 语义（PRD 未逐字写明，见附录 P-5），不要因模式切换改变退出码。

### TC-045 默认遵守 `.gitignore`（正例）

- **覆盖**：R12（正例）
- **前置**：`<fixture>/.gitignore` 为单行 `ignored/`；`ignored/ignored.md` 存在且含一处命中。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 检查 path 集合。
- **预期**：`total === 5`；无任何 `ignored/` 前缀的 path；不含 `ignored/ignored.md`。
- **判据**：`d.total===5 && !d.matches.some(m=>m.path.startsWith('ignored/'))` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L263「默认命中 5 条且不含 `ignored/`」
- **给开发的建议**：ignore 由引擎默认行为提供，不要自己再写一套 glob 过滤（会出现两套语义）。

### TC-046 `--no-ignore` 纳入被忽略文件（边界）

- **覆盖**：R12（负例+边界）
- **前置**：同 TC-045。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --no-ignore --json`；2) 检查条数与命中。
- **预期**：`total === 6`；含 `ignored/ignored.md` 第 1 行；其余 5 条不变。
- **判据**：`d.total===6 && d.matches.some(m=>m.path==='ignored/ignored.md' && m.line===1)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L263「`scs search "npm run check" --root <fixture> --no-ignore --json` 命中 6 条且含 `ignored/ignored.md:1`」
- **给开发的建议**：`--no-ignore` 只关 gitignore 一族规则，不要顺带把隐藏文件也放出来（那是 `--hidden` 的职责）。

### TC-047 默认跳过隐藏文件（正例）

- **覆盖**：R13（正例）
- **前置**：`.hidden/hidden.md` 存在且含一处命中。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 检查 path 集合。
- **预期**：`total === 5`；无任何 `.hidden/` 前缀；不含 `.hidden/hidden.md`。
- **判据**：`d.total===5 && !d.matches.some(m=>m.path.startsWith('.hidden/'))` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L264「默认命中 5 条且不含 `.hidden/`」
- **给开发的建议**：隐藏判定要针对路径每一段，不只针对根目录下的点文件。

### TC-048 `--hidden` 纳入隐藏文件（边界）

- **覆盖**：R13（负例+边界）
- **前置**：同 TC-047。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --hidden --json`；2) 检查条数与命中。
- **预期**：`total === 6`；含 `.hidden/hidden.md` 第 1 行。
- **判据**：`d.total===6 && d.matches.some(m=>m.path==='.hidden/hidden.md' && m.line===1)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L264「`--hidden` 后命中 6 条且含 `.hidden/hidden.md:1`」
- **给开发的建议**：`--hidden` 与 `--no-ignore` 互相独立，两个都有时才应到 7 条（见 TC-036）。

### TC-049 `--max-count 1` 每文件只留首条（正例）

- **覆盖**：R14（正例）
- **前置**：同 TC-001；`c.test.md` 有两处命中。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --max-count 1 --json`；2) 统计条数与 `c.test.md` 的行号。
- **预期**：`total === 4`；`c.test.md` 只出现 1 条且 `line === 1`；其余文件各 1 条。
- **判据**：`d.total===4 && d.matches.filter(m=>m.path==='c.test.md').length===1 && d.matches.find(m=>m.path==='c.test.md').line===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L265「`--max-count 1` 命中 4 条，`c.test.md` 只出现 1 条（`:1`）」
- **给开发的建议**：`--max-count` 在排序与分页**之前**做裁剪（PRD §3.4 处理顺序第 2 步），否则 `total` 与 `shown` 会错位。

### TC-050 `--max-count` 大于单文件命中数时无影响（边界）

- **覆盖**：R14（负例+边界）
- **前置**：同 TC-049。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --max-count 99 --json`；2) 与 TC-004 输出的命中集比对。
- **预期**：`total === 5`、`shown === 5`；`c.test.md` 仍 2 条（`:1`、`:2`）；与默认命中集完全相同。
- **判据**：`d.total===5 && d.matches.filter(m=>m.path==='c.test.md').length===2` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L138「按 `--max-count` 做每文件上限（默认不限）」
- **给开发的建议**：上限只做「取前 N 条」，超出上限时不必报错、不必提示。

### TC-051 `--max-count` 与 `--files-only` 的计数一致（边界）

- **覆盖**：R14（负例+边界）
- **前置**：同 TC-049。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --max-count 1 --files-only --json`；2) 检查 `files` 计数。
- **预期**：`total === 4`；`c.test.md` 的 `count === 1`；`sum(count) === 4`。
- **判据**：`d.total===4 && d.files.find(f=>f.path==='c.test.md').count===1 && d.files.reduce((s,f)=>s+f.count,0)===4` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L138「按 `--max-count` 做每文件上限」；docs/prd/20261208210829-scs-search/index.md:L265「`c.test.md` 只出现 1 条（`:1`）」；docs/superpowers/specs/20261208210829-scs-search.md:L97「S-49｜`--files-only` 的 `count` 取 `--max-count` 裁剪后的条数」
- **给开发的建议**：`--files-only` 的 count 必须是裁剪后的条数，不能是裁剪前的原始条数。

### TC-052 搜索前后 fixture 内容与 mtime 不变（正例）

- **覆盖**：R15（正例）
- **前置**：记录 `<fixture>` 下全部文件（含 `.gitignore`、`e.bin`）的 `sha256` 与 `mtime` 快照。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 重新采集快照并逐项比对。
- **预期**：8 个文件的 `sha256` 与 `mtime` 全部不变；退出码 0。
- **判据**：`beforeHash === afterHash && beforeMtime === afterMtime`（逐文件）｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L266「跑一次搜索前后，`src/commands/__fixtures__/search/` 下所有文件内容 hash 与 mtime 不变」
- **给开发的建议**：不要为了提速写临时缓存文件到被搜目录，否则 mtime 判据会红。

### TC-053 组合模式（`--out` + `--files-only` 分开跑）仍只读（边界）

- **覆盖**：R15（负例+边界）
- **前置**：同 TC-052；`<tmp>` 在仓库外。
- **步骤**：1) 先跑 `--out <tmp>\out.ndjson`；2) 再跑 `--files-only --json`；3) 重新采集 `<fixture>` 快照。
- **预期**：`<fixture>` 下 hash 与 mtime 不变；`--out` 产物只出现在 `<tmp>`，`<fixture>` 内不新增文件（文件数仍为 8）。
- **判据**：`afterHash === beforeHash && fixtureFiles.length === 8 && !fs.existsSync('<fixture>/out.ndjson')` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L75「只读，不改任何文件」；docs/prd/20261208210829-scs-search/index.md:L266「`sideEffects === "read"`」
- **给开发的建议**：`--out` 的相对路径要相对调用方 cwd 解析，不要相对 `--root`，否则会写进被搜目录。

### TC-054 零命中 JSON 态 `NO_MATCH` 且 exit 1（正例）

- **覆盖**：R16（正例）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "zzz-not-exist" --root <fixture> --json`；2) `JSON.parse`；3) 检查字段。
- **预期**：`ok === true`、`code === 'NO_MATCH'`、`warnings` 为数组；`data.total === 0`、`data.matches === []`、`data.files === []`、`data.shown === 0`、`data.truncated === false`、`data.next_offset === null`；退出码 1。
- **判据**：`j.ok===true && j.code==='NO_MATCH' && d.total===0 && d.matches.length===0 && d.files.length===0 && d.next_offset===null && exit===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L161「`{ ok: true, code: 'NO_MATCH', data: { matches: [], files: [], total: 0, shown: 0, truncated: false, next_offset: null }, warnings: [] }`」
- **给开发的建议**：`code` 入参要支持字符串原样透出，不能把 `NO_MATCH` 折回 `USAGE`。

### TC-055 零命中文本模式的摘要形状（边界）

- **覆盖**：R16（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "zzz-not-exist" --root <fixture>`；2) 检查首行与行数。
- **预期**：首行等于 `# scs-search total=0 shown=0 truncated=false next_offset=-`；stdout 仅 1 行（无匹配行）；退出码 1。
- **判据**：`lines.length===1 && lines[0]==='# scs-search total=0 shown=0 truncated=false next_offset=-' && exit===1` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L146「摘要固定在匹配行之前」；docs/prd/20261208210829-scs-search/index.md:L159「`total = 0` 时按 §0 Q-5 返回 exit 1」
- **给开发的建议**：零命中不要打印 `no matches found` 之类额外文案，否则「仅 1 行」判据会红。

### TC-056 零命中不会被误判成用法错误（边界）

- **覆盖**：R16（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "zzz-not-exist" --root <fixture> --json`；2) 记录 exit code 与 `code`。
- **预期**：`code !== 'USAGE'`；退出码为 1 而非 2。
- **判据**：`j.code==='NO_MATCH' && exit!==2` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L159「但信封不得落成「读取错误」」；docs/prd/20261208210829-scs-search/index.md:L163「`code === 2` 仍映射 `'USAGE'`」
- **给开发的建议**：`exit 1` 走的是「业务结果」通道，catch 分支不要把它兜成 2。

### TC-057 默认跳过二进制文件（正例）

- **覆盖**：R17（正例）
- **前置**：`e.bin` 第 0 字节为 `0x00`，第 2 行含一处 `npm run check`。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --json`；2) 检查 path 集合。
- **预期**：`total === 5`；`path` 不含 `e.bin`。
- **判据**：`d.total===5 && !d.matches.some(m=>m.path==='e.bin')` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L268「默认命中 5 条且 `path` 不含 `e.bin`（`e.bin` 第 0 字节为 NUL，二进制判定先于任何命中）」
- **给开发的建议**：二进制判定用 NUL 探测而不是扩展名，否则改名的二进制文件会漏检。

### TC-058 `--files-only` 同样排除二进制（边界）

- **覆盖**：R17（负例+边界）
- **前置**：同 TC-057。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --files-only --json`；2) 检查 `files`。
- **预期**：`data.total === 4`；`files` 中无 `e.bin`；`sum(count) === 5`。
- **判据**：`d.total===4 && !d.files.some(f=>f.path==='e.bin') && d.files.reduce((s,f)=>s+f.count,0)===5` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L268「`--files-only` 下同样不含 `e.bin`，由 V-11 的 `total=4` 覆盖」
- **给开发的建议**：文件清单模式与命中模式必须共用同一套二进制过滤，别写两处。

### TC-059 放宽 ignore 与隐藏后仍排除二进制（边界）

- **覆盖**：R17（负例+边界）
- **前置**：同 TC-057；`.hidden/hidden.md` 与 `ignored/ignored.md` 各含一处命中。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --no-ignore --hidden --json`；2) 检查总数与 `e.bin`。
- **预期**：`total === 7`；`path` 不含 `e.bin`。
- **判据**：`d.total===7 && !d.matches.some(m=>m.path==='e.bin')` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L235「第 0 字节为 `0x00`（先于任何命中），第 2 行含一处 `npm run check`」；docs/prd/20261208210829-scs-search/index.md:L268「默认命中 5 条且 `path` 不含 `e.bin`」
- **给开发的建议**：`--no-ignore` / `--hidden` 都不应关闭二进制过滤；如需要该能力，应另立开关，不要复用这两个参数。

### TC-060 `--max-count` 取值非法时 exit 2（负例）

- **覆盖**：R14（负例+边界）
- **前置**：同 TC-049。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --max-count 0`；2) 再执行 `--max-count -1`；3) 再执行 `--max-count abc`；4) 分别记录 exit code、stdout 首行与 stderr。
- **预期**：三次均退出码 2；三次 stdout 均不出现摘要行（不以 `# scs-search ` 开头）；stderr 有可读错误说明。
- **判据**：`exitZero===2 && exitNeg===2 && exitAbc===2` 且三轮均 `!/^# scs-search /m.test(stdout)` 且三轮 `stderr.trim().length>0` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L138「按 `--max-count` 做每文件上限（默认不限）」；./README.md:L44「`2`：用法错误或文件读取失败」；docs/superpowers/specs/20261208210829-scs-search.md:L199「`--max-count` 非整数或 < 1」
- **给开发的建议**：把 `--max-count` 声明为正整数并在解析层报错，不要在裁剪阶段把 0 静默当成「不限」或「全丢」。

### TC-061 `--files-only` 不与 `--json` 同用（负例）

- **覆盖**：R11（负例+边界）
- **前置**：同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --files-only`；2) 记录 exit code、stdout、stderr。
- **预期**：退出码 2；stderr 有可读错误说明；stdout 不出现 `path\tcount` 形态的行（制表符分隔的两段行）。
- **判据**：`exit===2 && stderr.trim().length>0 && !/^[^\t]+\t\d+$/m.test(stdout)` ｜ 依据锚：docs/prd/20261208210829-scs-search/index.md:L147「`--files-only`：`data.files` 为窗口内的 `[{ path, count }]`」；./README.md:L44「`2`：用法错误或文件读取失败」；docs/superpowers/specs/20261208210829-scs-search.md:L219「本期只支持 `--json`」
- **给开发的建议**：把「仅 `--json` 可用」写进参数校验前置分支并在 stderr 明说缺 `--json`，不要退化成文本模式的 `path\tcount` 输出。

### TC-062 `--out` 与 `--files-only` 同给时按 `--out` 执行（负例+边界）

- **覆盖**：R10（负例+边界）
- **前置**：`<tmp>\out.ndjson` 不存在或已清空；`<fixture>` 同 TC-001。
- **步骤**：1) 执行 `scs search "npm run check" --root <fixture> --files-only --out <tmp>\out.ndjson --json`；2) `JSON.parse(stdout)`；3) 统计 `<tmp>\out.ndjson` 的行数。
- **预期**：退出码 0；`data.files` 为空（`--files-only` 被 `--out` 覆盖，不产出文件清单）；`data.shown === 0`；`data.truncated === false`；`data.next_offset === null`；`data.out` 含 `out.ndjson`；`<tmp>\out.ndjson` 行数为 5（全量，不受 `--files-only` 影响）。
- **判据**：`exit===0 && d.files.length===0 && d.shown===0 && d.truncated===false && d.next_offset===null && d.out.includes('out.ndjson') && lines.length===5` ｜ 依据锚：docs/superpowers/specs/20261208210829-scs-search.md:L220「`--out` 优先于 `--files-only`，同给时按 `--out` 执行」；docs/superpowers/specs/20261208210829-scs-search.md:L85「`--out` 时 `matches` 为空、`shown=0`、`truncated=false`、`next_offset=null`」；docs/prd/20261208210829-scs-search/index.md:L148「文件写全量 NDJSON，每行 `{ path, line, column, text }`；stdout 只回摘要」
- **给开发的建议**：参数优先级判定放在模式分派最前面（`--out` > `--files-only`），否则两条分支各写一遍会同时产出文件与 `files` 清单，`files` 归空判据必红。

---

## 5 覆盖账（自检）

| 项 | 值 |
|---|---|
| 用例总数 | 62（TC-001 – TC-062，连续无缺号） |
| 正例 | 24 |
| 负例 + 边界 | 38 |
| y ≥ x 是否成立 | 成立（38 ≥ 24） |
| R1–R17 覆盖 | 全命中，每 R 至少 2 条 |
| 必测负例/边界清单核对 | 缺 `<pattern>`（TC-022）、`--root` 不存在（TC-011）、`--path` 不存在（TC-015）、`--limit 0`（TC-020/TC-030）、`--limit` 超总数（TC-031）、`--offset` 超总数（TC-032）、零命中（TC-021/TC-044/TC-054/TC-055/TC-056）、`.gitignore` 命中文件（TC-045/TC-046/TC-016）、隐藏文件（TC-047/TC-048）、二进制（TC-057/TC-058/TC-059）、`--max-count` 大于单文件命中数（TC-050）、`--out` 不可写（TC-040）、首行摘要在 stdout 第一行（TC-003）——共 13 类，全部有用例 |

## 附录 A 未覆盖项与疑点（问题项，非空）

| 编号 | 类型 | 内容 | 依据锚 | 建议处置 |
|---|---|---|---|---|
| P-1 | 疑点 | `path` 是相对 `--root` 还是仓库/绝对路径，PRD 只规定分隔符为 `/`，未规定基准。本档所有 path 断言按「相对 `--root`」写。**已在 spec §3.4 裁决**：`path` 相对 `--root`。 | docs/prd/20261208210829-scs-search/index.md:L154「`path` 统一用 `/` 分隔」 | spec 定稿前补一句基准，否则 TC-005/TC-013/TC-014 会因基准不同而红。 |
| P-2 | 疑点 | `path` 升序的 collation（码点序 / 平台序 / 忽略大小写）未定义；`.hidden/hidden.md` 与 `a.md` 的先后依赖此规则。**已在 spec §3.4 裁决**：按 Unicode 码点。 | docs/prd/20261208210829-scs-search/index.md:L139「按 `path` 升序、`line` 升序、`column` 升序排序」 | 明确「按 Unicode 码点比较」，本档 TC-036 用单调性断言规避歧义。 |
| P-3 | 疑点 | `--offset` 超过 `total` 时的退出码 PRD 未写；本档按「`total > 0` 即 0」判。**已在 spec §3.4 裁决**：仍按 `total` 判 exit 0。 | docs/prd/20261208210829-scs-search/index.md:L257「有命中 0（含 `--limit 0` 且 `total > 0`）」 | 建议明确为 exit 0。 |
| P-4 | 疑点 | 非法正则的退出码未逐字写明；本档按 README「用法错误 = 2」判。**已在 spec §3.4 裁决**：exit 2 + `code:'USAGE'`。 | ./README.md:L44「`2`：用法错误或文件读取失败」 | 建议在 `exitCodes` 里补「正则编译失败 = 2」。 |
| P-5 | 疑点 | `--files-only` 零命中的 `code` 未写；本档按 `NO_MATCH` 判。**已在 spec §3.4 裁决**：同为 `NO_MATCH` + exit 1。 | docs/prd/20261208210829-scs-search/index.md:L161「code: 'NO_MATCH'」 | 建议补一句「`--files-only` 零命中同为 `NO_MATCH` + exit 1」。 |
| P-6 | 未覆盖 | 已裁：`--files-only` 本期仅与 `--json` 同用，单独给 exit 2（见 TC-061）；文本模式形态不在本期契约内。 | docs/prd/20261208210829-scs-search/index.md:L147「`--files-only`：`data.files` 为窗口内的 `[{ path, count }]`」 | 若要支持文本模式，需先在 spec 定格式，再补 1 条正例。 |
| P-7 | 未覆盖 | 已裁：`--max-count < 1` 或非整数 → exit 2（TC-060）；`--out` 优先于 `--files-only`，同给时按 `--out` 执行（TC-062）；`--path` 与 `--include` 同给本期不校验、不作验收项。 | docs/prd/20261208210829-scs-search/index.md:L138「按 `--max-count` 做每文件上限（默认不限）」 | 已裁，本期不再补用例。 |
| P-8 | 未覆盖 | WASM ripgrep 加载失败分支（exit 2 + 安装提示）需刻意破坏依赖环境，属环境注入型用例，本档不设；建议由 spec 单独出一条集成用例。 | docs/prd/20261208210829-scs-search/index.md:L274「exit 2 并给安装提示；不做纯 JS 兜底」 | 需要可注入的加载失败开关，否则不可机判。 |

> 问题项不为空（8 条），故不写「全过、无问题」；其中 P-1–P-5 已在 spec §3.4 裁决，P-6、P-7 已裁为本期契约（对应 TC-061、TC-060），P-8 仍需可注入的加载失败开关。

## 附录 B 越界处置记录

| 项 | 内容 |
|---|---|
| 本轮写入的文件 | 仅 `docs/superpowers/specs/20261208210829-scs-search-testcase.md`（首轮新建；评审修订轮只改本文件） |
| 改前/改后 sha256 | 不可提供：本席无命令授权，无法计算哈希；改前基线为本轮开始时的文件原文（首轮产出） |
| 是否可复原 | 不适用（无需复原：本轮未触碰 spec / PRD / 源码） |
| 执行的命令 | 无（本席无命令授权，未跑任何命令） |
| 复算方 | 不由本席复算；如需复算，请另派一席按本表逐项核对文件清单与 git 状态 |

## 附录 C 可复跑命令索引

| 场景 | 命令 |
|---|---|
| 默认文本 | `scs search "npm run check" --root src/commands/__fixtures__/search` |
| 默认 JSON | `scs search "npm run check" --root src/commands/__fixtures__/search --json` |
| 截断 | `scs search "npm run check" --root src/commands/__fixtures__/search --limit 1 --json` |
| 两页拼接 | `scs search "npm run check" --root src/commands/__fixtures__/search --offset 0 --limit 3 --json` 与 `--offset 3 --limit 3` |
| 放宽边界 | `scs search "npm run check" --root src/commands/__fixtures__/search --no-ignore --hidden --json` |
| 零命中 | `scs search "zzz-not-exist" --root src/commands/__fixtures__/search --json` |
| help / list | `scs help search --json`；`scs list common --json` |
