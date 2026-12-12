# scs

常用脚本 CLI 工具：审查账本取数与核对、判据与技能体检、文档路径与命名、能力评测、文本度量、目录搜索。

- 运行时：Node.js ≥ 20
- 技术栈：TypeScript + Commander + Inquirer + Vitest
- 全局命令：`scs`

## 安装

```bash
npm install
npm run localG        # 构建并全局安装（npm run build && npm install -g .）
scs --version         # 验证安装
```

`localG` 会先编译到 `dist/` 再全局安装；`package.json` 的 `files` 只发布 `dist/`，跳过构建会装出一个没有可执行代码的空壳。

卸载：`npm uninstall -g @seedhuang/skill-common-script`

## 快速开始

```bash
scs help              # 查看全部脚本的详细用法
scs help ledger       # 查看单个命令的详细用法
scs list              # 只看命令组
scs time              # 取当前时间
scs search "TODO" --root . --json
```

## 命令一览

6 个组、22 个叶子命令。`读` = 只读取不写入；`写` = 会落盘。

| 命令 | 用途 | 读写 |
| --- | --- | --- |
| `scs help [command...]` | 查看全部或单个脚本的详细用法 | 读 |
| `scs list [group]` | 列出命令组，或组内命令 | 读 |
| `scs doctor` | 校验命令自描述完整性（params / returns / exitCodes / examples） | 读 |
| `scs version` | 输出版本、Node 版本与最低 skill 版本 | 读 |
| `scs time` | 输出当前时间（默认 `HH:MM:SS`） | 读 |
| `scs search <pattern>` | 在目录中搜索文本：排序、分页、文件清单、NDJSON 导出与 JSON 信封 | 读 |
| `scs ledger gate <progressPath>` | 核对 `progress.md` 轮次账的起止与耗时是否填全 | 读 |
| `scs ledger numbers <dir>` | 核对账本数字：算术自洽 / 卡片实数 / 族号计数 / 副本禁令 | 读 |
| `scs check observable` | 扫描规则投影与 `skills/`：主观词命中且无可观察标记即失败 | 读 |
| `scs check skills` | 技能体检：跨技能路径引用 / 自引用带前缀 / 守卫路径字符串比较 | 读 |
| `scs check rules` | 规则体检：按 criteria 评分（单条或全库） | 读 |
| `scs check landings` | 核对账本里的 `path:line` 是否真实存在 | 读 |
| `scs check criteria-engine` | 校验判据引擎：schema / testcase / 渲染物一致性 + 分层预算 | 读 |
| `scs doc init` | 生成默认 `doc-placement.json` | 写 |
| `scs doc name [dirs...]` | 校验命名 / 按目录规则给建议名 | 读 |
| `scs doc new` | 按目录布局新建文档 | 写 |
| `scs doc tree` | 校验目录结构（目录带戳 + 必需文件） | 读 |
| `scs doc rename <old> <new>` | 改名并回写引用（默认 dry-run） | 写 |
| `scs doc migrate` | 批量补时间戳 / 单文件转目录（默认 dry-run） | 写 |
| `scs eval rule` | rule 评测：R1 理解力 / R2 形式执行 / R3 语义可核 | 读 |
| `scs eval agent` | agent 评测：A1–A5 用例判分（证据非空才算过） | 读 |
| `scs measure text` | 度量一个文本文件的字符数、行数、字节数与 token 估算 | 读 |

退出码统一约定：

- `0`：通过，无不合格项
- `1`：有不合格项
- `2`：用法错误或文件读取失败

各命令的 `1` 含义不同（例如 `scs search` 的 `1` 是「无命中」、`scs doc rename` 的 `1` 是「有同名冲突」），每个命令小节都给了自己的退出码表。完整清单可用 `scs help <命令> --json` 的 `exitCodes` 字段取。

## scs help

```bash
scs help                  # 全部脚本、参数、选项
scs help ledger           # 单个命令（含子命令）
scs help ledger gate      # 按两级路径定位子命令
scs help search --json    # 命令 spec：params / returns / exitCodes / examples / sideEffects
```

输出内容直接从命令注册信息生成，新增命令后无需再改帮助文案。

