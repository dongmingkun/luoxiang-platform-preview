# 临床带教台与全站工程验收

2026 年 11 月 27 日在 Windows 本机 8020 预览运行。平台分支为 `codex/clinical-teaching`，父版本为 `8d14db0`。[浏览器原始记录](checks.json)保留实际运行环境、回调采样、模型文件指纹和错误列表。[跨页复测原始记录](regression.json)保留两个回归程序的结果。

## 在现场复现一节课

1. 从[带教台](http://127.0.0.1:8020/lab.html)打开“足少阴入肾”。先读《卫气行》的次序，再按《经脉》核对下肢方向。教师可在“备课与自选参照”点选体表，下载并重开本课教案。
2. 交给学生后示教点、原文、来源目录和运行光线隐藏。学生换位复点，在肾与心的引线中作判断，再回答经文次序。讲评可重看两个具名脏器，分别解释空间与经文错误。
3. 下载单份课堂 JSON，导入[教师试用记录](http://127.0.0.1:8020/teacher.html#pilot)。同题、同性别、同一对模型指纹、同一网格面和重心权重的作答才在一组汇总。复算采用文件中的两个三维坐标和皮肤体高，亦可据同模型教案复核参照。一次重复练习可产生新的记录。
4. 同一位教师准备同课图文与平台版本，分别填写观察日期、先后与实际耗时。预期效果、采购金额及推广人数仍待真实试点。研究用途与正式比较方法见[补证协议](../../award/VALIDATION_PROTOCOL.md)。

## 本版软件复测覆盖

| 对象 | 操作和记录 |
| --- | --- |
| 完整课堂 | 1280 × 800、390 × 844 两种浏览器视口。实际点击模型、存取教案、切换观察角度、作答、回看脏器、下载记录、复算、同份去重与损坏文件拒绝。 |
| 备课观察 | 空表进入，分别测试增时、等时、减时和有无部署用时，核对导出的 CSV。自动化的输入只用于验证公式。 |
| 入口与降级 | 十个 Web 入口在两种宽度访问。故障注入覆盖文件不可用以及文件核验后字节变更时的原文和目录阅读。 |
| 原有演示 | 718 像素宽度复查目录抽屉、环绕、经穴卡、选中高亮、教学墨迹、离页提示和 PNG。结构页复查局部卡。答辩第 2 站讲数据来历，第 4 站做带教。 |
| 相机平移 | 五个三维页面逐页验证。1280 像素视口用鼠标左键，390 像素视口由 Chromium 输入单指和双指手势。投影标志点沿拖动方向移动，复位回到同一屏幕位置，滚轮与捏合仍可缩放。定格笔记期间平移按钮停用，带教作答中的折返拖动不触发落点。[逐页位移与复位误差](navigation.json) |
| 模型包络 | 对足少阴入肾曲线中心线等弧长取 81 个点，沿两条正交方向做网格交点奇偶检查，合并贴近的内外皮肤交点。发布清单版男、女各 81 点通过，终点到单侧肾网格顶点的距离在浮点误差内。本项仅覆盖该版本、该步和这些取样点。 |

模型游标和虚线表达课件方向。测得的两点距离除以本模特的皮肤体高，不换算人体毫米。真实人体尺寸、局部经穴定位、器官比例与阴阳理论释义需要课程教师和模型负责人逐项审阅。[《灵枢·卫气行》](https://chinesebook.org/books/huang-di-nei-jing/chapter/158) · [《灵枢·经脉》足少阴段](https://www.shidianguji.com/book/GJTS17/chapter/1lpfcd6qqd5pe) · [GB/T 12346—2021](https://std.samr.gov.cn/gb/search/gbDetailedCNF?id=D1E86BE73ADD430EE05397BE0A0A206B) · [GB/T 10000—2023](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=B19DCCA575D9406856ABF87A511EE11F)

## 本机图形与错误记录

使用 Chromium 156.0.8078.4 驱动本机 Intel Arc 140T，ANGLE 后端报告 Direct3D 11。浏览器视口 1280 × 800，三维画布 707 × 432，设备像素比为 1。带教台开启动效，在连续鼠标拖动期间采三轮，每轮 90 个浏览器动画回调间隔。三轮中位数均为 16.7 ms，第 95 百分位分别为 17.1、17.0、17.1 ms。该测量覆盖本机的该模型、画布和场景。独立手机、高分辨率投影及答辩机需另测。[显卡与逐轮观测](graphics.json)

功能回归另以 SwiftShader 软件渲染执行，使用减少动效设置。它记录导航后观察到可交互的时间上界，以及各 30 次回调的间隔。浏览器控制台错误、失败 HTTP 响应、自动外部请求和写请求均为零。两种测试采用不同渲染器，应分别读取。[软件渲染与错误列表](checks.json)

独立 Unity 工程补充了相机平面的双轴拖动、平移开关和触控输入。已用 Roslyn 对相机与控件两个 C# 文件做语法检查。本机无项目指定的 Unity 编辑器，尚未进入 Unity 场景实操。

## 文件与画面

男模的 GLB 与经络文件与发布清单一致。当前 8020 提供的女模 GLB 与经络文件均不匹配，整合版按钮显示版本不符。测试时只在隔离浏览器内提供经 SHA-256 核实的发布版女模，复验切换、经线、教案与讲评。现场启用女模须由队长手动整合这两份清单文件。完整指纹见[本机核验](checks.json)。

桌面[示教](lesson-1280.png)与[讲评](review-1280.png)，窄屏[示教](lesson-390.png)与[讲评](review-390.png)均截自运行中的页面。总览使用实际带教台截图。图中的师生落点由验收程序点击，未采集患者、医师或学生记录。人体资产署名与许可见[资产说明](../../../docs/ASSET_LICENSES.md)。

## 同步与复测方法

公开预览的本次来源为 [a27ee5c](https://github.com/dongmingkun/luoxiang-platform-preview/commit/a27ee5ce418ce85cfc3912821426cee9db9c950a)。整合了 42 穴名称和归经、胃经 45 穴的条文索引、配时课程及检索入口，重叠穴按编码合并。平台采用教师实选或整合模型已有投影作为示教参照。公开包中的固定坐标换毫米、预置班级成绩和无标注依据的置信值未用于课堂，托管沿用平台 Gitea。独立模型仓及真实研究资料都由队长另行管理。

运行前启动本仓 8020。Node 需能载入 Playwright，`TCM_CHROMIUM` 可指向已有 Chromium，`TCM_TEST_FEMALE_ASSETS` 可指向本机独立的清单版女模目录。下列命令把新一轮结果写入临时目录，从而保留本次原始证据。

```powershell
$qaDir = Join-Path $env:TEMP 'luoxiang-classroom-qa'
$env:TCM_TEST_OUT = Join-Path $qaDir 'clinical'
node deploy/verify_clinical_teaching.cjs
node deploy/verify_clinical_teaching.cjs --graphics
node deploy/verify_view_navigation.cjs
$env:TCM_TEST_OUT = Join-Path $qaDir 'meridian'
node deploy/verify_meridian_inspector.cjs
$env:TCM_TEST_OUT = Join-Path $qaDir 'yangqi'
node deploy/verify_yangqi_classroom.cjs
```
