# Codex 任务状态

## STRUCTURE-20261103 — DONE（模型与平台分仓）

- 用户授权模型与展示同时优化；两个交付仓均使用 `codex/luoxiang-structure` 本地分支，不推送，不改完整开发仓。
- 平台输出：更名“络象经纬”；新增 `web/structure.html`、`structure.css`、`src/structure.js`，主入口导航与响应式换行；`docs/结构图谱与新命名.md`、测试脚本与 `evidence/structure_2026-11-03/`。研究 JS 只有品牌注释变动，HTML 仅品牌/导航。
- 模型输出：独立模型仓的 `rhino/scripts/build_structure_atlas.py`、使用说明、GPT 迭代提示、男女各原位/展开 Rhino 文件及教学 GLB。详细网格分层/材质/双语标注/命名视图；肺改为程序化收尖包络与示意沟槽。其他网格不变，生产资产未覆盖。
- 验证：平台所有源码 JS 语法通过；六页 HTTP 200、1280/390 无横向溢出；结构页 1440/1280/390 本机男/女模型、筛选/搜索/聚焦/隔离、图层、视图、展开/复位、无效文件保留当前场景均通过；0 console error / pageerror / 外部请求。101 列与匿名/无后端逻辑保留。
- 模型工程检查：男女 16 网格 / 14 器官 / 26 经络，四个 `.3dm` 回读、四命名视图、米制、肺闭合无退化面、新 GLB 与 Rhino 对应网格一致；校验和留在模型仓。
- 未决：Rhino GUI 未实机审阅；肺与其他结构的教学准确性待专家审阅，不把工程检查当临床或学习效果验证。真实研究数据仍待团队采集。

## AWARD-OPT — DONE（2026-11-02，平台仓限定）

- 用户授权：`codex/award-opt` 本地分支；不推送，不创建远端 PR，不访问完整仓或模型仓。
- 输出：`challenge_cup/award/` 的 8 份材料/测试说明与 `verify_award.mjs`；评委页 HTML/CSS 的证据分级、类别比较和滚动/打印修正；任务板与 evidence 索引/截图/JSON。
- 分仓修正：移除平台原有 Unity `StreamingAssets/tcm/meridians.json` 与 `.meta`，补 `.gitignore`；不改内容契约，不重写历史，队长手动整合方式见 award/README。
- 验证：`node challenge_cup/award/verify_award.mjs http://127.0.0.1:8765 .git/award-opt-qa`、`node --check challenge_cup/award/verify_award.mjs`、Python CSV 校验、`git diff --check`；9 个源码 JS + 内联通过，5 页 200，1280/390 无横向溢出、评委页 0 error、101 列逐列一致，A4 六页渲染核对通过。
- 证据：`challenge_cup/award/TEST_NOTES.md`、`challenge_cup/evidence/award_opt_2026-11-02/`；本次未重测 3D 或研究两组完整作答。
- 未决：官方评分附件/类别与适用证明核对；队长本地模型/隐私/答辩机复验；真实需求、学习研究、访谈、专家、试点、竞品和成本；最终报告由学生本人写。
- 并行变更：期间其他会话提交已保留，本次后续提交单独记录，不重置其历史。精确提交见本分支 Git 日志中 `feat(award): complete evidence-backed B3 preparation and platform separation`。

## D1 — DONE（ZCode 实现，数据推演页）

- 输出：`web/dataset.html`、`web/dataset.css`、`web/src/dataset.js`、`web/data/dataset_template.csv`、`web/data/dataset_demo.csv`、`docs/数据接入规范.md`
- 功能：CSV/JSON 导入、字段别名、案例分组、缺失/未知脏腑经络/重复天数/疑似剂量警告、时间轴插值、5 条阴阳气血曲线、事件点、3D 状态同步、播放/曲线点击、来源/许可/非临床标识。
- 验证：
  - 演示 CSV：3 案例/12 点，曲线 5 条，3D 随 0→28 天变化；瘀滞指标已修正为真实值。
  - JSON 导入：1 案例，元信息/曲线/3D 正常。
  - 坏 JSON：红色错误提示；缺字段：警告并默认值。
- 未决：等待 C1 代码审阅、C6 合规审计。

## C7 — DONE（ZCode 实现）

- 输出：`web/research.html`、`web/research.css`、`web/src/research.js`
- 功能：知情同意、匿名编号/组别、前测 A 卷、3D/图文学习、后测 B 卷、SUS/临场感/TAM、开放题、CSV 下载/复制、sessionStorage 恢复。
- 验证：
  - 实验组 E-001：前测 30 组、后测 58 组；CSV 101 列；presence/sus/tam 有值。
  - 对照组 C-001：前测 30 组、后测 37 组；presence/sus/tam 留空；图文材料 7 节 + 3 案例可见。
  - 漏答校验：38 个标红、提示“还有 38 题未完成”、不跳转。
  - 移动端 390×844 布局正常；CSV 下载按钮提示正常。
- 未决：等待 C1 代码审阅、C6 合规审计。

## C1 — TODO

- 负责人：Codex
- 输出：`C1_code_review.md`
- 重点：研究模式两条流程、CSV 对齐、移动端、可访问性、3D 资源释放/监听泄漏。

## C6 — TODO

- 负责人：Codex
- 输出：`C6_compliance_audit.md`
- 重点：无个人健康信息/无上传、署名、免责声明、模拟参数、AI 代写风险、真实数据 gitignore。

## C2 / C3 / C4 / C5 — TODO（优先级低，待团队确认）

- C2 PPT 骨架、C3 数据看板、C4 海报、C5 可用性脚本；完成一个就在此追加。

## C8 — BLOCKED（Codex provider timeout）

- 任务：大挑 B3 评审缺口/架构/评委页规格/测试计划/对比框架；`challenge_cup/codex/judge-audit/TASK.md`。
- 发送：独立 worktree `tcm-yinyang-codex-judge`，分支 `codex/judge-audit`。
- 结果：Codex 模型刷新超时，未产出；详见 `judge-audit/STATUS.md`。
- ZCode 并行完成：`web/judge.html`、`web/judge.css`、`challenge_cup/evidence/`；不冒充 Codex 产出。