注意：**文本模式只渲染 用法 / 参数 / 选项**；`returns`、`exitCodes`、`examples` 只在 `scs help <命令> --json` 里输出。

## scs list

```bash
scs list                  # 组清单：组名 / 命令数 / 组描述
scs list check            # 组内命令：命令名 / returns.type / sideEffects / 描述
scs list check --json
```

| 参数 | 说明 |
| --- | --- |
| `[group]` | 命令组名；不传则只列组 |

| 选项 | 说明 |
| --- | --- |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 1 | 未使用 |
| 2 | 未知 group |

## scs doctor

```bash
scs doctor
scs doctor --json
```

校验每个命令的自描述完整性：`params` / `returns` / `exitCodes` / `examples` / `sideEffects` 缺任一项即失败。成功输出 `doctor ok（N commands）`。

| 选项 | 说明 |
| --- | --- |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 全部命令元数据齐全 |
| 1 | 有命令缺元数据 |
| 2 | 用法错 |

## scs version

```bash
scs version
# scs 0.3.0（node v24.22.2，minSkillVersion 0.3.0）
scs version --json
```

| 选项 | 说明 |
| --- | --- |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 2 | 用法错 |

## scs time

```bash
scs time
# 14:32:07
```

输出本地时区的 `HH:MM:SS`。用途是给审查账本取「开始/结束」时间，避免凭感觉填写。

| 选项 | 说明 |
| --- | --- |
| `--datetime` | 输出 `YYYY-MM-DD HH:MM:SS` |
| `--iso` | 输出 ISO 8601 |
| `--json` | 以 JSON 信封输出 `{iso,datetime,epoch}` |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 2 | 用法错 |

## scs ledger gate

```bash
scs ledger gate ./docs/reviews/round-1/progress.md
```

在 `progress.md` 中找表头形如 `| 轮 | 起止 | 耗时 | … |` 的轮次账表，逐行核对：

- 起止：`HH:MM~HH:MM`、`HH:MM:SS~HH:MM:SS`，或显式「未取数」；整格留空、只填一端、格式非法 → `[FAIL]`
- 耗时：`N m` 或显式「未取数」；留空 → `[FAIL]`
- 软提示 `[WARN]`：出现「未取数」、时间带加粗/括号注释、轮次账行数与 `## 第 N 轮` 小节数不一致

| 参数 | 说明 |
| --- | --- |
| `<progressPath>` | `progress.md` 路径 |

| 选项 | 说明 |
| --- | --- |
| `--json` | 以 JSON 信封输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 无 FAIL（可能仍有 WARN） |
| 1 | 有 FAIL |
| 2 | 找不到轮次账表、表头缺「起止」或「耗时」列、数据行为 0、文件读不到 |

示例输出：

```
[WARN] 第 2 轮：耗时标「未取数」（诚实记录合法，但不该成为常态）
[FAIL] 第 3 轮：起止只填了一端「14:02~」（起/止必须成对，缺的那端标「未取数」）
```

## scs ledger numbers

```bash
scs ledger numbers ./docs/reviews/round-1
```

目录内 `progress.md` 必需，`problems.md` / `cards.md` 可选（缺失会 WARN 并跳过依赖它的检查）。缺 `progress.md` 直接 exit 2，不会静默通过。

核对项：

- C1 算术自洽：`N 个问题（P0 a / P1 b / P2 c）` 类声明需满足 `a + b + c = N`
- C2 卡片实数：只校验同时含「卡级」与「张」的声明，与 `cards.md` 中 `#### XX-1-01 【P0】` 标题的真实计数比对；卡片标题缺级别标记时跳过（避免假红）
- C3 族号计数：`- **P1 族 15 个**：F3 …；F17 …` 中声明的个数需与列出的不同 `F` 编号数一致（候选段不计入）
- C4 副本禁令：`## 第 N 轮` 小节内不得重复写该轮总量或分布（如「共 12 张」「12 张（卡级 P0 3 …）」「归并：P0 …」）

| 参数 | 说明 |
| --- | --- |
| `<dir>` | 评审目录（含 `progress.md`；`problems.md` / `cards.md` 可选） |

