# 研究稿：跨平台（Windows / macOS / Linux）可移植性现状

> **状态**：草稿（可执行结论未落地，标「未落地」）
> **创建**：2026-12-12 13:02:13
> **来源**：用户原话「当前所有的设计就是在 windows 上，如果要做的 macos 也能运行，就要从架构本身进行考虑，而不是看到一个修一个，其中也包含了 retro-skills-utils」
> **落点**：`docs/research/20261212130213-cross-platform/index.md`
> **适用范围**：仓库 `skill-common-script`（HEAD `2d6a952`，分支 `master`）+ 兄弟包 `retro-skills-utils`（`0.1.0`）；Windows 本机 + Docker `node:22` Linux 容器
> **回答目标**：本仓与 `retro-skills-utils` 当前的可移植性边界在哪；「Windows 绿灯」能否推出「Linux / macOS 可用」；可移植性的失败面集中在哪一层
> **数字取数命令**：`npm test`（Windows）→ 首行 `Test Files 16 passed (16)`，末行 `Tests 283 passed (283)`；容器内 `npx vitest run`（改用 registry 依赖后）→ `Test Files 16 passed (16)`、`Tests 283 passed (283)`
> **查无记录**：范围 `.github/**`，方式 Glob 模式 `.github/**`，结果 0 条（仓库无 CI 配置）

## 1 结论

1. **代码层已经跨平台，失败面不在业务逻辑层**。全仓 `process.platform` 只出现在测试文件中（用于选 `junction` 还是 `dir` 软链），生产代码没有任何平台分支（E-6）。因此「只支持 Windows」不是因为某段逻辑写死了 Windows，而是因为**装配与验证**只在 Windows 发生过。
2. **真正的阻断点是依赖装配：`retro-skills-utils` 以 `file:` 依赖 + 安装期 `prepare` 构建的形式被消费，干净环境装不上**。容器内 `npm ci` 在安装该依赖时触发它的 `prepare → npm run build → tsc`，而此刻它的 devDependencies 尚未安装，报 `sh: 1: tsc: not found`，安装中断（E-3）。Windows 上之所以能跑，是因为该兄弟包的 `node_modules` 与 `dist` 早已存在（E-5）。
3. **由此导致「无法回答 Linux / macOS 能否运行」**。安装中断后，16 个测试文件里 7 个在收集阶段失败，只有 148 条用例被执行，失败首因是 `Cannot find package 'retro-skills-utils/cli/envelope'`（E-2）。被测对象没装上，任何平台结论都不成立。
4. **平台假设被沉淀成测试断言，而不是代码分支**。在能跑起来的那 148 条里，唯一真失败是 `check landings > token 含反斜杠也能解析`：断言认为 `docs\a.md:1` 能解析成真实文件，这在 Windows 成立、在 Linux 不成立（E-4）。说明跨平台风险不会以「代码报错」暴露，只会以「测试在别的系统红」暴露——而后者只有在别的系统跑过才知道。
5. **WASI 层的适配方向是对的，但只在 Windows 实测过**。`fd_readdir` 垫片是无条件安装、首次调用先转发原生、仅当原生返回 `ENOSYS` 才接管（E-7）；preopen 用 `{'/': root}`，不含盘符假设（E-8）。这套设计对 POSIX 是友好的（推断），但没有任何 POSIX 执行记录。
6. **零 CI 让上述一切长期不可见**。仓库 `.github/**` 0 命中（E-9），「Windows 283 条绿灯」被当成「跨平台可用」的唯一依据（E-1）。

**复核更新（2026-12-12 13:20，结论 2、3、6 已被实测覆盖）**：`@seedhuang/retro-skills-utils@0.1.1` 发布后，依赖由 `file:` 改为 registry 版本（E-15），干净容器不再需要兄弟仓即可安装；同时修掉 `check landings` 的反斜杠归一（E-16）。改后 Linux 容器与 Windows 均为 283/283 全绿（E-14），结论 2、3 描述的「装不上、无法回答」已不成立。结论 6（零 CI）仍然成立——这次平权是人工搭容器验证的，不是持续保障。

## 2 问题与背景

