# Codex 当前交接（先读这个）

> **2026-11-02 更新：** 已建立共享优化工作台 `challenge_cup/codex/workbench/`。  
> Codex 请先读 `workbench/README.md` + `workbench/TASKS.md`；在独立 worktree 分支 `codex/opt-*` 工作，不要直接改 master。当前优先任务：**A 数据推演页健壮性 + C 本地服务器加固**。

> 仓库：`C:\Users\Kevin\.zcode\workspace\92c061e1-4a52-46ef-9e76-c8e809e0de45\tcm-yinyang-body`  
> 若 Codex 当前打开的是 `glaucoma_first`，请先 **Open Folder** 到 `tcm-yinyang-body`。  
> 再读：根目录 `AGENTS.md` → `challenge_cup/README.md` → `challenge_cup/09_Codex协作任务板.md`。

## 1. 现在请你做两件事

### C1 — 代码审阅（P0/P1/P2）

重点新增：
- `web/research.html`
- `web/research.css`
- `web/src/research.js`
- **`web/dataset.html`**
- **`web/dataset.css`**
- **`web/src/dataset.js`**
- **`web/data/dataset_template.csv` / `dataset_demo.csv`**
- **`docs/数据接入规范.md`**

请本地起服务：

```bash
cd web
python -m http.server 8000
# 研究模式：http://127.0.0.1:8000/research.html
# 数据推演：http://127.0.0.1:8000/dataset.html
```

检查：
1. 研究模式：实验组（`E-001`，group=1）与对照组（`C-001`，group=0）两条流程；
2. 前测 30 个必答组 / 后测 37 或 58 个必答组；漏答是否标红、是否阻止提交；
3. sessionStorage 刷新恢复；完成后 CSV 101 列是否与 `challenge_cup/data/templates/experiment_items_template.csv` 一致；
4. 对照组 presence/sus/tam 是否留空；实验组是否有值；
5. 数据推演：CSV/JSON 导入、演示数据、缺失字段警告、未知脏腑经络、重复天数、坏 JSON、时间轴/曲线点击/播放、3D 状态同步；
6. 快速切换/重复点击、移动端 390×844、可访问性（label/radiogroup/键盘）、错误处理；
7. 现有 `web/index.html` 的 3D 资源释放、监听泄漏、GLB 失败提示。

输出：`challenge_cup/codex/C1_code_review.md`，附文件:行、复现步骤、修复建议。**不要直接改源文件**。

### C6 — 合规与授权审计

逐条对照 `challenge_cup/08_合规与授权.md` 与官方负面清单，重点：
- 研究模式是否真的不采集姓名/学号/病史/个人症状；
- 数据推演是否本地解析、不上传；是否显示来源/许可；演示数据是否明确标注“非临床”；
- 页面 BodyParts3D 署名、Three.js MIT、医学免责声明是否可见；
- 是否把 94%/95% 模拟参数写成实验结论；
- 是否把数据集教学参数写成“患者实测/疗效证据”；
- AI 代写风险（本仓库是否出现可直接提交的 15000 字报告成稿）；
- 真实数据是否被 gitignore。

输出：`challenge_cup/codex/C6_compliance_audit.md`，每项“通过/风险/待办 + 证据位置 + 整改建议”。

## 2. 已完成/不要重复做

- 研究模式 C7 已由 ZCode 实现并浏览器实测（实验组/对照组，CSV 101 列）。
- 研究设计 01–08、空白数据模板、分析脚本 04 已备。
- 不要生成 15000 字报告成稿；不要编造问卷/访谈/实验数据；不要改 `shared/tcm_data/meridians.json`、`ORGAN_*` 命名、`TcmState` 契约、解剖 FBX。

## 3. 可直接用的命令

```bash
# 静态检查
node --check web/src/research.js
python -m py_compile challenge_cup/04_数据分析方案.py

# 分析脚本（没有真实数据会友好报错，不会造假）
python challenge_cup/04_数据分析方案.py --experiment challenge_cup/data/real/experiment.csv --out challenge_cup/results
```

## 4. 输出与状态

- 只写 `challenge_cup/codex/`。
- 分支建议：`codex/c1-review`、`codex/c6-compliance`。
- 完成后在 `challenge_cup/codex/STATUS.md` 追加：任务 ID、状态、文件、验证命令、证据、未决问题。
- 这是研究工具包，不是代写任务；请把问题写成审阅意见，不要替团队写报告。