| 选项 | 说明 |
| --- | --- |
| `--json` | 以 JSON 信封输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 无 FAIL |
| 1 | 有 FAIL |
| 2 | 目录不存在、缺 `progress.md`、未传目录 |

## scs check observable

扫描规则投影与 `skills/`，判定口径：

- 跳过标题行、代码围栏内的内容
- 某行命中主观词（`terms`），且它所在的「最小语义块」内没有任何可观察标记（`markers` 的正则）→ 记为命中
- 最小语义块：bullet 及其缩进子块，或连续段落，或紧随的连续表格
- `rules/observable-criteria.md` 是规则文档，单独走「不得复制词表」检查，不参与上述判定

```bash
scs check observable
scs check observable --json
scs check observable --root ./retro-skill
scs check observable --rules-dir ./output/rules
scs check observable --terms ./tools/quality/observable-terms.json --exempt ./tools/quality/observable-exempt.json
```

| 选项 | 说明 |
| --- | --- |
| `--check` | 兼容旧调用（本命令默认即检查模式） |
| `--json` | 以 JSON 输出报告（结果在首行） |
| `--root <dir>` | 扫描根，默认当前目录 |
| `--rules-dir <dir>` | 规则投影目录，默认 `<root>/output/rules`，缺则 `<root>/rules` |
| `--terms <file>` | 词表，默认 `<root>/tools/quality/observable-terms.json` |
| `--exempt <file>` | 豁免清单，默认 `<root>/tools/quality/observable-exempt.json` |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项 |
| 2 | 用法或输入错 |

前置条件不满足时 exit 2，包括：扫描根不是目录、规则目录或 `skills/` 缺失、扫描到 0 个 `.md`、未显式指定 `--root` 时 `skills/` 下 0 个 `.md`、词表/豁免 JSON 结构非法、正反例样例不成立、豁免锚点不唯一。

输出示例：

```
rules/example.md:12  term=清晰  无结构化可观察标记
[stale] rules/example.md  contains 未命中：旧锚点
check-observable fail（命中 1 行 / stale 1 条）
```

通过时输出 `check-observable ok`；前置失败输出 `check-observable error（P-x: 原因）`。

词表结构：

```json
{
  "terms": ["清晰"],
  "criterionTerms": ["可观察"],
  "markers": [{ "kind": "path-line", "pattern": "path:line" }],
  "samples": [{ "term": "清晰", "positive": { "input": "…" }, "negative": { "input": "…" } }],
  "sharedPhrases": ["共享片段示例"]
}
```

豁免清单结构（`reviewed` 不得早于 2026-01-01，`path + contains` 必须唯一且能命中）：

```json
{
  "entries": [
    { "path": "rules/example.md", "contains": "仅此一行的锚点", "reason": "历史保留", "reviewed": "2026-05-01" }
  ]
}
```

## scs check skills

技能体检，查三类问题：跨技能路径引用、自引用带前缀、守卫路径用字符串比较。

```bash
scs check skills --root .
scs check skills --root . --manifest ./skilldependencies/manifest.json
scs check skills --root . --json
```

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 项目根（技能目录 = `<root>/skills`；默认当前目录） |
| `--manifest <file>` | 技能清单 JSON（可选；无默认值） |
| `--json` | 以 JSON 输出明细 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项 |
| 2 | 用法或输入错 |

`<root>/skills` 不存在时直接报「目录不存在或不是目录」并按失败退出，不会当成「0 个技能」放过。

## scs check rules

按 criteria 给规则评分，可评单条也可评全库。

```bash
scs check rules --root . --terms tools/quality/observable-terms.json
scs check rules --root . --terms tools/quality/observable-terms.json --file rules/example.md
scs check rules --root . --terms tools/quality/observable-terms.json --baseline tools/quality/rules-baseline.json --json
```

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 项目根（规则库 = `<root>/rules`；默认当前目录） |
| `--terms <file>` | 可观察词表 JSON（必填） |
| `--file <file>` | 只评单条规则 |
| `--rules-dir <dir>` | 规则库目录（默认 `<root>/rules`；`--file` 模式下默认该文件所在目录） |
| `--json` | 以 JSON 输出明细 |
| `--tri-check` | 三检验报告已做（AI 判） |
| `--cognitive` | 规则含认知动作（AI 判） |
| `--baseline <file>` | 体积基线 JSON |
| `--type <type>` | 规则类型：持续适用 / 条件触发 / 模式门控 / 待拆未定 |
| `--annotations <file>` | 标注 JSON（可选；无仓级默认值） |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项（词表/规则文件/规则库不存在也走 1） |
| 2 | 用法或输入错（如缺 `--terms`） |

