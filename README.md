# 络象经纬 · 队长预览包

这是给队长临时查看的**平台预览包**，不是正式 Gitea 平台仓，也不替代模型仓。正式平台源码仍在 Gitea；本包只解决“队长暂时连不上校园网/Gitea”的查看问题。

## 当前包含

- `web/showcase.html`：演示总览入口，汇总 3D 教学、算法实训、结构图谱、阳气运行、数据推演、药材资料、教师端、研究模式与评委速览；
- `web/lab.html`：算法与交互实训中心（十四经 42 穴骨度自动定位、82 节点五层知识图谱、本地可溯源问答联动 3D、交互式点穴考核）；
- `web/index.html`：3D 教学主站，支持 `?demo=1` 标准案例演示；
- `web/assets/`：已附带 Web 端轻量化三维资产（`anatomy_male.glb`、`anatomy_female.glb`、`meridians.json`、`meridians_female.json`，总计约 12.5 MB，基于 BodyParts3D 4.0 CC BY-SA 2.1 Japan 衍生），支持 GitHub Pages 公网直接加载完整 3D；
- `web/structure.html`、`yangqi.html`、`dataset.html`、`herbs.html`、`teacher.html`、`research.html`、`judge.html`；
- `deploy/`：本机静态预览服务与离线启动脚本。

## 不包含

- **不包含原始工程源文件**：`.fbx/.blend/.3dm` 等重型建模工程文件仍留在独立建模仓。
- **不包含中草药原始 50,854 条大体积 JSON/CSV**：只附带页面使用的 `web/data/herbs/catalog.json`，避免分发 100MB 原始数据。
- 不包含真实病例、研究原始数据或受试者信息。

## 在线预览（GitHub Pages）

- 演示总览：<https://dongmingkun.github.io/luoxiang-platform-preview/showcase.html>
- 算法实训（骨度定位 / 知识图谱 / 点穴考核）：<https://dongmingkun.github.io/luoxiang-platform-preview/lab.html>
- 三维教学主站：<https://dongmingkun.github.io/luoxiang-platform-preview/index.html?demo=1>
- 阳气运行：<https://dongmingkun.github.io/luoxiang-platform-preview/yangqi.html>
- 评委速览：<https://dongmingkun.github.io/luoxiang-platform-preview/judge.html>

## 本地打开

### 只查看药材/教师端/总览

在预览包根目录执行：

```powershell
python deploy/preview_server.py --port 8020 --root web
```

打开：

- 演示总览：<http://127.0.0.1:8020/showcase.html>
- 教师端：<http://127.0.0.1:8020/teacher.html>
- 药材资料：<http://127.0.0.1:8020/herbs.html>
- 评委页：<http://127.0.0.1:8020/judge.html>

### 查看完整 3D

从模型仓取以下四个文件，放到本预览包的 `web/assets/`（该目录在本包里只有 README）：

- `anatomy_male.glb`
- `anatomy_female.glb`
- `meridians.json`
- `meridians_female.json`

模型仓：<https://github.com/dongmingkun/tcm-human-model>（private，需团队授权）

如果模型放在同级目录，也可以：

```powershell
python deploy/preview_server.py --port 8020 --root web `
  --models-dir "..\tcm-human-model\web\assets"
```

然后打开：

- 3D 主站：<http://127.0.0.1:8020/index.html?demo=1>
- 指定阳虚案例：<http://127.0.0.1:8020/index.html?demo=1&case=kidneyYang>

## 边界

- 教学演示，不诊断、不处方、不预测疗效；方名不含剂量。
- 教师端“本机演示记录”只保存在当前浏览器，不是研究数据，也不代表学生人数。
- 药材资料原始来源/许可待核实；页面只展示名称、功效、性、味、归经，不展示用法剂量，不作用药建议。
- 模型、经络和女性比例模型的许可/限制见模型仓与 `docs/ASSET_LICENSES.md`。

## 压缩包下载

本仓库 Release 页面提供同名 zip：<https://github.com/dongmingkun/luoxiang-platform-preview/releases/tag/v2026.11.26-preview>

## 反馈方式

请直接指出：哪些页面打不开、3D 是否加载、最需要增加的功能、哪些表述不能对外说。正式修改仍回到 Gitea 平台仓；本预览包只用于查看和评审。
