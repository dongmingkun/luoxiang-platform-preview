#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
挑战杯研究数据分析模板（不含任何示例数据）

用法：
    python 04_数据分析方案.py --experiment challenge_cup/data/real/experiment.csv --out challenge_cup/results
    python 04_数据分析方案.py --survey challenge_cup/data/real/survey.csv --out challenge_cup/results

原则：
- 没有真实数据就不产出结果；脚本不会生成/补全/模拟任何数据。
- 所有剔除标准、缺失处理、检验结果都写入 analysis_report.md，便于团队复核。
- 依赖：pandas, numpy, scipy, matplotlib；statsmodels 可选（用于 ANCOVA）。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Iterable

import numpy as np
import pandas as pd
from scipy import stats

try:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    HAS_MPL = True
except Exception:  # pragma: no cover
    HAS_MPL = False


OUTCOMES = {
    "knowledge": ("knowledge_pre", "knowledge_post"),
    "attitude": ("pre_attitude", "post_attitude"),
    "identity": ("pre_identity", "post_identity"),
    "intention": ("pre_intention", "post_intention"),
    "health_literacy": ("pre_health_literacy", "post_health_literacy"),
}

ITEMS = {
    "attitude_pre": [f"AT{i}_pre" for i in range(1, 9)],
    "attitude_post": [f"AT{i}_post" for i in range(1, 9)],
    "identity_pre": [f"ID{i}_pre" for i in range(1, 6)],
    "identity_post": [f"ID{i}_post" for i in range(1, 6)],
    "intention_pre": [f"BI{i}_pre" for i in range(1, 4)],
    "intention_post": [f"BI{i}_post" for i in range(1, 4)],
    "health_literacy_pre": [f"HL{i}_pre" for i in range(1, 5)],
    "health_literacy_post": [f"HL{i}_post" for i in range(1, 5)],
    "engagement": [f"EN{i}" for i in range(1, 7)],
    "presence": [f"PR{i}" for i in range(1, 6)],
    "tam": [f"TAM{i}" for i in range(1, 7)],
}

SUS_ITEMS = [f"SUS{i}" for i in range(1, 11)]
SUS_REVERSED = {2, 4, 6, 8, 10}


def setup_chinese_font() -> None:
    if not HAS_MPL:
        return
    for name in ["Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Arial Unicode MS"]:
        try:
            plt.rcParams["font.sans-serif"] = [name]
            plt.rcParams["axes.unicode_minus"] = False
            return
        except Exception:
            continue


def read_csv(path: Path) -> pd.DataFrame:
    if not path.exists():
        raise FileNotFoundError(f"找不到文件：{path}")
    try:
        df = pd.read_csv(path, encoding="utf-8-sig")
    except pd.errors.EmptyDataError as exc:
        raise ValueError(f"{path} 为空文件；请导入真实数据。") from exc
    if df.empty:
        raise ValueError(f"{path} 只有表头或为空；请导入真实数据。")
    return df


def numeric(df: pd.DataFrame, cols: Iterable[str]) -> pd.DataFrame:
    out = df.copy()
    for col in cols:
        if col in out.columns:
            out[col] = pd.to_numeric(out[col], errors="coerce")
    return out


def cronbach_alpha(df: pd.DataFrame, cols: list[str]) -> tuple[float, int]:
    cols = [c for c in cols if c in df.columns]
    if len(cols) < 2:
        return float("nan"), 0
    sub = df[cols].apply(pd.to_numeric, errors="coerce").dropna()
    k = len(cols)
    if len(sub) < 3 or k < 2:
        return float("nan"), len(sub)
    item_var = sub.var(axis=0, ddof=1).sum()
    total_var = sub.sum(axis=1).var(ddof=1)
    if total_var <= 0:
        return float("nan"), len(sub)
    alpha = (k / (k - 1)) * (1 - item_var / total_var)
    return float(alpha), len(sub)


def sus_score(df: pd.DataFrame) -> pd.Series:
    cols = [c for c in SUS_ITEMS if c in df.columns]
    if len(cols) != 10:
        return pd.Series(index=df.index, dtype=float)
    sub = df[cols].apply(pd.to_numeric, errors="coerce")
    scored = pd.DataFrame(index=sub.index)
    for i, col in enumerate(cols, start=1):
        scored[col] = (5 - sub[col]) if i in SUS_REVERSED else (sub[col] - 1)
    return scored.sum(axis=1, min_count=10) * 2.5


