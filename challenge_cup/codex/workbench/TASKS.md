# 优化任务清单

状态：`READY` / `CLAIMED` / `DONE` / `BLOCKED`。认领时写 Codex + 日期 + worktree 分支。

## A. 数据推演页可用性/健壮性（P0，建议先做）

授权文件：`web/dataset.html`、`web/dataset.css`、`web/src/dataset.js`、`web/data/*`、`docs/数据接入规范.md`。

- **A1 CSV/TSV 分隔符**：自动识别 `,` / `;` / `\t`；支持 `.tsv`；保持 JSON 不变。错误提示说明识别到的分隔符。
- **A2 数值范围警告**：`yin/yang` 0–1，`qi/blood` 0–1.2，`stagnation/inflammation` 0–1。超出范围时**不要静默截断**：保留显示值（或明确截断）并在警告区说明“已截断/请核对”；百分比 0–100 仍支持。
- **A3 数据表视图**：选中案例后可切换“曲线 / 表格”；表格显示 day、yin、yang、qi、blood、stagnation、inflammation、blocked_meridian、event、medication；可横向滚动、移动端可用、所有文本转义。
- **A4 来源/非临床提示**：3D 覆盖层或时间轴固定显示数据名称 + “演示/教学参数/未提供许可”状态；demo 必须显示“非临床演示数据”；不要只放在左栏折叠区。
- **A5 手机端 3D 可达性**：390×844 下左栏很长，3D 被压在下面。加一个明显的“查看 3D”锚点/按钮（或移动端 tab），点击滚动到 3D；不要破坏桌面布局。
- **A6 空/坏数据**：空文件、无案例、单点数据、重复 day、未知脏腑/经络、缺 day 都有可读提示；不能白屏或抛未捕获异常。
- **A7 验收**：`node --check web/src/dataset.js`；演示 CSV、JSON、坏 JSON、缺字段、分号 CSV、TSV 各测一次；浏览器 1280×720 与 390×844；控制台无 error。

## B. 研究模式“用药变化推理”模块（P1，A 完成后做）

授权文件：`web/research.html`、`web/research.css`、`web/src/research.js`、`web/data/*`（如需样例）、`challenge_cup/data/templates/*`、`challenge_cup/04_数据分析方案.py`、`challenge_cup/03_问卷与访谈材料.md`。

- 在后测加入 **3 道案例推理题**（单选，0–3 分），基于阳虚/肝郁/阴虚数据集，测“用药后阴阳气血变化方向 + 数据边界”。
- 新增 CSV 列 `reasoning_post`（0–3）；同步两个实验模板、变量表 README、研究模式导出、`04` 的按组描述与独立样本 t 检验。
- 题目要有正确答案与简短的“为什么”，但**参与者页面不显示答案**。
- 只做后测，不新增前测；在 `03` 的局限中写明“无前测推理基线，用 pre_knowledge 控制”。
- 验收：实验组/对照组都能提交；CSV 列数/列名与模板一致；`node --check`、Python 编译通过。

## C. 本地服务器加固（P1，可与 A 并行）

授权文件：`deploy/local_server.py`、`deploy/install_local.ps1`、`deploy/stop_local.ps1`、`deploy/LOCAL.md`。

- **C1**：`protocol_version = "HTTP/1.1"`；关闭目录列表；404 返回简洁页面；补 `X-Frame-Options`/`Permissions-Policy`；保留 GLB MIME 与缓存头。
- **C2**：`install_local.ps1` 在 8000 被**非本服务**占用时不要误报“HTTP check OK”；检查 PID 文件/命令行，提示换端口。
- **C3**：停止脚本能清理 PID；日志过大时给提示或简单轮转（可选）。
- **验收**：`python -m py_compile`；启动/停止/自启动；`/`、`/dataset.html`、`/research.html` 200；`/assets/anatomy_male.glb` / `anatomy_female.glb` >1MB；目录 URL 不列文件。

## D. 主演示页小优化（BACKLOG）

- 手机端顶栏 3 个入口（数据推演/研究模式/重置）不挤压品牌；
- 主演示页加“打开数据推演”的就近入口（左栏底部）；
- 不改变 3D/解剖契约。

## 认领记录

| 任务 | 状态 | 负责人 | 分支/日期 | 报告 |
|---|---|---|---|---|
| A 数据推演 | DONE | ZCode（Codex 审阅） | master / 2026-11-02 | `CODEX_REVIEW_OPT.md` |
| B 推理模块 | DONE | ZCode | master / 2026-11-02 | `CODEX_REVIEW_OPT.md` |
| C 本地服务器 | DONE | ZCode（Codex 审阅） | master / 2026-11-02 | `CODEX_REVIEW_OPT.md` |
| D 主页面 | BACKLOG |  |  |  |

> Codex 的独立实现 worktree `codex/opt-a` 已创建（随后清理），但云端连接反复重连未完成；随后用只读 review 成功审阅并发现显式百分数 P1，ZCode 已修复并复测。
