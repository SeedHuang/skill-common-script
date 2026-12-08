# scs search spec + testcase 小组评审

> 目标清单（用户给的）：`docs/superpowers/specs/20261208210829-scs-search.md`、`docs/superpowers/specs/20261208210829-scs-search-testcase.md`
> 目标类型：spec → 修 P0 + P1（P2 只记账）
> 严重度口径：P0 = 方向 / 范围错，或交付即不可用；P1 = 会导致返工或无法验收；P2 = 措辞、可读性、风格
> 上游：`docs/prd/20261208210829-scs-search/index.md`（已定稿）

## 轮次表

| 轮 | 席位 | 出卡数 P0/P1/P2 | 各席结论 | 本轮修了什么 |
|---|---|---|---|---|
| 1 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 1/7/0 · AUD 0/3/5 · ACT 1/11/4 | QA FAIL、AUD FAIL、ACT FAIL | 无（首轮只出卡） |
| 2 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/5/0（未闭合）· AUD 0/0/0 · ACT 0/0/0 | QA FAIL、AUD PASS、ACT PASS | 修 13 张：S-27 限定普通模式、S-37 常量口径、json-envelope 四种 code 语义、P-6 收口为「仅 `--json`」、补 S-57/S-58、S-41 补 `shown` 口径、落点改「已存在，改」+ `path:line`、§3.5 改动面表补 package.json / README / fixture、`SEARCH_ENGINE_LOADER` 改 `deps.loadEngine`、删互斥改「`--out` 优先」、补 B2 出口、doctor 降为仅 B0；testcase 补 TC-060/TC-061、TC-043 补 `shown`、修 3 处锚 |
| 3 | reviewer-qa / reviewer-audit / reviewer-actuary | QA 0/3/2（未闭合）· AUD 0/2/0 · ACT 0/1/0 | QA FAIL、AUD FAIL、ACT FAIL | 修 7 张：三处 spec 锚各下移 1 行、§4 条数 61→62、§4 第 4 条改为 P-4 的 `USAGE` 由单测覆盖、testcase 附录 P-7 删定行为句、S-59 扩写含退出码与 `data.out` |
| 4 | reviewer-qa / reviewer-audit / reviewer-actuary | 全 0 | QA PASS、AUD PASS、ACT PASS | 无（三席均签「无未闭合 P0/P1」） |

合并去重后：P0 2 张（均已闭合）/ P1 21 张（已闭合 21）/ P2 11 张（只记账）。

## 问题卡

