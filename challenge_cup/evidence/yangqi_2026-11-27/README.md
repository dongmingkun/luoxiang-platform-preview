# 2026-11-27 阳气三维课堂 · 工程验收

- 基线为 GitHub 队长预览 `fad4b1a`，本次结果见平台分支 `codex/yangqi-classroom`。
- Windows 上使用 Playwright Chromium 156.0.8078.4 与 SwiftShader。在本机 8020 预览测试 1280 与 390 像素宽度，结果见 [checks.json](checks.json)。
- 覆盖 9 个入口访问和横向宽度、卫气昼夜的正确与错误作答、三维箭头实体和选中器官、男女切换后选中状态、胃降、五个修正时辰映射、连续演示、源链接和 GLB 内容损坏时的图文自测回退。检查观察到的脚本与控制台错误、HTTP 失败、外部请求与写请求。
- [卫气桌面](wei-1280.png) · [卫气手机](wei-390.png) · [胃降桌面](pivot-1280.png) · [胃降手机](pivot-390.png)使用本机教学模型。[交付女性模型桌面](pivot-female-release-1280.png)使用校验后交付。BodyParts3D，DBCLS，CC BY-SA 2.1 Japan。

## 本机交互资产

同模型仓 `1f5847b` 的 SHA256SUMS.txt 核对。男 GLB 和男经络 JSON 一致。女性两件文件当前与该清单不同，保留原本地资产供交互复测，待队长用已校验交付换装。

| 文件 | 实测 SHA-256 |
| --- | --- |
| anatomy_male.glb | `6fcde5d2c345495cc24ebe15954f7d98bf05cc40f3d7e7724c8c73172e938131` |
| anatomy_female.glb | `a8828ca5c7eb1ddbc4d5114e4d66fa31e5a1ccd9912d35679cf9da45d71219e6` |
| meridians.json | `8ac7b1c395f869d49c9d679c8021a24c3412b3e4b26f6c53cbef219d6afbb4e5` |
| meridians_female.json | `394d0ff0821ccbd8075c7646c5fde02cf1736bb2febae0c2b47840f74954be79` |

本机男性、女性皮肤垂直包围高度分别为 1720.06 与 1594.99 毫米。旧女性文件的骨架、脑网格包围上缘分别比体表头顶高 78.34、102.11 毫米。校验通过的模型仓女性 GLB 对应皮肤顶点上缘 1594.84 毫米、骨架上缘 1590.02 毫米、脑上缘 1577.90 毫米，两项上缘筛查均通过。计算来自静态 POSITION 包围盒及节点变换，人体标志点、颅腔内部位置与全身比例仍待正式审校。[模型仓 WO-MD-20261127-001](https://github.com/dongmingkun/tcm-human-model/issues/3)

## 复现

启动项目 8020，按团队约定整合模型。在可解析 Playwright 的 Node 环境中运行 `node deploy/verify_yangqi_classroom.cjs`。如使用现有 Chromium，设置 `TCM_CHROMIUM` 为其可执行文件路径。设置 `TCM_TEST_FEMALE_ASSETS` 指向两个交付女性文件所在目录可开启独立场景复测。脚本先核对文件哈希，再只在隔离浏览器会话中读取这些文件。验证会覆盖当前目录的截图和检查 JSON。课堂增益、使用者体验、人体尺寸精度、真实移动设备性能与 Unity 需独立验证。
