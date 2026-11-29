# 络象经纬 · 队长预览包

这是给队长临时查看的**平台预览包**，不是正式 Gitea 平台仓，也不替代模型仓。正式平台源码仍在 Gitea；本包只解决“队长暂时连不上校园网/Gitea”的查看问题。

## 当前包含

- `web/showcase.html` 汇总三维教学、临床带教、结构图谱、阳气课堂、数据推演与评委速览。
- `web/lab.html` 可检索 390 条备课素材，按素材或筛选结果连播。接入已核验的本机模型后可进行三维局部示教和换位复点。[验收截图与操作记录](challenge_cup/evidence/clinical_demo_2026-11-28/README.md)
- `web/clinic.html` 可用假设病例练习历次四诊对读、方药差异核对与交接。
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
- [临床带教台](https://dongmingkun.github.io/luoxiang-platform-preview/lab.html)
- [复诊与方药](https://dongmingkun.github.io/luoxiang-platform-preview/clinic.html)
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

本仓库 `web/assets/` 已内置与 `model_manifest.json` 指纹一致的四份轻量化三维资产（约 12.5 MB），无论是 GitHub Pages 公网预览还是本机离线启动均可直接加载完整 3D 与换位复点：

- `anatomy_male.glb`
- `anatomy_female.glb`
- `meridians.json`
- `meridians_female.json`

如需在本地覆盖使用独立模型仓（<https://github.com/dongmingkun/tcm-human-model>）的新版本，可在启动时传入 `--models-dir`：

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