| 严重度 | 位置 | 原文 | 判据 | 问题 | 修改意见 |
|---|---|---|---|---|---|
| P0 | `spec:75`、`spec:85` | S-27「`truncated` 用 `offset + shown < total` 计算」；S-37「`--out` 时 `data.matches` 为空、`shown=0`、`truncated=false`」 | 两条 S 同时覆盖 `--out`：`0+0<5` 算出 `true`，与 S-37 相反 | 施工者按任一实现都会让 TC-039/TC-041 之一必红 | 已修：S-27 限定「普通命中模式」；S-37 写明三字段为常量、不套公式 |
| P0 | `spec:159`、`src/commands/json-envelope.ts:7` | `jsonEnvelope(code: number \| string, ...)`；现状 `code: code === 2 ? 'USAGE' : 'CHECK_FAILED'` | 只改类型不改分支，`'NO_MATCH'` 会落成 `ok:false / CHECK_FAILED` | TC-054/TC-056 必红，成本被低估为 0 分支 | 已修：§3.1 写明四种 code 语义，字符串走成功通道；新增 `json-envelope.test.ts` |
| P1 | `spec:195` | P-6「本期只定义 `--json` 形态；文本模式固定输出…」 | 同句前后自否 | 定义了格式却无条款、无用例，行为漂移不可发现 | 已修：改为「只支持 `--json`，单独给 exit 2」（S-58、TC-061） |
| P1 | `spec:196`、`spec:198`、`testcase:617` | P-7「`--max-count < 1` → exit 2」 | 新裁规则无 S 条款、无失败面、无用例 | 门 1 的「每行有条款」因此失真 | 已修：补 S-57、§3.3 一行、TC-060 |
| P1 | `spec:219` | P-7「`--out` 与 `--files-only` 互斥」 | 无 V、无 TC 的新裁规则 = 纯成本，且封掉合理组合 | 收益 0 | 已修：删除互斥，改为「`--out` 优先于 `--files-only`」（S-59、TC-062） |
| P1 | `spec:89` | S-40「`--files-only` 时 `matches` 为空、`files` 为 `[{path,count}]`、`total` 为文件数」 | `shown` 在 files-only 下无口径，`truncated` 无从计算 | 分页状态无法表达，TC-043 不判 `shown` | 已修：S-41 补「`shown` 为窗口内文件数」；TC-043 判据补 `d.shown===1` |
| P1 | `spec:68-70` | 落点「`src/registry.ts`（待建）」 | 该文件已存在 | 施工者会新建/覆盖而非增量改 | 已修：4 个既有文件改标「已存在，改」并补 `path:line` |
| P1 | `testcase:536` | TC-051 依据锚引「`c.test.md` 的 `count` 为 2」 | 断言是 `count===1`，锚方向相反 | 审阅者按锚复算得到相反结论 | 已修：改引 PRD `L265` + spec `S-49` |
| P1 | `spec:201` | §4「PRD §5.2 的 V-1 ~ V-17 全部通过」 | 新裁规则未进验收，P-8 许诺的单测也无门禁 | 新规则可「实现错且全绿」 | 已修：§4 增第 4、5 条 |
| P1 | `spec:152-160` | 跨文件改动只列 2 个代码文件 | PRD §3.1 改动面含 `package.json` / `README.md` / fixture | 三项成本被挪出批次 | 已修：新增 §3.5 改动面表，三项各带批次 |
| P1 | `spec:197` | `SEARCH_ENGINE_LOADER` 环境变量注入口 | 生产侧留常驻 `process.env` 读取 + 分支 | 用户可误触、无法删 | 已修：改 `deps.loadEngine` 依赖注入 |
| P1 | `spec:210-214` | check 使用点表无 B2 行 | B2 的 V-10~V-14 无机判命令 | 5 个 V 的验收劳动隐性转嫁 `npm test` | 已修：补两行 B2 出口；doctor 降为仅 B0 |
| P1 | `spec:48` | S-1 摘要模板定死四键 | PRD V-10 要求摘要含 `out` | 按 S-1 施工则 V-10 必红 | 已修：S-37 补「文本摘要追加 ` out=<路径>`」 |
| P1 | `testcase:45` | R5 锚 `index.md:L19` | L19 是「已裁：正则…」 | 引句实际在 L68 | 已修：改 `L68` |
| P1 | `testcase:53` | R13 两格都指 `L264` | 同一文件同一行 = 实质 1 个锚 | 不满足「多源」 | 已修：第二格改 `L234` |
| P1 | `spec:241` | 「testcase 61 条全部通过」 | 用例已增至 62 | 数字与 testcase 冲突 | 已修：改 62 |
| P1 | `testcase:617`、`626`、`635` | 三处 spec 锚行号偏 1 | spec 插入 S-59 后行位移 | 引句不在所标行，证据不可核 | 已修：各下移 1 行（L199 / L219 / L220） |
| P1 | `testcase:661` | 附录 P-7 仍在定「`--path` 与 `--include` 同给」的行为 | spec 已裁「不校验、不验收」 | 两份交付物口径冲突 | 已修：删定行为句，改为「本期不校验、不作验收项」 |
| P2 | `testcase:41-57` | §2 表 17 行中 16 行两锚同属 PRD | 「多源」要求 | 抗辩点单一 | 记账（后续同 R 至少一锚引 README） |
| P2 | `spec:203` | 「两个批次出口全绿」 | PRD §4 共三批 | 与后文三个代号矛盾 | 已顺带修正为「三个批次」 |
| P2 | `spec:167` | 「`files` 与 `matches` 均按 `(path, line, column)` 升序」 | `FileCount` 只有 `path` / `count` | 不可施工 | 已顺带修正为「`files` 按 `path` 升序」 |
| P2 | `spec:8` | 缺越界声明 | 与 testcase 附录 B 不对称 | 无法排除越界写 | 已顺带补「本轮写入：仅本文件」 |
| P2 | `testcase:664` | 脚注「对应 TC-061、TC-060」 | P-7 还含 TC-062 | 漏一处 | 记账 |
| P2 | `testcase:536` | 引句用全角 `｜` | spec 原文为半角 `\|` | 逐字比对不重合 | 记账 |
| P2 | `spec:107`、`spec:85` | S-59 与 S-37 对同一组四字段双处描述 | 维护点从两处抬到三处 | 口径一改即三点联动 | 记账 |

## 未闭合项

- 无。三席在第 4 轮均签「无未闭合 P0/P1」。
- 主 agent 曾驳回 ACT 两张卡：「删 TC-021/031/056/059」按 P2 记账（成本问题非正确性问题，返工成本高于收益），ACT 已撤回；「`createProgram` 无条件 `exitOverride`」因与已定稿 PRD §3.5 冲突而不采纳，ACT 已接受。

## 三方签字

| 席位 | 结论 | 依据 |
|---|---|---|
| reviewer-qa | 无未闭合 P0/P1 | 第 4 轮：卡 2/3/4 闭合，Q-3-5/Q-3-6 已消 |
| reviewer-audit | 无未闭合 P0/P1 | 第 4 轮：AUD-R2-01/02 闭合；复算 62 / 24 / 38、S 59 行、引用 62、悬空 0 |
| reviewer-actuary | 无未闭合 P0/P1 | 第 4 轮：Q-3-1 闭合，S-59 已覆盖 TC-062 全部合取项 |

## 残余 P2

- 上表 7 条 P2，全部只记账不修
- 按技能规则，P2 一律不动；若要清债，另起一轮

## 门 1 对表（主 agent 复算，命令可复跑）

| 项 | 值 | 取数 |
|---|---|---|
| TC 总数 | 62 | `grep -c "^### TC-0" testcase.md` |
| S 行数 | 59 | `grep -c "^\| S-[0-9]* \|" spec.md` |
| TC 全集 − S 引用 | 0 | 脚本比对 TC-001..TC-062 |
| S 引用 − TC 全集 | 0 | 同上 |
| 单行最多挂 TC | 2 | 同上 |
| 无落点的 S 行 | 0 | 同上 |