## scs check landings

核对账本里的 `path:line` 是否真实存在：解析 `round-check.md` 与可选的 `delivery-audit.md`，逐条验证锚点。URL 跳过不判。

```bash
scs check landings --ledger <评审目录> --root .
scs check landings --ledger <评审目录> --root . --json
```

| 选项 | 说明 |
| --- | --- |
| `--ledger <dir>` | 账本目录（必填；按 cwd 解析） |
| `--root <dir>` | 项目根（默认当前目录） |
| `--json` | 以 JSON 信封输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 全部 `path:line` 可解析 |
| 1 | 有缺失或行号越界 |
| 2 | 用法错、目录里没有 `round-check.md` |

成功时末行输出 `landings ok`；有问题时首行为 `landings: missing …`。

## scs check criteria-engine

校验判据引擎：schema / testcase / 渲染物一致性 + 分层预算。

```bash
scs check criteria-engine
scs check criteria-engine --root .
scs check criteria-engine --engine tools/docgen/builders/rules \
  --data tools/docgen/dsl/rules --projection tools/docgen/builders/rules \
  --terms tools/docgen/dsl/rules/observable-terms.json \
  --surface skills --surface tools/docgen
```

默认按项目内的 `<root>/tools/quality/criteria-engine/` 取引擎模块（`schema.mjs`、`interpreters.mjs`、`rules.mjs`）、判据数据（`*.json`、`*.testcase.json`）与渲染投影（`*.<ext>`）；判定逻辑不复制到 CLI 里，全部委托给该目录。目录是参数而不是写死的常量——引擎模块、判据数据、渲染投影三者可以分开放。

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 项目根，默认当前目录 |
| `--engine <dir>` | 引擎模块目录，默认 `tools/quality/criteria-engine` |
| `--data <dir>` | 判据数据目录，默认 = `--engine` |
| `--projection <dir>` | 渲染投影目录，默认 = `--engine` |
| `--terms <file>` | 共享片段词表，默认 `tools/quality/observable-terms.json` |
| `--surface <dir>` | 承接面扫描目录，可重复；默认 `skills` + `tools/quality` |

| 退出码 | 含义 |
| --- | --- |
| 0 | 全部通过 |
| 1 | 有不合格项 |
| 2 | 引擎加载失败或用法错 |

校验内容：

- 每条判据 JSON 的 schema，以及它对应的 testcase 是否存在、是否通过
- 渲染物逐字节比对：`<ruleId>.<ext>` 与 `rules/<ruleId>.md`，手改即红、缺件即红
- 分层预算：单条 rule 非空白字符 100–500，条数 ≤ 9，总量 ≤ 26513
- 结构闸：rule 正文需含「触发 / 义务 / 例外 / 判定动作」四件
- 承接面目录（默认 `skills/**` 与 `tools/quality/**`）不得出现 `sharedPhrases` 中的共享片段

输出首行固定为 `判据 N 条 / 绿 M / 红 K`；末行为 `criteria-engine ok` 且 exit 0 才算通过。有问题时逐条打印 `[criteria-engine] <file> <code>：<detail>` 并 exit 1。

## scs search

```bash
scs search "npm run check" --root src/commands/__fixtures__/search
scs search "TODO" --root . --json --limit 20
scs search "foo" --root . --out ../out.ndjson
```

