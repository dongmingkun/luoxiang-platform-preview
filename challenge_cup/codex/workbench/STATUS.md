# 工作台状态

## 2026-11-02 建立

- 主工作树：`tcm-yinyang-body`，分支 `master`
- 当前本地部署：`http://127.0.0.1:8000/`（`deploy/local_server.py`）
- 工作台：`challenge_cup/codex/workbench/`
- 任务：A 数据推演、B 推理模块、C 本地服务器、D 主页面
- 下一步：Codex 在独立 worktree 认领 A + C，ZCode 负责集成与浏览器验收

## 2026-11-02 优化结果

- **A 数据推演**：CSV/TSV 分隔符自动识别；数值越界警告；曲线/表格切换；来源/非临床/许可状态显示在时间轴；手机端“查看 3D”锚点；空/坏数据提示。
- **B 研究推理**：后测 3 道用药变化推理题；`reasoning_post`（0–3）；CSV 101 列；模板/`04` 分析同步。
- **C 本地服务器**：HTTP/1.1、关闭目录列表、404、安全头；JS/CSS 本地 no-cache；安装脚本端口冲突检测。
- **Codex 审阅**：只读 review 发现显式百分数 P1（`1%` 被当成 1），ZCode 已修复并复测；见 `CODEX_REVIEW_OPT.md`。
- **验证**：`node --check`、Python 编译、实验/对照研究流程、CSV 101 列、CSV/TSV/JSON/坏文件、曲线/表格、手机 390×844、本地服务器 200/404。

## 合并记录

| 日期 | 分支 | 提交 | 内容 | 验收 |
|---|---|---|---|---|
| 2026-11-02 | master | `99fa33d` | ZCode 实现 A/B/C；Codex 只读审阅并发现 P1（已修复） | 见上 |
