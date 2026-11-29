# 教师端验收 · 2026-11-08

本目录仅包含工程验收证据。截图记录中的一次打开由自动测试生成，不是实际课堂、学生或研究数据。

## 环境与范围

- 任务分支：`codex/teacher-console`，基线 `10cd3cd`。
- 新受控 worktree：`C:/Users/Kevin/.codex/worktrees/3274/tcm-platform-gitea/.worktrees/teacher-console`。
- 原工作区共享 Git 元数据不可写，分支创建被拒绝；已在可写工作区内本地克隆 Git 历史，再创建独立 worktree。未改原分支或 main。
- 浏览器：Playwright 驱动本机 Chrome 157.0.8103.38，headless，1280×900 / 390×900。
- `8020` 长期服务 PID 17316 仍指向原目录；系统拒绝停止该进程。新 worktree 在 `127.0.0.1:8031` 临时隔离验收，正式预览地址仍为 `127.0.0.1:8020`，尚未切换。
- 3D 使用现有 `preview_server.py --models-dir` 本机映射已有外部模型目录；未复制/修改/提交模型，未改变加载契约。

## 执行结果

详见 `verification.json`，39 项通过，console error = 0、pageerror = 0、HTTP 失败资源 = 0。

- `/teacher.html`、`/index.html?demo=1&case=kidneyYang`、`/judge.html` HTTP 200（隔离验收地址）。
- 6/10/22/14/26 事实卡、4 个原有标准案例、10 个知识表条目与“教材整理/待核”来源。
- 从教师端打开后记录数为 1，刷新仍为 1；直接访问案例不计数。JSON 仅四个公开字段；CSV 含 BOM、四列表头和该标准案例，无个人信息字段。
- 对额外 localStorage 属性做导出过滤；损坏 JSON 与存储被禁用时有可读降级提示，仍可导航。
- 四案的 URL 对应证型/默认方剂正确；未知/空/原型键/HTML 参数保留 demo 首页并提示；普通模式忽略 case 且仍显示自由输入，demo 隐藏自由输入和症状标签。
- 三个目标页面在 1280 / 390 宽的 document.scrollWidth 均不超过 innerWidth；手机表头占满卡片，避免继承桌面百分比列宽造成竖排。
- 全部 `web/src/*.js` 共 11 个文件通过 `node --check`，验收脚本语法通过；`git diff --check` 通过。
- `research.js`、`scene3d.js`、`knowledge.js` 无改动。无新增模型文件、真实数据、依赖或产品网络接口。

初始测试按预期在 teacher.html 不存在时失败。手机表头宽度回归先复现失败，再修复并跑完整验收。

独立代码审阅未发现 Critical / Important 问题；发现未知 case 后手动选例未清除旧提示，已先加入失败的恢复流程断言，再修复并重跑完整验收。审阅额外只读核对 320–1440 宽无横向溢出，Ctrl / 中键打开均只增加一条记录；这些补查不计入自动脚本的 39 项。

## 复跑

环境需预装 Playwright 与 Chrome；测试不会下载依赖。设置 NODE_PATH 为环境中 Playwright 所在 node_modules。在当前 worktree 执行：

```powershell
# 正式 8020 在原服务停止后启动；路径应按演示机实际模型目录调整
python -u deploy/preview_server.py --port 8020 --bind 127.0.0.1 --root web --models-dir 'C:/Users/Kevin/.zcode/workspace/92c061e1-4a52-46ef-9e76-c8e809e0de45/tcm-human-model/web/assets'
# 另一终端运行
$env:NODE_PATH = 'C:/Users/Kevin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'
node deploy/verify_teacher.cjs
```

隔离验收时启动参数仅将 `--port 8020` 改成 `--port 8031`，测试终端设置 `$env:TCM_TEST_URL = 'http://127.0.0.1:8031'`。临时验收服务用后停止，不替代正式预览约定。

## 限制 / 待完成

- Gitea 的 ls-remote 和 push dry-run 均无法连接 `10.8.50.242:3030`；未创建 Issue/PR，不宣称已推送或评审通过。
- 正式 8020 切换须由有权限的用户完成；不能把隔离地址测试写成该端口已更新。
- 本次未重新验证男女模型的科学准确性、教学效果或临床有效性；14/26 保留“整合口径 / 待复核”边界。
- 无模型环境的主 3D 页面仍按既有逻辑显示模型加载失败与控制台错误；教师端本身无需模型。

截图中的教学模型渲染沿用本机已整合资产，仅作工程界面验证：BodyParts3D 4.0, (c) The Database Center for Life Science，CC BY-SA 2.1 Japan。这里不含模型文件。