| 参数 | 说明 |
| --- | --- |
| `<pattern>` | 搜索模式（默认按正则；`--fixed-strings` 时按字面量） |

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 搜索根目录（默认 `.`） |
| `--path <file...>` | 只搜索指定路径（相对 `--root`） |
| `--include <glob...>` | 只保留路径匹配该 glob 的文件 |
| `--exclude <glob...>` | 排除路径匹配该 glob 的文件 |
| `--fixed-strings` | 把 pattern 当字面量而不是正则 |
| `--no-ignore` | 不遵守 `.gitignore` 等忽略规则 |
| `--hidden` | 搜索隐藏文件与目录 |
| `--max-count <n>` | 每个文件最多保留多少条命中（须 ≥ 1） |
| `--files-only` | 只输出文件清单（须与 `--json` 同用） |
| `--out <file>` | 把全量命中写成 NDJSON（相对调用方当前目录） |
| `--json` | 以 JSON 输出 |
| `--limit <n>` | 最多输出多少条命中（默认 200） |
| `--offset <n>` | 跳过前多少条命中（默认 0） |

| 退出码 | 含义 |
| --- | --- |
| 0 | 有命中（含 `--limit 0` 且 `total > 0`） |
| 1 | 无命中 |
| 2 | 用法或读取错误 |

文本模式首行固定为 `# scs-search total=<N> shown=<M> truncated=<true\|false> next_offset=<N\|->`，其后每行 `path:line:text`。`--json` 输出统一信封 `{ok, code, data, warnings}`，零命中时 `code` 为 `NO_MATCH` 且 exit 1。

限制：

- `--out` 不能指向被搜目录（`--root`）之内，也不覆盖已存在的文件（两种情形都 exit 2）——产物落在被搜目录里会被下一次搜索当成输入，也破坏本命令的只读承诺。
- `--path` / `--include` / `--exclude` 是变长选项，`<pattern>` 要写在它们前面（`scs search --include "*.md" foo` 会把 `foo` 吃成 glob 值）。
- 祖先目录的 `.gitignore` 不会生效；需要祖先规则时把 `--root` 指到仓库根。

## scs doc

文档路径与命名：建目录 / 校验 / 改名 / 迁移。六个子命令共用一份配置 `doc-placement.json`（默认 `<root>/doc-placement.json`）；**默认位置缺配置时会自动生成**，显式 `--config` 指向不存在的文件则直接报错。

| 子命令 | 用途 | 读写 |
| --- | --- | --- |
| `doc init` | 生成默认 `doc-placement.json` | 写 |
| `doc name [dirs...]` | 校验命名 / 按目录规则给建议名 | 读 |
| `doc new` | 按目录布局新建文档 | 写 |
| `doc tree` | 校验目录结构（目录带戳 + 必需文件） | 读 |
| `doc rename <old> <new>` | 改名并回写引用（默认 dry-run） | 写 |
| `doc migrate` | 批量补时间戳 / 单文件转目录（默认 dry-run） | 写 |

### scs doc init

```bash
scs doc init --root .
scs doc init --root . --force
```

| 选项 | 说明 |
| --- | --- |
| `--root <dir>` | 项目根（默认当前目录） |
| `--force` | 覆盖已存在配置 |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 1 | 配置已存在 |
| 2 | 用法或写入错 |

### scs doc name

```bash
scs doc name                      # 默认检查 docs
scs doc name docs/prd docs/superpowers
scs doc name --suggest --dir docs/prd --name my-topic
```

| 参数 | 说明 |
| --- | --- |
| `[dirs...]` | 要检查的目录（默认 `docs`） |

| 选项 | 说明 |
| --- | --- |
| `--check` | 检查模式（默认即检查） |
| `--suggest` | 建议模式 |
| `--dir <dir>` | `--suggest` 用：目标目录 |
| `--name <name>` | `--suggest` 用：待建议的名字 |
| `--birthtime <file>` | `--suggest` 用：取该文件创建时刻 |
| `--root <dir>` | 项目根（默认当前目录） |
| `--config <file>` | 配置文件（默认 `<root>/doc-placement.json`） |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项 |
| 2 | 用法或输入错 |

### scs doc new

```bash
scs doc new --dir docs/prd --topic my-topic --template <模板文件>
```

| 选项 | 说明 |
| --- | --- |
| `--dir <dir>` | 目标目录 |
| `--topic <kebab>` | 英文短名（kebab-case） |
| `--template <file>` | 模板文件 |
| `--root <dir>` | 项目根（默认当前目录） |
| `--config <file>` | 配置文件（默认 `<root>/doc-placement.json`） |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 1 | 目标已存在 |
| 2 | 用法或输入错 |