def clean_experiment(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    log: dict[str, object] = {}
    df = df.copy()
    log["原始行数"] = int(len(df))

    if "consent" in df.columns:
        before = len(df)
        df = df[df["consent"].fillna(0).astype(float) == 1]
        log["未同意剔除"] = int(before - len(df))

    if "attention_check" in df.columns:
        before = len(df)
        df = df[df["attention_check"].fillna(0).astype(float) == 1]
        log["注意力检查未通过剔除"] = int(before - len(df))

    if "duration_min" in df.columns:
        df["duration_min"] = pd.to_numeric(df["duration_min"], errors="coerce")
        before = len(df)
        df = df[df["duration_min"].fillna(999) >= 5]
        log["时长<5分钟剔除"] = int(before - len(df))

    if "participant_id" in df.columns:
        before = len(df)
        df = df.drop_duplicates(subset=["participant_id"], keep="first")
        log["重复编号剔除"] = int(before - len(df))

    log["清洗后行数"] = int(len(df))
    return df.reset_index(drop=True), log


def describe(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    groups = sorted(df["group"].dropna().unique().tolist()) if "group" in df.columns else []
    for outcome, (pre, post) in OUTCOMES.items():
        if pre not in df.columns or post not in df.columns:
            continue
        d = df[[c for c in ["group", pre, post] if c in df.columns]].copy()
        d[pre] = pd.to_numeric(d[pre], errors="coerce")
        d[post] = pd.to_numeric(d[post], errors="coerce")
        d["gain"] = d[post] - d[pre]
        for g in groups:
            sub = d[d["group"] == g]
            rows.append(
                {
                    "outcome": outcome,
                    "group": g,
                    "n": int(sub[[pre, post]].dropna().shape[0]),
                    "pre_mean": sub[pre].mean(),
                    "pre_sd": sub[pre].std(ddof=1),
                    "post_mean": sub[post].mean(),
                    "post_sd": sub[post].std(ddof=1),
                    "gain_mean": sub["gain"].mean(),
                    "gain_sd": sub["gain"].std(ddof=1),
                }
            )
    return pd.DataFrame(rows)


def paired_tests(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    if "group" not in df.columns:
        return pd.DataFrame(rows)
    for g in sorted(df["group"].dropna().unique().tolist()):
        sub = df[df["group"] == g]
        for outcome, (pre, post) in OUTCOMES.items():
            if pre not in sub.columns or post not in sub.columns:
                continue
            pair = sub[[pre, post]].apply(pd.to_numeric, errors="coerce").dropna()
            if len(pair) < 3:
                continue
            diff = pair[post] - pair[pre]
            sd_diff = float(diff.std(ddof=1))
            if (not np.isfinite(sd_diff)) or sd_diff < 1e-12:
                t, p = float("nan"), float("nan")
            else:
                t, p = stats.ttest_rel(pair[post], pair[pre])
            dz = diff.mean() / sd_diff if (np.isfinite(sd_diff) and sd_diff >= 1e-12) else float("nan")
            rows.append(
                {
                    "group": g,
                    "outcome": outcome,
                    "n": len(pair),
                    "mean_diff": diff.mean(),
                    "sd_diff": diff.std(ddof=1),
                    "t": t,
                    "p": p,
                    "cohen_dz": dz,
                }
            )
    return pd.DataFrame(rows)


def independent_gain_tests(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    if "group" not in df.columns:
        return pd.DataFrame(rows)
    groups = sorted(df["group"].dropna().unique().tolist())
    if len(groups) < 2:
        return pd.DataFrame(rows)
    a, b = groups[0], groups[1]
    for outcome, (pre, post) in OUTCOMES.items():
        if pre not in df.columns or post not in df.columns:
            continue
        d = df[[pre, post, "group"]].copy()
        d[pre] = pd.to_numeric(d[pre], errors="coerce")
        d[post] = pd.to_numeric(d[post], errors="coerce")
        d["gain"] = d[post] - d[pre]
        ga = d[d["group"] == a]["gain"].dropna()
        gb = d[d["group"] == b]["gain"].dropna()
        if len(ga) < 3 or len(gb) < 3:
            continue
        t, p = stats.ttest_ind(gb, ga, equal_var=False)
        na, nb = len(ga), len(gb)
        pooled = np.sqrt(((na - 1) * ga.var(ddof=1) + (nb - 1) * gb.var(ddof=1)) / (na + nb - 2))
        dval = (gb.mean() - ga.mean()) / pooled if (np.isfinite(pooled) and pooled >= 1e-12) else float("nan")
        rows.append(
            {
                "outcome": outcome,
                "group_a": a,
                "group_b": b,
                "n_a": na,
                "n_b": nb,
                "gain_a": ga.mean(),
                "gain_b": gb.mean(),
                "mean_diff_b_minus_a": gb.mean() - ga.mean(),
                "t_welch": t,
                "p": p,
                "cohen_d": dval,
            }
        )
    return pd.DataFrame(rows)


def ancova(df: pd.DataFrame) -> pd.DataFrame:
    """
    后测 ~ 组别 + 前测 (+ 协变量)。
    优先用 statsmodels；没有安装则用 numpy OLS 计算组别系数与偏 η²（近似）。
    只做探索性报告，正式论文建议由团队统计顾问复核。
    """
    rows = []
    if "group" not in df.columns:
        return pd.DataFrame(rows)
    covars = [c for c in ["prior_tcm", "major"] if c in df.columns]
    for outcome, (pre, post) in OUTCOMES.items():
        if pre not in df.columns or post not in df.columns:
            continue
        cols = ["group", pre, post] + covars
        d = df[cols].copy()
        for c in ["group", pre, post]:
            d[c] = pd.to_numeric(d[c], errors="coerce")
        d = d.dropna()
        if len(d) < 12 or d["group"].nunique() < 2:
            continue
        if "major" in d.columns:
            d["major_medical"] = (pd.to_numeric(d["major"], errors="coerce") <= 5).astype(float)
            d = d.drop(columns=["major"])
        formula_terms = ["group", pre, "major_medical"] if "major_medical" in d.columns else ["group", pre]
        X = np.column_stack([np.ones(len(d))] + [d[t].astype(float).to_numpy() for t in formula_terms])
        y = d[post].astype(float).to_numpy()
        try:
            beta, *_ = np.linalg.lstsq(X, y, rcond=None)
            resid = y - X @ beta
            n, k = X.shape
            df_resid = max(n - k, 1)
            sigma2 = float(resid @ resid / df_resid)
            cov = sigma2 * np.linalg.inv(X.T @ X)
            se = np.sqrt(np.diag(cov))
            tval = beta[1] / se[1] if se[1] > 0 else float("nan")
            pval = 2 * stats.t.sf(abs(tval), df_resid)
            # 组别单独解释的 R² 增量
            Xr = np.delete(X, 1, axis=1)
            beta_r, *_ = np.linalg.lstsq(Xr, y, rcond=None)
            rss_r = float(((y - Xr @ beta_r) ** 2).sum())
            rss_f = float((resid ** 2).sum())
            # partial eta^2 = SS_effect / (SS_effect + SS_error) = (RSS_r - RSS_f) / RSS_r
            partial_eta2 = max(0.0, (rss_r - rss_f) / rss_r) if rss_r > 1e-12 else float("nan")
            rows.append(
                {
                    "outcome": outcome,
                    "n": n,
                    "group_coef": beta[1],
                    "se": se[1],
                    "t": tval,
                    "p": pval,
                    "partial_eta2_approx": partial_eta2,
                    "covariates": "+".join(formula_terms[1:]),
                }
            )
        except np.linalg.LinAlgError:
            continue
    return pd.DataFrame(rows)


def reasoning_summary(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """用药变化推理仅后测（0–3）：组内描述 + 组间 Welch t。"""
    empty = (pd.DataFrame(), pd.DataFrame())
    if "reasoning_post" not in df.columns or "group" not in df.columns:
        return empty
    d = df[["group", "reasoning_post"]].copy()
    d["group"] = pd.to_numeric(d["group"], errors="coerce")
    d["reasoning_post"] = pd.to_numeric(d["reasoning_post"], errors="coerce")
    d = d.dropna()
    if d.empty:
        return empty

    groups = sorted(d["group"].unique().tolist())
    rows = []
    for g in groups:
        sub = d[d["group"] == g]["reasoning_post"]
        rows.append({
            "group": g,
            "n": int(len(sub)),
            "mean": float(sub.mean()),
            "sd": float(sub.std(ddof=1)) if len(sub) > 1 else float("nan"),
            "min": float(sub.min()),
            "max": float(sub.max()),
        })
    desc = pd.DataFrame(rows)

    test = pd.DataFrame()
    if len(groups) >= 2:
        a, b = groups[0], groups[1]
        ga = d[d["group"] == a]["reasoning_post"]
        gb = d[d["group"] == b]["reasoning_post"]
        if len(ga) >= 3 and len(gb) >= 3:
            t, p = stats.ttest_ind(gb, ga, equal_var=False)
            na, nb = len(ga), len(gb)
            pooled = np.sqrt(((na - 1) * ga.var(ddof=1) + (nb - 1) * gb.var(ddof=1)) / (na + nb - 2))
            dval = (gb.mean() - ga.mean()) / pooled if (np.isfinite(pooled) and pooled >= 1e-12) else float("nan")
            test = pd.DataFrame([{
                "group_a": a,
                "group_b": b,
                "n_a": na,
                "n_b": nb,
                "mean_a": ga.mean(),
                "mean_b": gb.mean(),
                "diff_b_minus_a": gb.mean() - ga.mean(),
                "t_welch": t,
                "p": p,
                "cohen_d": dval,
            }])
    return desc, test


def reliability(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for name, cols in ITEMS.items():
        alpha, n = cronbach_alpha(df, cols)
        rows.append({"scale": name, "k_items": len([c for c in cols if c in df.columns]), "n": n, "cronbach_alpha": alpha})
    if all(c in df.columns for c in SUS_ITEMS):
        alpha, n = cronbach_alpha(df, SUS_ITEMS)
        rows.append({"scale": "sus", "k_items": 10, "n": n, "cronbach_alpha": alpha})
    return pd.DataFrame(rows)


def make_figures(desc: pd.DataFrame, outdir: Path) -> list[Path]:
    paths: list[Path] = []
    if not HAS_MPL or desc.empty:
        return paths
    setup_chinese_font()
    for outcome in ["knowledge", "attitude", "identity", "intention"]:
        sub = desc[desc["outcome"] == outcome]
        if sub.empty:
            continue
        fig, ax = plt.subplots(figsize=(5.5, 3.6), dpi=160)
        x = np.arange(len(sub))
        width = 0.36
        ax.bar(x - width / 2, sub["pre_mean"], width, yerr=sub["pre_sd"], capsize=3, label="前测", color="#8aa0b8")
        ax.bar(x + width / 2, sub["post_mean"], width, yerr=sub["post_sd"], capsize=3, label="后测", color="#2f6f6b")
        ax.set_xticks(x)
        ax.set_xticklabels([f"组 {g}" for g in sub["group"]])
        ax.set_title(f"{outcome} 前后测（均值 ± SD）")
        ax.legend(frameon=False)
        ax.spines[["top", "right"]].set_visible(False)
        fig.tight_layout()
        path = outdir / f"fig_{outcome}_prepost.png"
        fig.savefig(path)
        plt.close(fig)
        paths.append(path)

    if "knowledge" in set(desc["outcome"]):
        sub = desc[desc["outcome"] == "knowledge"]
        fig, ax = plt.subplots(figsize=(5.5, 3.2), dpi=160)
        ax.bar([f"组 {g}" for g in sub["group"]], sub["gain_mean"], yerr=sub["gain_sd"], capsize=3, color="#b5794f")
        ax.axhline(0, color="#333", linewidth=0.8)
        ax.set_ylabel("知识增益（后测-前测）")
        ax.set_title("知识增益组间对比（均值 ± SD）")
        ax.spines[["top", "right"]].set_visible(False)
        fig.tight_layout()
        path = outdir / "fig_knowledge_gain.png"
        fig.savefig(path)
        plt.close(fig)
        paths.append(path)
    return paths


def md_table(df: pd.DataFrame, digits: int = 3) -> str:
    if df.empty:
        return "_无可用数据_"
    d = df.copy()
    for c in d.columns:
        if pd.api.types.is_float_dtype(d[c]):
            d[c] = d[c].map(lambda x: "" if pd.isna(x) else f"{x:.{digits}f}")
    header = "| " + " | ".join(map(str, d.columns)) + " |"
    sep = "|" + "|".join(["---"] * len(d.columns)) + "|"
    rows = ["| " + " | ".join(map(str, row)) + " |" for row in d.itertuples(index=False)]
    return "\n".join([header, sep] + rows)


def run_experiment(path: Path, outdir: Path) -> None:
    raw = read_csv(path)
    df, clean_log = clean_experiment(raw)
    if df.empty:
        print("清洗后没有有效数据；请检查 consent/attention_check/duration_min。")
        return
    outdir.mkdir(parents=True, exist_ok=True)

    desc = describe(df)
    paired = paired_tests(df)
    indep = independent_gain_tests(df)
    anc = ancova(df)
    reason_desc, reason_test = reasoning_summary(df)
    rel = reliability(df)
    if all(c in df.columns for c in SUS_ITEMS):
        df["sus_calc"] = sus_score(df)

    desc.to_csv(outdir / "descriptives.csv", index=False, encoding="utf-8-sig")
    paired.to_csv(outdir / "paired_tests.csv", index=False, encoding="utf-8-sig")
    indep.to_csv(outdir / "independent_gain_tests.csv", index=False, encoding="utf-8-sig")
    anc.to_csv(outdir / "ancova.csv", index=False, encoding="utf-8-sig")
    if not reason_desc.empty:
        reason_desc.to_csv(outdir / "reasoning_post_desc.csv", index=False, encoding="utf-8-sig")
    if not reason_test.empty:
        reason_test.to_csv(outdir / "reasoning_post_test.csv", index=False, encoding="utf-8-sig")
    rel.to_csv(outdir / "reliability.csv", index=False, encoding="utf-8-sig")
    figs = make_figures(desc, outdir)

    report = [
        "# 数据分析报告（自动生成）",
        "",
        "> 本报告只基于输入的真实数据。任何小样本/不显著结果都应如实报告，不得改写为“显著有效”。",
        "",
        "## 1. 清洗记录",
        "",
        "```json",
        json.dumps(clean_log, ensure_ascii=False, indent=2),
        "```",
        "",
        "## 2. 样本描述与前后测",
        "",
        md_table(desc),
        "",
        "## 3. 组内前后测（配对 t）",
        "",
        md_table(paired),
        "",
        "## 4. 组间知识/态度增益（Welch t）",
        "",
        md_table(indep),
        "",
        "## 5. ANCOVA（后测 ~ 组别 + 前测 + 协变量）",
        "",
        md_table(anc),
        "",
        "> 组别编码若为 0/1，系数表示 1 组相对 0 组的后测差异；请按实际编码解释。",
        "",
        "## 5.1 用药变化推理（仅后测，0–3）",
        "",
        md_table(reason_desc),
        "",
        md_table(reason_test),
        "",
        "> 只有后测，没有前测推理基线；建议用 `pre_knowledge` 控制，并在报告中说明这一局限。",
        "",
        "## 6. 信度（Cronbach's α，需 item-level 数据）",
        "",
        md_table(rel),
        "",
        "> 若表中 n=0，说明输入的是总分表而非题目级数据；请保留原始题目列后重跑。",
        "",
        "## 7. 图",
        "",
    ]
    for p in figs:
        report.append(f"![{p.stem}]({p.name})")
    report += [
        "",
        "## 8. 仍需团队完成",
        "",
        "- 核对 A/B 卷等值与评分；",
        "- 按实际设计补充中介/调节分析（建议由统计顾问复核）；",
        "- 对不显著、负向、异常结果如实解释；",
        "- 报告中的每个数字都要能回溯到原始数据。",
        "",
    ]
    (outdir / "analysis_report.md").write_text("\n".join(report), encoding="utf-8")
    print(f"完成：{outdir / 'analysis_report.md'}")
    print(f"有效样本：{len(df)}；输出目录：{outdir}")


def run_survey(path: Path, outdir: Path) -> None:
    df = read_csv(path)
    outdir.mkdir(parents=True, exist_ok=True)
    df = df.copy()
    for c in ["knowledge", "attitude", "identity", "intention", "health_literacy", "tech_familiarity"]:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    desc = df[[c for c in ["knowledge", "attitude", "identity", "intention", "health_literacy"] if c in df.columns]].describe().T
    desc.to_csv(outdir / "survey_descriptives.csv", encoding="utf-8-sig")
    lines = ["# 横断面问卷描述统计", "", f"有效样本：{len(df)}", "", md_table(desc.reset_index().rename(columns={"index": "variable"}))]
    if "major" in df.columns:
        lines += ["", "## 按专业类别", "", md_table(df.groupby("major").size().reset_index(name="n"))]
    if "prior_tcm" in df.columns:
        lines += ["", "## 是否学过中医药课程", "", md_table(df.groupby("prior_tcm").size().reset_index(name="n"))]
    lines += ["", "> 相关/回归/中介分析请按研究问题另做，并报告效应量与置信区间。"]
    (outdir / "survey_report.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"完成：{outdir / 'survey_report.md'}")


def main() -> int:
    parser = argparse.ArgumentParser(description="挑战杯研究数据分析模板（无模拟数据）")
    parser.add_argument("--experiment", type=Path, help="前后测宽表 CSV")
    parser.add_argument("--survey", type=Path, help="横断面问卷 CSV")
    parser.add_argument("--out", type=Path, default=Path("challenge_cup/results"), help="输出目录")
    args = parser.parse_args()

    if not args.experiment and not args.survey:
        print("未提供数据。示例：")
        print("  python 04_数据分析方案.py --experiment challenge_cup/data/real/experiment.csv --out challenge_cup/results")
        return 0

    try:
        if args.experiment:
            run_experiment(args.experiment, args.out)
        if args.survey:
            run_survey(args.survey, args.out)
    except (FileNotFoundError, ValueError) as exc:
        print(f"错误：{exc}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
