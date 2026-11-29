# 数据模板与变量表

> 这些是**空表头**，不是数据。任何真实数据只放 `challenge_cup/data/real/`（已 gitignore）。
> 不要手填示例行；分析脚本会拒绝空数据并提示“请导入真实数据”。

## 文件

| 文件 | 用途 | 一行代表 |
|---|---|---|
| `experiment_template.csv` | 前后测准实验（总分版，可直接跑 04 脚本） | 一名受试者 |
| `experiment_items_template.csv` | 前后测准实验（题目级版，可算 Cronbach's α） | 一名受试者 |
| `survey_template.csv` | 横断面问卷 | 一名受访者 |
| `interview_template.csv` | 访谈编码表 | 一段访谈/一名受访者 |

> 网页研究模式导出的 CSV 与 `experiment_items_template.csv` 列名一致（101 列），可直接用 04 脚本分析。
> `open_1`–`open_4` 是开放题原文；如含可识别信息，分析前删除或改写。

## experiment_template.csv 变量

| 变量 | 类型 | 取值/说明 |
|---|---|---|
| participant_id | string | 匿名编号，如 `E-001`/`C-001`；不要用学号 |
| group | 0/1 | 0=对照组（图文），1=实验组（3D 智能体） |
| gender | 1/2/3 | 1=男，2=女，3=不愿透露 |
| grade | 1–5 | 1=大一 … 4=大四，5=研究生 |
| major | 1–6 | 1=中医/中西医结合，2=临床医学，3=护理/助产，4=药学/中药学，5=其他医学相关，6=非医学 |
| prior_tcm | 0/1 | 是否系统学过中医药课程 |
| family_tcm | 0/1/2 | 1=是，0=否，2=不确定 |
| tech_frequency | 1–4 | 1=几乎不用 … 4=每天 |
| tech_familiarity | 1–7 | 3D/游戏界面熟悉度 |
| prior_exposure | 1–4 | 1=从未 … 4=比较了解 |
| pre_knowledge / post_knowledge | 0–10 | 知识题答对数；A/B 卷等值前先做预实验 |
| pre_attitude / post_attitude | 8–56 | 8 题 7 点求和 |
| pre_identity / post_identity | 5–35 | 5 题 7 点求和 |
| pre_intention / post_intention | 3–21 | 3 题 7 点求和 |
| pre_health_literacy / post_health_literacy | 4–28 | 4 题 7 点求和 |
| engagement | 6–42 | 仅后测，6 题求和 |
| presence | 5–35 | 仅实验组后测；对照组留空 |
| sus | 0–100 | 仅实验组；按 SUS 公式计分；对照组留空 |
| tam | 6–42 | 仅实验组；6 题求和；对照组留空 |
| attention_check | 0/1 | 1=正确选择“比较同意”（6） |
| reasoning_post | 0–3 | 后测 3 道用药变化推理题答对数；仅后测 |
| duration_min | number | 干预+问卷总时长（分钟） |
| task_completed | 0/1 | 是否完成规定任务 |
| consent | 0/1 | 是否知情同意 |
| open_1–open_4 | string | 后测开放题原文（选填）；可能含可识别信息，分析前清理 |
| notes | string | 仅记录与数据质量有关的中性备注，不写病情/身份 |

## survey_template.csv 变量

与上表同名变量含义一致；`knowledge` 为 0–10，`attitude` 8–56，`identity` 5–35，`intention` 3–21，`health_literacy` 4–28。
`channel` 为接触渠道编码（1=课堂，2=短视频，3=家人，4=书籍，5=其他），`difficulty` 为最主要困难编码（1=概念抽象，2=缺少图像，3=缺少指导，4=信息不可信，5=其他）。

## interview_template.csv 变量

| 变量 | 说明 |
|---|---|
| interview_id | 访谈编号，如 `I-01` |
| participant_id | 对应匿名编号；不要姓名 |
| role | student / expert / teacher |
| date | 日期（YYYY-MM-DD） |
| consent | 0/1 |
| theme_1–3 | 主题编码（如“透视有帮助”“边界担忧”） |
| quote_1–2 | 匿名引语（去掉可识别信息） |
| notes | 编码分歧/反思 |

## 计分与清洗

- 知识：答对 1 分，答错/漏答 0 分；A/B 卷答案见 `03_问卷与访谈材料.md`。
- Likert：按 1–7 录入；反向题目前量表未设反向题，若专家加入反向题，需在分析前反转。
- SUS：正向题 `x-1`，负向题 `5-x`，求和 ×2.5。
- 缺失：整份量表缺失 >20% 的个案不纳入该量表分析；单题缺失不插补，报告中说明。
- 剔除：时长 <5 分钟、注意力检查错误、知识题全选同一项、重复设备/IP、主动退出。
- 真实数据不要提交 Git；报告只呈现汇总结果与匿名引语。