按配置里的目录布局创建：`dir-index`（时间戳目录 + `index.md`）、`dir-fixed`、`file` 三种形态。

### scs doc tree

```bash
scs doc tree --dir docs/prd
scs doc tree --dir docs/prd --require-index
```

| 选项 | 说明 |
| --- | --- |
| `--dir <dir>` | 目标目录 |
| `--require-index` | 要求该目录在配置里的布局为 `dir-index` |
| `--root <dir>` | 项目根（默认当前目录） |
| `--config <file>` | 配置文件（默认 `<root>/doc-placement.json`） |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项 |
| 2 | 用法或输入错 |

校验两点：目录名带时间戳前缀、必需文件（如 `index.md`）存在；`--require-index` 额外要求该目录的布局被配置为 `dir-index`。

### scs doc rename

```bash
scs doc rename docs/prd/a.md docs/prd/b.md            # dry-run，只打印计划
scs doc rename docs/prd/a.md docs/prd/b.md --apply    # 实际执行
```

| 参数 | 说明 |
| --- | --- |
| `<old>` | 旧路径 |
| `<new>` | 新路径 |

| 选项 | 说明 |
| --- | --- |
| `--apply` | 实际执行（默认 dry-run） |
| `--root <dir>` | 项目根（默认当前目录） |
| `--config <file>` | 配置文件（默认 `<root>/doc-placement.json`） |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功（dry-run 也算） |
| 1 | 有同名冲突 |
| 2 | 用法或输入错 |

两个路径都必须落在 `--root` 之内；改名后会把文档间引用一并回写。

### scs doc migrate

```bash
scs doc migrate --dir docs/prd
scs doc migrate --dir docs/prd --dir docs/specs --apply
```

| 选项 | 说明 |
| --- | --- |
| `--dir <dir>` | 目录，可重复 |
| `--apply` | 实际执行（默认 dry-run） |
| `--root <dir>` | 项目根（默认当前目录） |
| `--config <file>` | 配置文件（默认 `<root>/doc-placement.json`） |
| `--json` | JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功（dry-run 也算） |
| 1 | 有冲突 |
| 2 | 用法或输入错（如未给 `--dir`） |

做两件事：给缺时间戳前缀的目录补戳；把「单文件 + 同名目录」的形态转成目录形态。

## scs eval

能力评测：rule 判定 / agent 行为回放。这一组是机制层，**不含项目默认值**，答案与用例都必须显式传 JSON。

| 子命令 | 用途 |
| --- | --- |
| `eval rule` | rule 评测：R1 理解力 / R2 形式执行 / R3 语义可核 |
| `eval agent` | agent 评测：A1–A5 用例判分（证据非空才算过） |

### scs eval rule

```bash
scs eval rule --cases <cases.json> --answers <answers.json> --json
scs eval rule --cases <cases.json> --answers <answers.json> \
  --common-cases <common.json> --file rules/x.md --limits <limits.json>
```

| 选项 | 说明 |
| --- | --- |
| `--answers <file>` | 答案 JSON（可重复，按 id 合并） |
| `--cases <file>` | 该 rule 专属用例 JSON（可重复） |
| `--common-cases <file>` | 公共用例 JSON（可重复；给了才判 common 池） |
| `--root <dir>` | 锚解析根（默认当前目录） |
| `--limits <file>` | 阈值 JSON（如 `{"tokensUpper":250}`；需同时给 `--file`） |
| `--file <file>` | 被评 rule 文件（可选；给了才度量 token / 字符 / 行） |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过（输出 `PASS`） |
| 1 | 有不合格项（输出 `FAIL …`） |
| 2 | 用法或输入错（缺答案/用例、JSON 结构非法） |

### scs eval agent

```bash
scs eval agent --cases <cases.json> --answers <answers.json> --json
```

| 选项 | 说明 |
| --- | --- |
| `--answers <file>` | 答案 JSON（必填） |
| `--cases <file>` | 用例 JSON（必填） |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 通过 |
| 1 | 有不合格项 |
| 2 | 用法或输入错 |

