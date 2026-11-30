# Codex 审阅记录（优化 diff）

- 日期：2026-11-02
- 方式：Codex CLI `exec --ephemeral --sandbox read-only`，模型 `gpt-6.1-sol`，reasoning=low
- 范围：master 未提交的优化 diff（数据推演 A1–A6、研究推理 B、本地服务器 C1–C2）
- 约束：只读审阅；不修改文件

## 结论

**P1（已修复）— 显式百分数会被错误放大**

- 位置：`web/src/dataset.js` `readMetric`
- 问题：先把 `%` 去掉再解析，导致 `"1%"` 变成 `1`（100%）、`"5%"` 变成 `5` 后被截断为 `1`，而不是 `0.01/0.05`。
- 修复：先检测 `%`/`％`，显式百分数始终除以 100；只有未标 `%` 的 11–100 才走启发式百分比。
- 验证：导入 `yin=1%`、`yang=5%`、`qi=80%`、`blood=0.5%`、`stagnation=50%`、`inflammation=20%`，3D 状态分别为 `0.01/0.05/0.8/0.005/0.5/0.2`，无警告。

## 其他

未发现新的 P0/P1。Codex 的 `exec` 实现尝试因云端连接反复重连未完成；本记录是后来用低 reasoning 的只读 review 成功产出的审阅；A/B/C 的实现由 ZCode 完成并测试。