触发点是连续两次尝试在 Windows 之外验证失败：先用 `docker` 跑 Linux 测试，卡在依赖安装链（E-3）；再问「Linux 能跑是不是 macOS 就能跑」时，发现连 Linux 都没有有效结果。

此前路径一直是「遇到一个跨平台问题就修一个」：入口守卫的软链问题、`DT_DIR` 常量、`--no-require-git`、反斜杠归一（E-10）。这些修复各自正确，但没有回答「还有多少同类问题」。用户要求从架构层面重新审视，而不是继续增量修。

事实基线：

- 本仓 `package.json` 声明 `"node": ">=20"`，依赖里唯一非 registry 项是 `"retro-skills-utils": "file:../retro-skills-utils"`（E-5）。
- 兄弟包 `retro-skills-utils` 的 `package.json` 里 `name` 是 `@seedhuang/retro-skills-utils`，而它在依赖树中的目录名是 `retro-skills-utils`（E-5）；该包带安装期构建脚本（E-3）。
- 本仓没有任何 CI 配置（E-9）。

## 3 证据与对比

| 项 | 事实 | 出处 |
|---|---|---|
| Windows 基线 | 16 个测试文件、283 条用例全绿 | `npm test` → 末行 `Tests 283 passed (283)`（E-1） |
| Linux 实测 | 7 个测试文件在收集阶段失败，仅 148 条执行；1 条真失败 | `npx vitest run` → `Test Files 7 failed \| 9 passed (16)` / `Tests 1 failed \| 147 passed (148)`（E-2） |
| Linux 首因 | 依赖解析失败：`Cannot find package 'retro-skills-utils/cli/envelope' imported from /work/scs/src/commands/time.ts` | 容器内 vitest 输出（E-2） |
| 安装链 | `npm ci` 在安装 `file:` 依赖时触发其 `prepare`，报 `sh: 1: tsc: not found`，安装失败 | 容器内 `npm ci` 输出（E-3） |
| npm 官方口径 | `npm ci` 会先清空 `node_modules` 再跑 `preinstall`，因此「依赖已装上」类前置在 `preinstall` 不可用；官方建议用 `prepare` 承担构建 | `docs.npmjs.com/cli/v12/using-npm/scripts`（E-11） |
| npm 官方口径 | workspaces 由根包统一管理多个本地包，可替代逐个 `file:` 链接 | `docs.npmjs.com/cli/v12/using-npm/workspaces`（E-12） |
| 平台假设（测试） | 断言 `docs\a.md:1` 可解析；Linux 上反斜杠不是分隔符，故失败 | `src/commands/check-landings.test.ts:75`，被断言行 `expect(checkLandings({ root, ledger }).code).toBe(0);`（E-4） |
| 生产代码平台分支 | 0 处；`process.platform` 仅出现在测试里 | 检索式 `win32\|process\.platform`，范围 `src/`（E-6） |
| WASI 垫片 | 无条件安装；首次调用转发原生，仅 `ENOSYS` 才接管；探测结论只在 `SCS_RG_DEBUG` 输出 | `src/commands/rg-wasi-runner.ts:262`、`:97-98` 注释（E-7） |
| WASI 沙箱映射 | `preopens: { '/': root }`，不含盘符 | `src/commands/rg-wasi-runner.ts:255`（E-8） |
| CI 现状 | 无任何 workflow | Glob `.github/**` → 0 条（E-9） |
| 已发生的逐点修复 | 入口守卫 realpath 比对、`DT_DIR=3`、`--no-require-git`、反斜杠归一 | `src/index.ts:52`、`rg-wasi-runner.ts:30`、`:225-226`、`rg-engine.ts:53`（E-10） |
| 业界做法（CI） | 用矩阵策略在 `ubuntu-latest` / `windows-latest` / `macos-latest` 上跑同一套测试 | GitHub Actions matrix 文档与社区 workflow 示例（E-13） |
| Linux 复核结果 | 改用 registry 依赖后，干净容器（无兄弟仓）内 16 文件 / 283 用例全绿 | 容器内 `npx vitest run` → `Tests 283 passed (283)`（E-14） |
| 依赖切换 | 依赖键由 `retro-skills-utils@file:..` 改为 `@seedhuang/retro-skills-utils@^0.1.1`，3 处 import 同步改名 | `package.json:27` 原文 `"@seedhuang/retro-skills-utils": "^0.1.1"`（E-15） |
| 反斜杠归一 | `check landings` 解析前把 `\` 归一成 `/`，Windows 写的账本在 POSIX 上可解析 | `src/commands/check-landings.ts:44` 原文 `const abs = resolve(root, rel.replace(/\\\\/g, '/'));`（E-16） |

推断（不与事实混写）：

- **推断 1**：安装链修好后，那 7 个文件在 Linux 上大概率能通过，因为失败首因是包解析而非断言。可证伪条件见 §5。
- **推断 2**：Node 的 WASI 在 Linux 与 macOS 共用同一套 POSIX 实现路径，Windows 因目录项语义差异才返回 `ENOSYS`；因此 POSIX 上原生 `fd_readdir` 大概率可用、垫片自动透传。可证伪条件见 §5。
- **推断 3**：macOS 的 case-insensitive 文件系统会让「按路径字符串去重 / 比较」的逻辑与 Linux 分叉，但本仓目前没有依赖大小写区分的断言，故影响面未知。

## 4 经验与踩坑

> 只写研究结论、经验与踩坑；落地方案、选型推荐、待裁决策不写进研究稿（归 PRD / spec）。

| # | 坑 / 失败模式 | 怎么被发现 | 代价 | 经验结论 |
|---|---|---|---|---|
| 1 | 用 `file:../pkg` + 安装期 `prepare` 消费兄弟包，干净环境装不上 | Docker 里 `npm ci` 失败，报 `tsc: not found` | 任何新环境（Linux / macOS / 新克隆）都无法完成安装，测试跑不起来 | 本地包依赖的「可安装性」是独立于业务逻辑的一层，必须在干净环境验证过才算数 |
| 2 | 兄弟包的目录名与包名不一致（目录 `retro-skills-utils`、`name` `@seedhuang/retro-skills-utils`） | 核对 `package.json` 与依赖声明 | 依赖树里出现「名字对不上」的链接，排查时容易误判成路径写错 | 包的目录名、`name` 字段、依赖键三者不一致，会在跨环境解析时放大成难查的故障 |
| 3 | 平台差异以「测试断言」形式沉淀，不以代码分支形式暴露 | Linux 上 `check-landings` 反斜杠用例红 | 只有跑别的系统才会发现；单平台绿灯会产生虚假信心 | 「生产代码里没有平台分支」不等于「跨平台安全」，断言本身也携带平台假设 |
| 4 | 无 CI，长期只有单平台证据 | Glob `.github/**` 0 命中；两次跨平台验证都要人工搭容器 | 每次验证成本高（装 Docker 引擎、挂兄弟仓、跳构建脚本），于是更少验证，形成闭环 | 跨平台能力必须由持续执行的矩阵证明，不能由「上次在某台机器跑过」证明 |
| 5 | 逐点修平台问题（软链、`DT_DIR`、`--no-require-git`、反斜杠） | 终审与各轮评审逐个发现 | 每次只修一个症状，无法回答「还剩多少同类问题」 | 平台相关缺陷应按「层」清点（装配层 / 路径层 / 运行时层 / 断言层），而不是按「现象」清点 |
| 6 | WASI 垫片只在 Windows 实测 | 代码里无平台分支，但执行记录只有 Windows | POSIX 行为完全未知，且垫片的探测判据（返回码是否为 `ENOSYS`）从未在 POSIX 上校验过 | 「代码看起来中立」与「已验证中立」是两件事 |

## 5 结论的边界与未验证

| 类型 | 内容 | 依据 / 可证伪条件 | 何时复核 |
|---|---|---|---|
| 边界 | 结论只覆盖 `skill-common-script` HEAD `2d6a952` 与 `retro-skills-utils` `0.1.0` | 本次实测的两个对象版本 | 任一仓版本变更后 |
| 边界 | 「代码层无平台分支」只对 `src/` 成立，不含 `node_modules` 与构建产物 | 检索范围 `src/`（E-6） | 新增依赖时 |
| 边界 | Linux 结论来自 Docker `node:22` 容器，不等于裸机 Linux | 容器内 `npx vitest run`（E-2） | 需要裸机结论时 |
| 假设 | 安装链修好后，7 个文件在 Linux 能过 | 推断 1；可证伪：安装成功后重跑，看失败文件数是否归零 | 安装链变更后 |
| 假设 | POSIX 上 WASI 原生 `fd_readdir` 可用 | 推断 2；可证伪：在 Linux 容器内跑 `scs search` 于嵌套目录 fixture，看是否能递归到子目录 | 有 POSIX 执行环境时 |
| 未验证 | macOS 从未执行过任何命令 | 本机只有 Windows + Docker（Linux） | 有 Mac 或 CI 时 |
| 未验证 | case-insensitive 文件系统对 `--include` / `doc name` 的影响 | 推断 3，无实测 | 有 macOS 时 |
| 未验证 | Node 20（声明的最低版本）上 `node:wasi` 是否需要额外 flag | 本次只在 Node 22 / 24 上跑过 | 有 Node 20 环境时 |

## 附录 A 证据账

| 编号 | 证据 | 出处 |
|---|---|---|
| E-1 | Windows 上 16 文件 / 283 用例全绿 | `npm test` → `Tests 283 passed (283)` |
| E-2 | Linux 容器内 7 文件失败、仅 148 条执行，首因是 `retro-skills-utils/cli/envelope` 解析失败 | 容器内 `npx vitest run` 输出 |
| E-3 | 容器内 `npm ci` 在兄弟包 `prepare` 阶段报 `sh: 1: tsc: not found` | 容器内 `npm ci` 输出 |
| E-4 | 反斜杠锚点断言在 Linux 失败 | `src/commands/check-landings.test.ts:75` 原文 `expect(checkLandings({ root, ledger }).code).toBe(0);` |
| E-5 | 兄弟包目录名与包名不一致；依赖为 `file:` 形式 | `package.json:26` 原文 `"retro-skills-utils": "file:../retro-skills-utils"`；`../retro-skills-utils/package.json` 原文 `"name": "@seedhuang/retro-skills-utils",` |
| E-6 | `src/` 内无生产级平台分支 | 检索式 `win32\|process\.platform`，范围 `src/`，命中仅测试文件 |
| E-7 | WASI 垫片无条件安装并按 `ENOSYS` 探测 | `src/commands/rg-wasi-runner.ts:262` 原文 `if (wasiNs !== undefined) installReaddirShim(wasiNs, root, () => memory, debug);`；`:97-98` 注释「垫片不是无条件覆盖…只有原生回 ENOSYS 才接管」 |
| E-8 | preopen 用 `/` 映射到 root | `src/commands/rg-wasi-runner.ts:255` 原文 `preopens: { '/': root },` |
| E-9 | 无 CI | Glob `.github/**` → 0 条 |
| E-10 | 已发生的逐点修复 | `src/index.ts:52` 原文 `export function isDirectInvocation(`；`src/commands/rg-wasi-runner.ts:30` 原文 `export const DT_DIRECTORY = 3;`；`src/commands/rg-engine.ts:53` 原文 `return path.replace(/\\/g, '/').replace(/^\.\//, '');` |
| E-11 | npm 官方：`npm ci` 先清空 `node_modules`；建议用 `prepare` 承担构建 | [Scripts \| npm Docs](https://docs.npmjs.com/cli/v12/using-npm/scripts/) |
| E-12 | npm 官方：workspaces 由根包统一管理本地多包 | [Workspaces \| npm Docs](https://docs.npmjs.com/cli/v12/using-npm/workspaces/) |
| E-13 | GitHub Actions 矩阵在三种 OS 上跑同一套测试 | [Matrix Builds - GeeksforGeeks](https://www.geeksforgeeks.org/git/the-matrix-strategy-in-github-actions/) |
| E-14 | Linux 容器内全量通过 | 容器内 `npx vitest run` → `Test Files 16 passed (16)` / `Tests 283 passed (283)` |
| E-15 | 依赖改为 registry 版本 | `package.json:27` 原文 `"@seedhuang/retro-skills-utils": "^0.1.1"` |
| E-16 | 账本锚点的反斜杠归一 | `src/commands/check-landings.ts:44` 原文 `const abs = resolve(root, rel.replace(/\\\\/g, '/'));` |
