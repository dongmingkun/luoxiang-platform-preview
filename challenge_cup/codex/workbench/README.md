# Codex × ZCode 优化工作台

> 目的：把“Codex 审阅”升级为“双方在同一仓库、不同 worktree 上并行优化，再由 ZCode 集成与验收”。  
> 本工作台不是代写报告的地方；优化对象是 Web 数据推演、研究模式、本地部署与文档一致性。

## 1. 角色

| 角色 | 工作区 | 职责 |
|---|---|---|
| ZCode | 主工作树 `tcm-yinyang-body`（`master`） | 需求拆解、浏览器实测、集成合并、最终提交 |
| Codex | 独立 worktree（`codex/opt-*` 分支） | 在授权文件范围内实现优化、跑静态检查、写报告 |
| 团队 | 真实数据/报告/答辩 | 真实数据采集、专家审阅、最终报告与申报 |

## 2. 硬边界

- Codex **不要直接改 master**；只在 `codex/opt-*` worktree 分支提交。
- 不要改 `shared/tcm_data/meridians.json`、`ORGAN_*` 命名、解剖 FBX、`TcmState` 契约、Unity/Blender 资产。
- 不要生成 15000 字报告成稿，不要编造问卷/访谈/实验数据。
- 不要删除/弱化：BodyParts3D 署名、Three.js MIT、医学免责声明、“演示数据非临床”标识。
- 数据集只使用 `web/data/dataset_demo.csv` 或队友提供的脱敏教学参数；真实病例不得进公开页面。
- 任何新字段/CSV 列必须同步：页面 → 模板 → docs → 分析脚本；否则不合并。

## 3. 工作流

1. ZCode 在 `master` 建 workbench 与任务（本文件、`TASKS.md`、`STATUS.md`）。
2. Codex 在独立 worktree 认领任务，按 `TASKS.md` 实现，运行验收命令。
3. Codex 在自己分支提交，并写 `CODEX_*_REPORT.md`（改了什么、怎么验证、未决）。
4. ZCode 检查 diff、跑浏览器/静态检查、必要时修正，再合并到 `master`。
5. 合并后在 `STATUS.md` 记录：分支、提交、测试、线上/本地 URL。

## 4. 通用验收

```bash
node --check web/src/dataset.js
node --check web/src/research.js
node --check web/src/app.js
python -m py_compile challenge_cup/04_数据分析方案.py deploy/local_server.py
```

浏览器（本地服务器）：

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\install_local.ps1
# http://127.0.0.1:8000/
# http://127.0.0.1:8000/dataset.html
# http://127.0.0.1:8000/research.html
```

必测：

- 数据推演：演示数据、CSV/JSON 导入、坏文件/缺字段、时间轴/曲线/3D；
- 研究模式：实验组/对照组两条流程，CSV 列与模板一致；
- 本地服务器：静态资源 200、GLB 实际大小 >1MB、无目录列表、无控制台错误；
- 移动端 390×844 不横向溢出。

## 5. 任务与状态

- 任务清单：`TASKS.md`
- 状态：`STATUS.md`
- Codex 报告：`CODEX_*_REPORT.md`
- 最新总交接：`../CURRENT_HANDOFF.md`