按 A1–A5 维度逐条判分，证据字段为空即判该条不过。

## scs measure

文本度量：字符 / 行 / token 估算，无项目默认值。

### scs measure text

```bash
scs measure text --file README.md
# 输出形如 {"chars":…,"lines":…,"bytes":…,"tokensBy4":…,"tokensUpper":…}
```

| 选项 | 说明 |
| --- | --- |
| `--file <file>` | 文本文件（必填） |
| `--json` | 以 JSON 输出 |

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 2 | 用法或输入错 |

输出五个字段：`chars`（字符数）、`lines`（行数）、`bytes`（字节数）、`tokensBy4`（按 4 字符 ≈ 1 token 估算）、`tokensUpper`（token 上界）。

## 开发

```bash
npm run dev -- time             # 用 tsx 直接跑源码，`--` 后是 CLI 参数
npm test                        # vitest run，单次
npm run test:watch              # 监听模式
npm run typecheck               # tsc --noEmit
npm run build                   # 编译到 dist/
npm run localG                  # 构建 + 全局安装
npm version patch               # 升版本号（手动决定 patch / minor / major）
npm run release                 # 发布到 npm（等价于 npm publish）
```

发布前会自动过门禁：`prepublishOnly` 依次跑 `typecheck` → `test` → `build`，任一失败即中止发布。直接敲 `npm publish` 也会走同一道门禁，绕不过去。

脚本名不能用 `publish`：`npm <name>` 会优先匹配同名脚本，`publish: "npm publish"` 会自己调自己，无限递归（实测 `npm publish --dry-run` 反复触发 `npm publish`）。所以入口叫 `release`。

`package.json` 的 `files` 只有 `dist`，所以 tarball 里只有构建产物 + `package.json` + `README.md`；`src/`、`docs/`、`.session/` 都不会被发布。

版本号不自动升：`npm version` 会同时建 git tag，是否打 tag、打在哪，由你决定。

新增脚本的步骤：

1. 在 `src/commands/` 下新建模块，导出 `registerXxxCommand(program: Command)`，把判定逻辑拆成纯函数便于单测
2. 在 [src/program.ts](src/program.ts) 中注册
3. 在 [src/registry.ts](src/registry.ts) 的 `META` 里补该命令的 `returns` / `exitCodes` / `examples` / `sideEffects`
4. 同目录补 `*.test.ts`；`scs help` 会自动收录新命令，`scs doctor` 会检查元数据是否齐全

## 目录结构

```
src/
  index.ts                      # 入口（shebang + 退出码接管 + --json 用法错误信封）
  program.ts                    # 命令注册、版本号、exitOverride 开关
  registry.ts                   # 命令元数据 META（returns / exitCodes / examples / sideEffects）
  commands/
    help.ts                     # scs help（文本渲染 + spec JSON）
    list.ts                     # scs list（组 / 组内命令）
    doctor.ts                   # scs doctor（元数据完整性）
    version.ts                  # scs version
    time.ts                     # scs time
    ledger.ts                   # scs ledger 组注册
    ledger-gate.ts              # 轮次账完整性
    ledger-numbers.ts           # 账本数字一致性
    check.ts                    # scs check 组注册
    check-observable.ts         # 可观察判据扫描
    check-skills.ts             # 技能体检
    check-rules.ts              # 规则体检
    check-landings.ts           # 账本 path:line 核验
    check-criteria-engine.ts    # 判据引擎校验
    doc.ts                      # scs doc 组（init / name / new / tree / rename / migrate）
    eval.ts                     # scs eval 组（rule / agent）+ scs measure text
    search.ts                   # scs search 命令与参数校验、排序、分页、三种输出模式
    rg-engine.ts                # WASM ripgrep 引擎适配（NDJSON → Match）
    rg-wasi-runner.ts           # WASI 运行器（node:wasi 加载 rg.wasm）
    json-envelope.ts            # 统一 JSON 信封（成功 / USAGE / CHECK_FAILED）
    __fixtures__/search/        # scs search 的验收夹具（8 个文件）
  lib/
    markdown.ts                 # 代码围栏遮罩
  *.test.ts                     # 与源码同目录的 Vitest 用例
```
