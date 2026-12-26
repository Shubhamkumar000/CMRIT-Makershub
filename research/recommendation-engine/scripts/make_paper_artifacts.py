"""Generate the paper's result tables (LaTeX) and figures (PDF) from results/paper/*.json.

    python scripts/make_paper_artifacts.py

Writes paper/generated/*.tex and paper/figures/*.pdf. Every number in the results section of the
paper comes from these files; nothing is typed by hand.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "results" / "paper"
GEN = ROOT / "paper" / "generated"
FIG = ROOT / "paper" / "figures"
MODELS = ["M1", "M2", "M3", "M3+M4", "M5", "M6"]
MODEL_NAMES = {
    "M1": "M1 category quantiles",
    "M2": "M2 shallow tree",
    "M3": "M3 LightGBM",
    "M3+M4": "M3+M4 conformal",
    "M5": "M5 NGBoost",
    "M6": "M6 survival forest",
}
POLICY_NAMES = {
    "P1": "Severity-first",
    "P2": "Always relocate",
    "P3": "Capacity-first",
    "P4": "Point estimate",
    "P5": "Distributional",
    "P6": "Re-evaluated",
    "P7": "Oracle",
}


def load(name: str) -> dict:
    path = RES / name
    return json.loads(path.read_text()) if path.exists() else {}


def ci(v, digits: int = 2) -> str:
    if isinstance(v, str):
        return "n/a"
    return f"{_num(v[0], digits)} [{_num(v[1], digits)}, {_num(v[2], digits)}]"


def pt(v, digits: int = 2) -> str:
    return "n/a" if isinstance(v, str) else _num(v[0], digits)


def bold_best(cells: list[str], values: list[float], lower_is_better: bool = True) -> list[str]:
    finite = [(v, i) for i, v in enumerate(values) if v == v]
    if not finite:
        return cells
    best = min(finite)[1] if lower_is_better else max(finite)[1]
    return [f"\\textbf{{{c}}}" if i == best else c for i, c in enumerate(cells)]


# =========================================================================== Stage 1


def stage1_rows(rep: dict, horizon: str) -> list[str]:
    res = rep["results"]
    cols = {
        "pin": [res[m]["pinball_mean"] for m in MODELS],
        "mdae": [res[m]["median_abs_err"] for m in MODELS],
        "crps": [res[m]["crps"] for m in MODELS],
        "cov90": [res[m]["coverage_90"] for m in MODELS],
        "w90": [res[m]["width_90"] for m in MODELS],
        "bss": [res[m]["brier"][horizon]["skill"] for m in MODELS],
        "c": [res[m]["c_index"] for m in MODELS],
    }

    def val(v):
        return float("nan") if isinstance(v, str) else v[0]

    formatted = {
        "pin": bold_best([pt(v, 1) for v in cols["pin"]], [val(v) for v in cols["pin"]]),
        "mdae": bold_best([pt(v, 1) for v in cols["mdae"]], [val(v) for v in cols["mdae"]]),
        "crps": bold_best([pt(v, 1) for v in cols["crps"]], [val(v) for v in cols["crps"]]),
        "cov90": bold_best(
            [pt(v, 3) for v in cols["cov90"]], [abs(val(v) - 0.9) for v in cols["cov90"]]
        ),
        "w90": [pt(v, 0) for v in cols["w90"]],
        "bss": bold_best(
            [pt(v, 3) for v in cols["bss"]], [val(v) for v in cols["bss"]], lower_is_better=False
        ),
        "c": bold_best(
            [pt(v, 3) for v in cols["c"]], [val(v) for v in cols["c"]], lower_is_better=False
        ),
    }
    rows = []
    for i, m in enumerate(MODELS):
        rows.append(
            f"{MODEL_NAMES[m]} & {formatted['pin'][i]} & {formatted['mdae'][i]} & "
            f"{formatted['crps'][i]} & {formatted['cov90'][i]} & {formatted['w90'][i]} & "
            f"{formatted['bss'][i]} & {formatted['c'][i]} \\\\"
        )
    return rows


def stage1_table(compact: bool = False) -> str:
    d1, d2 = load("stage1_D1.json"), load("stage1_D2.json")
    lines = [
        "\\begin{table*}[!t]",
        "\\centering",
        (
            "\\caption{Stage-1 prediction on the newest 25\\% of each dataset. Pinball, MdAE, CRPS, Width\\,90 "
            "in hours; Cov.\\,90: coverage of the 90\\% interval; BSS: Brier skill score; C: concordance. "
            "Bold: best per column (coverage: closest to 0.90).}"
            if compact
            else (
                "\\caption{Stage-1 repair-time prediction on the held-out (newest 25\\%) test blocks. "
                "Pinball loss (mean over 19 quantile levels), median absolute error (MdAE) of the predictive "
                "median, CRPS and 90\\% interval width are in hours; Cov.\\ is empirical coverage of the nominal "
                "90\\% interval; BSS is the Brier skill score of $\\mathbb P(T\\le h)$ against the training "
                "base rate; C is Harrell's concordance. Best value per column in bold (coverage: closest to 0.90). "
                "95\\% bootstrap intervals are in Table~\\ref{tab:stage1ci}.}"
            )
        ),
        "\\label{tab:stage1}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{4pt}",
        "\\begin{tabular}{@{}lrrrrrrr@{}}",
        "\\toprule",
        "\\textbf{Model} & \\textbf{Pinball} & \\textbf{MdAE} & \\textbf{CRPS} & \\textbf{Cov.\\,90} "
        "& \\textbf{Width\\,90} & \\textbf{BSS} & \\textbf{C} \\\\",
        "\\midrule",
    ]
    for name, rep, horizon in (("D1", d1, "4"), ("D2", d2, "72")):
        if not rep:
            continue
        sp = rep["split"]
        lines.append(
            f"\\multicolumn{{8}}{{@{{}}l}}{{\\textit{{{name}: "
            + (
                "UCI IT incidents"
                if name == "D1"
                else "FMUCD unplanned work orders, universities U1/U9/U10"
            )
            + "; test $n="
            + f"{sp['test']['n']:,}".replace(",", "{,}")
            + f"$; BSS at $h={horizon}$\\,h}}}} \\\\"
        )
        lines.extend(stage1_rows(rep, horizon))
        lines.append("\\midrule" if name == "D1" and d2 else "")
    lines = [ln for ln in lines if ln != ""]
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table*}"]
    return "\n".join(lines) + "\n"


def stage1_ci_table() -> str:
    d1, d2 = load("stage1_D1.json"), load("stage1_D2.json")
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{95\\% percentile-bootstrap intervals over test tickets for the key Stage-1 "
        "metrics, and paired differences of M3+M4 against the non-ML baseline M1 "
        "(negative favours M3+M4).}",
        "\\label{tab:stage1ci}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{3pt}",
        "\\begin{tabular}{@{}llll@{}}",
        "\\toprule",
        "\\textbf{Data} & \\textbf{Quantity} & \\textbf{M1} & \\textbf{M3+M4} \\\\",
        "\\midrule",
    ]
    for name, rep, horizon in (("D1", d1, "4"), ("D2", d2, "72")):
        if not rep:
            continue
        r = rep["results"]
        lines += [
            f"{name} & Pinball (h) & {ci(r['M1']['pinball_mean'], 1)} & {ci(r['M3+M4']['pinball_mean'], 1)} \\\\",
            f" & Cov.\\,90 & {ci(r['M1']['coverage_90'], 3)} & {ci(r['M3+M4']['coverage_90'], 3)} \\\\",
            f" & BSS@{horizon}\\,h & {ci(r['M1']['brier'][horizon]['skill'], 3)} & "
            f"{ci(r['M3+M4']['brier'][horizon]['skill'], 3)} \\\\",
            f" & $\\Delta$Pinball & --- & {ci(rep['paired']['vs_M1']['M3+M4']['pinball_mean'], 1)} \\\\",
            f" & $\\Delta$CRPS & --- & {ci(rep['paired']['vs_M1']['M3+M4']['crps'], 1)} \\\\",
        ]
        if name == "D1" and d2:
            lines.append("\\midrule")
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


def calibration_table() -> str:
    """Raw vs conformal 90% coverage, calibration block vs test block."""
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{Effect of conformalized quantile regression (M4) on the nominal 90\\% interval: "
        "coverage on the calibration block (where M4 is fitted) and on the later test block.}",
        "\\label{tab:calib}",
        "\\scriptsize",
        "\\begin{tabular}{@{}lcccc@{}}",
        "\\toprule",
        " & \\multicolumn{2}{c}{\\textbf{Calibration block}} & \\multicolumn{2}{c}{\\textbf{Test block}} \\\\",
        "\\textbf{Data} & M3 & M3+M4 & M3 & M3+M4 \\\\",
        "\\midrule",
    ]
    for name in ("D1", "D2"):
        rep = load(f"stage1_{name}.json")
        if not rep:
            continue
        cal = rep["calibration_coverage_on_calibration_block"]["0.90"]
        r = rep["results"]
        lines.append(
            f"{name} & {cal['raw']:.3f} & {cal['calibrated']:.3f} & "
            f"{r['M3']['coverage_90'][0]:.3f} & {r['M3+M4']['coverage_90'][0]:.3f} \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


def censoring_table() -> str:
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{Administrative censoring at the training cut-off. CC = complete-case training "
        "(still-open tickets dropped); ``full'' models use future durations unavailable in practice. "
        "Optimism is mean predicted minus observed $\\mathbb P(T\\le h)$ on the test block.}",
        "\\label{tab:censoring}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{3pt}",
        "\\begin{tabular}{@{}lrrrr@{}}",
        "\\toprule",
        "\\textbf{Model} & \\textbf{Cov.\\,90} & \\textbf{C} & \\textbf{Opt.@24h} & \\textbf{Opt.@72h} \\\\",
        "\\midrule",
    ]
    for name in ("D1", "D2"):
        rep = load(f"censoring_{name}.json")
        if not rep:
            continue
        share = rep["censoring"]["censored_share"] * 100
        lines.append(
            f"\\multicolumn{{5}}{{@{{}}l}}{{\\textit{{{name}: {share:.1f}\\% of training tickets censored}}}} \\\\"
        )
        for model, r in rep["results"].items():
            label = model.replace("(drops open tickets)", "").replace("(oracle labels)", "").strip()
            lines.append(
                f"{label} & {r['coverage_90'][0]:.3f} & {r['c_index'][0]:.3f} & "
                f"{_signed(r['readiness']['24']['optimism'][0], 3)} & "
                f"{_signed(r['readiness']['72']['optimism'][0], 3)} \\\\"
            )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


# =========================================================================== simulation


def policy_table(sim: dict, source: str = "D2", scenario: str = "base") -> str:
    res = next(
        r for r in sim["scenarios"] if r["source"] == source and r["scenario"]["name"] == scenario
    )
    s = res["summary"]
    lines = [
        "\\begin{table*}[!t]",
        "\\centering",
        f"\\caption{{Policy comparison in the base scenario ({source} fault tickets; "
        f"{res['replications']} replications $\\times$ {res['episodes_per_replication']} paired episodes). "
        "Cost is realised disruption cost (prototype units, mean with 95\\% CI over replications); rates are "
        "per episode; attendee-minutes are per episode; gap closure uses P1 as the baseline "
        "(Eq.~\\eqref{eq:gap}). Lower is better except gap closure.}",
        "\\label{tab:policies_results}",
        "\\scriptsize",
        "\\begin{tabular}{@{}llrrrrrrr@{}}",
        "\\toprule",
        "\\textbf{ID} & \\textbf{Policy} & \\textbf{Cost [95\\% CI]} & \\textbf{Cancel.} & "
        "\\textbf{Emerg.} & \\textbf{Unnec.\\ reloc.} & \\textbf{Resched.} & \\textbf{Att.-min} & "
        "\\textbf{Gap closure} \\\\",
        "\\midrule",
    ]
    for p, name in POLICY_NAMES.items():
        r = s["policies"][p]
        c = r["cost_ci"]
        gap = s["oracle_gap_closure_vs_P1"][p]
        lines.append(
            f"{p} & {name} & {r['mean_cost']:.2f} [{c['lo']:.2f}, {c['hi']:.2f}] & "
            f"{r['cancelled'] * 100:.1f}\\% & {r['emergency'] * 100:.1f}\\% & "
            f"{r['unnecessary_relocation'] * 100:.1f}\\% & {r['rescheduled'] * 100:.1f}\\% & "
            f"{r['attendee_minutes']:.0f} & {gap:.1f}\\% \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table*}"]
    return "\n".join(lines) + "\n"


def contrast_table(sim: dict, source: str = "D2") -> str:
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{Paired cost differences $\\bar\\Delta_{B-A}=\\bar C_B-\\bar C_A$ in the base scenario "
        "(negative favours $B$), with 95\\% CIs over common-random-number replications and Holm-adjusted "
        "$p$-values for the four pre-specified confirmatory contrasts.}",
        "\\label{tab:contrasts}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{3pt}",
        "\\begin{tabular}{@{}llrr@{}}",
        "\\toprule",
        "\\textbf{Contrast} & \\textbf{Isolates} & \\textbf{$\\bar\\Delta$ [95\\% CI]} & \\textbf{$p_{\\mathrm{Holm}}$} \\\\",
        "\\midrule",
    ]
    res = next(
        r for r in sim["scenarios"] if r["source"] == source and r["scenario"]["name"] == "base"
    )
    meaning = {
        "P5-P4": "distributional prediction",
        "P6-P5": "re-evaluation",
        "P6-P1": "vs.\\ severity rule",
        "P6-P2": "vs.\\ always relocate",
        "P7-P6": "remaining headroom",
    }
    for key, label in meaning.items():
        c = res["summary"]["contrasts"][key]
        p = c.get("p_holm")
        p_txt = "---" if p is None else ("$<$0.001" if p < 0.001 else f"{p:.3f}")
        lines.append(
            f"{key.replace('-', '$-$')} & {label} & {_signed(c['mean'], 3)} "
            f"[{_signed(c['lo'], 3)}, {_signed(c['hi'], 3)}] & {p_txt} \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


def scenario_table(sim: dict, source: str = "D2") -> str:
    lines = [
        "\\begin{table*}[!t]",
        "\\centering",
        "\\caption{Operating conditions (one factor varied at a time from the base scenario). Mean realised "
        "cost per episode for each policy, the paired difference P6$-$P5 (value of re-evaluation) and "
        "P5$-$P4 (value of the distribution), and P6's oracle-gap closure versus P1. "
        "$^{*}$95\\% CI excludes zero.}",
        "\\label{tab:scenarios_results}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{3.5pt}",
        "\\begin{tabular}{@{}lrrrrrrrrrr@{}}",
        "\\toprule",
        "\\textbf{Scenario} & \\textbf{P1} & \\textbf{P2} & \\textbf{P3} & \\textbf{P4} & \\textbf{P5} & "
        "\\textbf{P6} & \\textbf{P7} & \\textbf{P6$-$P5} & \\textbf{P5$-$P4} & \\textbf{Gap$_{\\mathrm{P6}}$} \\\\",
        "\\midrule",
    ]
    for r in sim["scenarios"]:
        if r["source"] != source:
            continue
        s = r["summary"]
        costs = [s["policies"][p]["mean_cost"] for p in POLICY_NAMES]
        best_deployable = min(costs[:6])
        cells = [
            f"\\textbf{{{c:.2f}}}" if (i < 6 and c == best_deployable) else f"{c:.2f}"
            for i, c in enumerate(costs)
        ]

        def diff(key, s=s):
            c = s["contrasts"][key]
            star = "^{*}" if (c["lo"] > 0 or c["hi"] < 0) else ""
            return _signed(c["mean"], 3)[:-1] + star + "$"

        name = r["scenario"]["name"].replace("_", " ").replace("=", " = ")
        gap = s["oracle_gap_closure_vs_P1"]["P6"]
        lines.append(
            f"{name} & "
            + " & ".join(cells)
            + f" & {diff('P6-P5')} & {diff('P5-P4')} & {gap:.0f}\\% \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table*}"]
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------- compact tables (6-page paper)

SHORT_POLICY = {
    "P1": "P1 Severity",
    "P2": "P2 Relocate",
    "P3": "P3 Capacity",
    "P4": "P4 Point",
    "P5": "P5 Distrib.",
    "P6": "P6 Re-eval.",
    "P7": "P7 Oracle",
}
SHORT_SCENARIO = {
    "base": "Base",
    "demand=low": "Demand low",
    "demand=high": "Demand high",
    "slack=short": "Slack short",
    "slack=long": "Slack long",
    "rooms=abundant": "Rooms abundant",
    "rooms=scarce": "Rooms scarce",
    "dispersion=low": "Dispersion low",
    "dispersion=high": "Dispersion high",
    "tech_load=overloaded": r"Tech.\ overload",
    "failure_cost=0.5": r"Fail.\ cost $\times$0.5",
    "failure_cost=2.0": r"Fail.\ cost $\times$2",
    "recheck=coarse": r"Re-check 24\,h",
    "recheck=frequent": r"Re-check 2\,h",
}


def _base(sim: dict, source: str) -> dict:
    return next(
        r for r in sim["scenarios"] if r["source"] == source and r["scenario"]["name"] == "base"
    )


def policy_table_compact(sim: dict) -> str:
    res = _base(sim, "D2")
    s = res["summary"]
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        f"\\caption{{Base-scenario policy outcomes (D2, {res['replications']} $\\times$ "
        f"{res['episodes_per_replication']} paired episodes): mean cost, rates (\\%), attendee-minutes, "
        "gap closure vs.\\ P1~\\eqref{eq:gap}.}",
        "\\label{tab:policies_results}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{3pt}",
        "\\begin{tabular}{@{}lrrrrrr@{}}",
        "\\toprule",
        "\\textbf{Policy} & \\textbf{Cost} & \\textbf{Cancel.} & \\textbf{Emerg.} & "
        "\\textbf{Unnec.} & \\textbf{Att.-min} & \\textbf{Gap} \\\\",
        "\\midrule",
    ]
    for p, name in SHORT_POLICY.items():
        r = s["policies"][p]
        gap = s["oracle_gap_closure_vs_P1"][p]
        lines.append(
            f"{name} & {r['mean_cost']:.2f} & {r['cancelled'] * 100:.1f} & {r['emergency'] * 100:.1f} & "
            f"{r['unnecessary_relocation'] * 100:.1f} & {r['attendee_minutes']:.0f} & {gap:.1f} \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


def contrast_table_compact(sim: dict) -> str:
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{Paired cost differences $\\bar\\Delta_{B-A}$ (negative favours $B$), 95\\% CIs, and "
        "Holm-adjusted $p$-values; D1: hour-scale run.}",
        "\\label{tab:contrasts}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{4pt}",
        "\\begin{tabular}{@{}llrr@{}}",
        "\\toprule",
        "\\textbf{Contrast} & \\textbf{Isolates} & \\textbf{$\\bar\\Delta$ [95\\% CI]} & "
        "\\textbf{$p_{\\mathrm{Holm}}$} \\\\",
        "\\midrule",
    ]
    meaning = {
        "P5-P4": "distribution",
        "P6-P5": "re-evaluation",
        "P6-P1": "vs.\\ severity rule",
        "P6-P2": "vs.\\ always relocate",
    }
    for source in ("D2", "D1"):
        res = _base(sim, source)
        lines.append(f"\\multicolumn{{4}}{{@{{}}l}}{{\\textit{{{source} fault tickets}}}} \\\\")
        for key, label in meaning.items():
            c = res["summary"]["contrasts"][key]
            p = c.get("p_holm")
            p_txt = "---" if p is None else ("$<$0.001" if p < 0.001 else f"{p:.3f}")
            lines.append(
                f"{key.replace('-', '$-$')} & {label} & {_signed(c['mean'], 3)} "
                f"[{_signed(c['lo'], 3)}, {_signed(c['hi'], 3)}] & {p_txt} \\\\"
            )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


def scenario_table_compact(sim: dict) -> str:
    lines = [
        "\\begin{table}[!t]",
        "\\centering",
        "\\caption{Operating conditions (D2 tickets; one factor varied at a time). Mean realized cost "
        "per episode and paired differences; P1 and P3, never the cheapest, are omitted. "
        "$^{*}$95\\% CI excludes zero; bold: lowest deployable cost.}",
        "\\label{tab:scenarios_results}",
        "\\scriptsize",
        "\\setlength{\\tabcolsep}{2.4pt}",
        "\\begin{tabular}{@{}lrrrrrrr@{}}",
        "\\toprule",
        "\\textbf{Condition} & \\textbf{P2} & \\textbf{P4} & \\textbf{P5} & \\textbf{P6} & "
        "\\textbf{P7} & \\textbf{P5$-$P4} & \\textbf{P6$-$P5} \\\\",
        "\\midrule",
    ]
    for r in sim["scenarios"]:
        if r["source"] != "D2":
            continue
        s = r["summary"]
        costs = {p: s["policies"][p]["mean_cost"] for p in ("P2", "P4", "P5", "P6", "P7")}
        best = min(v for k, v in costs.items() if k != "P7")
        cells = [
            f"\\textbf{{{v:.2f}}}" if (k != "P7" and v == best) else f"{v:.2f}"
            for k, v in costs.items()
        ]

        def diff(key, s=s, digits=3):
            c = s["contrasts"][key]
            star = "^{*}" if (c["lo"] > 0 or c["hi"] < 0) else ""
            return _signed(c["mean"], digits)[:-1] + star + "$"

        name = SHORT_SCENARIO[r["scenario"]["name"]]
        lines.append(
            f"{name} & "
            + " & ".join(cells)
            + f" & {diff('P5-P4', digits=2)} & {diff('P6-P5')} \\\\"
        )
    lines += ["\\bottomrule", "\\end{tabular}", "\\end{table}"]
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------- column-width figures (6-page paper)


def _style_axes(ax) -> None:
    ax.grid(True, color="#e4e3df", lw=0.5)
    ax.tick_params(labelsize=7, length=2)
    for sp in ax.spines.values():
        sp.set_visible(False)


def reliability_figure_column() -> None:
    """Reliability of P(T <= h) for M1, M3, M3+M4, M5; one column wide, marker shapes for grayscale."""
    import numpy as np

    series = {
        "M1": ("#2a78d6", "o"),
        "M3": ("#eb6834", "s"),
        "M3+M4": ("#1baf7a", "^"),
        "M5": ("#4a3aa7", "D"),
    }
    fig, axes = plt.subplots(1, 2, figsize=(3.5, 1.85), sharey=True)
    for ax, (name, h) in zip(axes, (("D1", "4"), ("D2", "72")), strict=True):
        z = np.load(RES / f"stage1_{name}_scores.npz")
        outcome = (z["y_test"] <= float(h)).astype(float)
        ax.plot([0, 1], [0, 1], ls="--", color="#8a8984", lw=0.8)
        for m, (col, mk) in series.items():
            prob = z[f"{m}__prob_{h}"]
            idx = np.clip(np.digitize(prob, np.linspace(0, 1, 11)[1:-1]), 0, 9)
            xs = [prob[idx == b].mean() for b in range(10) if (idx == b).sum() >= 30]
            ys = [outcome[idx == b].mean() for b in range(10) if (idx == b).sum() >= 30]
            ax.plot(xs, ys, marker=mk, ms=3, lw=1.1, color=col, label=m)
        ax.set_title(f"{name}: $P(T\\leq{h}$ h$)$", fontsize=7.5, loc="left", pad=3)
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
        ax.set_xticks([0, 0.5, 1])
        ax.set_yticks([0, 0.5, 1])
        ax.set_xlabel("Predicted", fontsize=7)
        _style_axes(ax)
    axes[0].set_ylabel("Observed", fontsize=7)
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(
        handles,
        labels,
        fontsize=6.3,
        frameon=False,
        ncol=4,
        loc="upper center",
        bbox_to_anchor=(0.55, 1.0),
        handlelength=1.6,
        columnspacing=1.0,
    )
    fig.tight_layout(rect=(0, 0, 1, 0.9), w_pad=0.6)
    fig.savefig(FIG / "reliability_col.pdf")
    plt.close(fig)


def scenario_figure_column(sim: dict) -> None:
    """Excess realized cost over the oracle by operating condition (horizontal dot plot)."""
    scen = [r for r in sim["scenarios"] if r["source"] == "D2"]
    names = [
        SHORT_SCENARIO[r["scenario"]["name"]]
        .replace("\\ ", " ")
        .replace("$\\times$", "\u00d7")
        .replace("\\,", " ")
        for r in scen
    ]
    series = {
        "P2": ("#e87ba4", "v", "P2 relocate"),
        "P4": ("#2a78d6", "s", "P4 point"),
        "P5": ("#eb6834", "o", "P5 distrib."),
        "P6": ("#1baf7a", "^", "P6 re-eval."),
    }
    fig, ax = plt.subplots(figsize=(3.5, 2.3))
    ys = list(range(len(scen)))[::-1]
    for j, (p, (col, mk, label)) in enumerate(series.items()):
        xs = [
            r["summary"]["policies"][p]["mean_cost"] - r["summary"]["policies"]["P7"]["mean_cost"]
            for r in scen
        ]
        ax.plot(
            xs,
            [y + (1.5 - j) * 0.16 for y in ys],
            ls="none",
            marker=mk,
            ms=3.2,
            color=col,
            label=label,
        )
    ax.set_yticks(ys)
    ax.set_yticklabels(names, fontsize=6.5)
    ax.set_xlim(left=0)
    ax.set_xlabel("Excess realized cost over oracle P7", fontsize=7)
    _style_axes(ax)
    ax.grid(False, axis="y")
    ax.legend(
        fontsize=6.3,
        frameon=False,
        ncol=4,
        loc="lower center",
        bbox_to_anchor=(0.35, 1.0),
        handlelength=1.0,
        columnspacing=1.0,
    )
    fig.tight_layout()
    fig.savefig(FIG / "scenarios_col.pdf")
    plt.close(fig)


STAGE1_SERIES = {
    "M1": ("#2a78d6", "o", "M1"),
    "M2": ("#e87ba4", "v", "M2"),
    "M3+M4": ("#1baf7a", "^", "M3+M4"),
    "M5": ("#4a3aa7", "D", "M5"),
    "M6": ("#eb6834", "s", "M6"),
}


def stage1_figure_column() -> None:
    """Model comparison: Brier skill vs horizon (top) and reliability (bottom), D1 and D2."""
    import numpy as np

    fig, axes = plt.subplots(2, 2, figsize=(3.5, 2.95))
    for col, (name, h) in enumerate((("D1", "4"), ("D2", "72"))):
        rep = load(f"stage1_{name}.json")
        ax = axes[0, col]
        hs = list(rep["results"]["M1"]["brier"])
        ax.axhline(0, color="#8a8984", lw=0.8, ls="--")
        for m, (c, mk, label) in STAGE1_SERIES.items():
            ys = [rep["results"][m]["brier"][k]["skill"][0] for k in hs]
            ax.plot(range(len(hs)), ys, marker=mk, ms=3, lw=1.1, color=c, label=label)
        ax.set_xticks(range(len(hs)))
        ax.set_xticklabels(hs)
        ax.set_xlabel("Horizon $h$ (hours)", fontsize=7)
        ax.set_title(f"({'ab'[col]}) {name}: Brier skill", fontsize=7.5, loc="left", pad=3)
        _style_axes(ax)

        ax = axes[1, col]
        z = np.load(RES / f"stage1_{name}_scores.npz")
        outcome = (z["y_test"] <= float(h)).astype(float)
        ax.plot([0, 1], [0, 1], ls="--", color="#8a8984", lw=0.8)
        for m, (c, mk, _label) in STAGE1_SERIES.items():
            prob = z[f"{m}__prob_{h}"]
            idx = np.clip(np.digitize(prob, np.linspace(0, 1, 11)[1:-1]), 0, 9)
            xs = [prob[idx == b].mean() for b in range(10) if (idx == b).sum() >= 30]
            ys = [outcome[idx == b].mean() for b in range(10) if (idx == b).sum() >= 30]
            ax.plot(xs, ys, marker=mk, ms=3, lw=1.1, color=c)
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
        ax.set_xticks([0, 0.5, 1])
        ax.set_yticks([0, 0.5, 1])
        ax.set_xlabel("Predicted readiness", fontsize=7)
        ax.set_title(
            f"({'cd'[col]}) {name}: reliability, $h={h}$ h", fontsize=7.5, loc="left", pad=3
        )
        _style_axes(ax)
    axes[0, 0].set_ylabel("BSS", fontsize=7)
    axes[1, 0].set_ylabel("Observed", fontsize=7)
    handles, labels = axes[0, 0].get_legend_handles_labels()
    fig.legend(
        handles,
        labels,
        fontsize=6.3,
        frameon=False,
        ncol=5,
        loc="upper center",
        bbox_to_anchor=(0.53, 1.0),
        handlelength=1.6,
        columnspacing=0.9,
    )
    fig.tight_layout(rect=(0, 0, 1, 0.95), w_pad=0.6, h_pad=0.6)
    fig.savefig(FIG / "stage1_compare_col.pdf")
    plt.close(fig)


def policy_figure_column(sim: dict) -> None:
    """Mean realized cost with 95% CI per policy, base scenario, D2 (day scale) and D1 (hour scale)."""
    groups = {
        "P1": "#b7b6b1",
        "P2": "#b7b6b1",
        "P3": "#b7b6b1",
        "P4": "#b7b6b1",
        "P5": "#1baf7a",
        "P6": "#1baf7a",
        "P7": "#ffffff",
    }
    fig, axes = plt.subplots(1, 2, figsize=(3.5, 1.75), sharey=True)
    for ax, (source, title) in zip(
        axes,
        (("D2", "(a) D2, day scale"), ("D1", "(b) D1, hour scale")),
        strict=True,
    ):
        pol = _base(sim, source)["summary"]["policies"]
        cap = max(pol[p]["cost_ci"]["hi"] for p in groups if p != "P1") * 1.3
        ys = list(range(len(groups)))[::-1]
        for y, (p, c) in zip(ys, groups.items(), strict=True):
            r = pol[p]
            mean, lo, hi = r["mean_cost"], r["cost_ci"]["lo"], r["cost_ci"]["hi"]
            if mean > cap:
                ax.barh(y, cap, height=0.62, color=c, edgecolor="#55544f", lw=0.5, hatch="///")
                ax.text(
                    cap * 0.97,
                    y,
                    f"{mean:.1f} (off scale)",
                    va="center",
                    ha="right",
                    fontsize=6.0,
                    bbox={"facecolor": "white", "edgecolor": "none", "pad": 0.6},
                )
                continue
            ax.barh(y, mean, height=0.62, color=c, edgecolor="#55544f", lw=0.5)
            ax.errorbar(
                mean,
                y,
                xerr=[[mean - lo], [hi - mean]],
                fmt="none",
                ecolor="#2b2a27",
                lw=0.7,
                capsize=1.5,
            )
            ax.text(hi + cap * 0.02, y, f"{mean:.2f}", va="center", fontsize=6.0)
        ax.set_xlim(0, cap)
        ax.set_yticks(ys)
        ax.set_yticklabels([SHORT_POLICY[p] for p in groups], fontsize=6.5)
        ax.set_xlabel("Mean realized cost", fontsize=7)
        ax.set_title(title, fontsize=7.5, loc="left", pad=3)
        _style_axes(ax)
        ax.grid(False, axis="y")
    fig.tight_layout(w_pad=0.6)
    fig.savefig(FIG / "policy_compare_col.pdf")
    plt.close(fig)


def classifier_sentence() -> str:
    rep = load("classifier_D2.json")
    if not rep:
        return ""
    r = rep["results"]
    return (
        f"% generated: M7 on D2 text\n"
        f"\\newcommand{{\\McAcc}}{{{r['accuracy_ci'][0]:.3f}}}\n"
        f"\\newcommand{{\\McAccLo}}{{{r['accuracy_ci'][1]:.3f}}}\n"
        f"\\newcommand{{\\McAccHi}}{{{r['accuracy_ci'][2]:.3f}}}\n"
        f"\\newcommand{{\\McFone}}{{{r['macro_f1']:.3f}}}\n"
        f"\\newcommand{{\\McMajority}}{{{r['majority_class_accuracy']:.3f}}}\n"
        f"\\newcommand{{\\McShare}}{{{r['share_above_threshold'] * 100:.1f}}}\n"
        f"\\newcommand{{\\McAccAbove}}{{{r['accuracy_above_threshold']:.3f}}}\n"
        f"\\newcommand{{\\McAccBelow}}{{{r['accuracy_below_threshold']:.3f}}}\n"
        f"\\newcommand{{\\McTrain}}{{{rep['n_train']:,}}}\n".replace(",", "{,}").replace(
            "{{,}}", "{,}"
        )
        + f"\\newcommand{{\\McTest}}{{{rep['n_test']:,}}}\n".replace(",", "{,}")
        + f"\\newcommand{{\\McClasses}}{{{len(rep['labels'])}}}\n"
    )


# =========================================================================== figures


def reliability_figure() -> None:
    """Reliability of P(T <= h) for M1, M3, M3+M4 on both datasets (binned)."""
    import numpy as np

    fig, axes = plt.subplots(1, 2, figsize=(7.0, 3.0), sharey=True)
    colours = {"M1": "#2a78d6", "M3": "#eb6834", "M3+M4": "#1baf7a", "M5": "#4a3aa7"}
    for ax, (name, h) in zip(axes, (("D1", "4"), ("D2", "72")), strict=True):
        path = RES / f"stage1_{name}_scores.npz"
        if not path.exists():
            continue
        z = np.load(path)
        y = z["y_test"]
        outcome = (y <= float(h)).astype(float)
        ax.plot([0, 1], [0, 1], ls="--", color="#8a8984", lw=1, label="Perfect calibration")
        for m, col in colours.items():
            p = z[f"{m}__prob_{h}"]
            bins = np.linspace(0, 1, 11)
            idx = np.clip(np.digitize(p, bins[1:-1]), 0, 9)
            xs, ys = [], []
            for b in range(10):
                mask = idx == b
                if mask.sum() >= 30:
                    xs.append(p[mask].mean())
                    ys.append(outcome[mask].mean())
            ax.plot(xs, ys, marker="o", ms=3.5, lw=1.6, color=col, label=MODEL_NAMES[m])
        ax.set_title(f"{name}: $P(T\\leq {h}\\,$h$)$", fontsize=9, loc="left")
        ax.set_xlabel("Mean predicted probability", fontsize=8)
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
        ax.grid(True, color="#e4e3df", lw=0.6)
        ax.tick_params(labelsize=7)
        for sp in ax.spines.values():
            sp.set_visible(False)
    axes[0].set_ylabel("Observed frequency", fontsize=8)
    handles, labels = axes[0].get_legend_handles_labels()
    if handles:
        axes[0].legend(handles, labels, fontsize=6.5, frameon=False, loc="upper left")
    fig.tight_layout()
    FIG.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIG / "reliability.pdf")
    plt.close(fig)


def policy_figure(sim: dict, source: str = "D2") -> None:
    """Excess realised cost over the oracle P7 for P2-P6 across scenarios (P1 is off-scale; see table)."""
    scen = [r for r in sim["scenarios"] if r["source"] == source]
    names = [r["scenario"]["name"].replace("_", " ") for r in scen]
    fig, ax = plt.subplots(figsize=(7.0, 3.1))
    colours = {"P2": "#e87ba4", "P3": "#eda100", "P4": "#2a78d6", "P5": "#eb6834", "P6": "#1baf7a"}
    for j, p in enumerate(colours):
        ys = [
            r["summary"]["policies"][p]["mean_cost"] - r["summary"]["policies"]["P7"]["mean_cost"]
            for r in scen
        ]
        xs = [i + (j - 2) * 0.13 for i in range(len(scen))]
        ax.plot(
            xs, ys, ls="none", marker="o", ms=3.8, color=colours[p], label=f"{p} {POLICY_NAMES[p]}"
        )
    ax.set_xticks(range(len(scen)))
    ax.set_xticklabels(names, rotation=40, ha="right", fontsize=6.5)
    ax.set_ylabel("Excess cost over oracle P7", fontsize=8)
    ax.set_ylim(bottom=0)
    ax.tick_params(axis="y", labelsize=7)
    ax.grid(True, axis="y", color="#e4e3df", lw=0.6)
    for sp in ax.spines.values():
        sp.set_visible(False)
    ax.legend(fontsize=6.5, frameon=False, ncol=5, loc="upper center", bbox_to_anchor=(0.5, 1.12))
    fig.tight_layout()
    fig.savefig(FIG / "policy_scenarios.pdf")
    plt.close(fig)


# =========================================================================== prose macros


def _num(x: float, digits: int) -> str:
    """Formatted number; negatives get a true minus sign that works in text and math mode."""
    text = f"{x:.{digits}f}"
    if text.startswith("-") and float(text) != 0:
        return f"\\ensuremath{{-{text[1:]}}}"
    return text.lstrip("-") if float(text) == 0 else text


def _signed(x: float, digits: int) -> str:
    text = f"{x:+.{digits}f}"
    if float(text) == 0:
        return f"${text[1:]}$"
    return f"${text[0] if text[0] == '+' else '-'}{text[1:]}$"


def _int(x: int) -> str:
    return f"{x:,}".replace(",", "{,}")


def results_macros() -> str:
    """Every number quoted in the prose, as \newcommand macros (no hand transcription)."""
    out: dict[str, str] = {}
    for tag, name, horizon in (("One", "D1", "4"), ("Two", "D2", "72")):
        rep = load(f"stage1_{name}.json")
        if not rep:
            continue
        sp, r, notes = rep["split"], rep["results"], rep["notes"]
        out[f"D{tag}Kept"] = _int(notes["kept"])
        for block in ("train", "calibration", "test"):
            key = {"train": "Train", "calibration": "Cal", "test": "Test"}[block]
            out[f"D{tag}{key}N"] = _int(sp[block]["n"])
            out[f"D{tag}{key}Median"] = _num(sp[block]["median_hours"], 1)
        out[f"D{tag}TrainFrom"] = sp["train"]["from"][:10]
        out[f"D{tag}TestTo"] = sp["test"]["to"][:10]
        for m, mk in (
            ("M1", "MOne"),
            ("M2", "MTwo"),
            ("M3", "MThree"),
            ("M3+M4", "MFour"),
            ("M5", "MFive"),
            ("M6", "MSix"),
        ):
            x = r[m]
            out[f"D{tag}{mk}Pin"] = _num(x["pinball_mean"][0], 1)
            out[f"D{tag}{mk}MdAE"] = _num(x["median_abs_err"][0], 1)
            out[f"D{tag}{mk}Cov"] = _num(x["coverage_90"][0], 3)
            out[f"D{tag}{mk}Width"] = _num(x["width_90"][0], 0)
            out[f"D{tag}{mk}BSS"] = _num(x["brier"][horizon]["skill"][0], 3)
            out[f"D{tag}{mk}C"] = _num(x["c_index"][0], 3)
            if not isinstance(x["crps"], str):
                out[f"D{tag}{mk}CRPS"] = _num(x["crps"][0], 1)
        cal = rep["calibration_coverage_on_calibration_block"]["0.90"]
        out[f"D{tag}CalRaw"] = _num(cal["raw"], 3)
        out[f"D{tag}CalAdj"] = _num(cal["calibrated"], 3)
        out[f"D{tag}BaseRate"] = _num(r["M1"]["brier"][horizon]["base_rate_train"], 3)
        out[f"D{tag}EventRate"] = _num(r["M1"]["brier"][horizon]["event_rate_test"], 3)
        d = rep["paired"]["vs_M1"]["M3+M4"]["pinball_mean"]
        out[f"D{tag}DeltaPin"] = _num(d[0], 1)
        out[f"D{tag}DeltaPinLo"] = _num(d[1], 1)
        out[f"D{tag}DeltaPinHi"] = _num(d[2], 1)
        if name == "D2":
            out["DTwoUpm"] = _int(notes["upm_in_selected_universities"])
            out["DTwoStale"] = _int(notes["dropped_stale_over_365_days"])
            out["DTwoAll"] = _int(notes["work_orders_all_universities"])
            for u, v in notes["per_university"].items():
                out[
                    f"DTwo{u.replace('U', 'Uni').replace('1', 'One').replace('0', 'Zero').replace('9', 'Nine')}Median"
                ] = _num(v["median_hours"], 0)
        else:
            out["DOneDropped"] = _int(
                notes["dropped_missing_resolution_or_open"] + notes["dropped_nonpositive_duration"]
            )
            out.update(d1_mape_macros())
    for tag, name in (("One", "D1"), ("Two", "D2")):
        rep = load(f"censoring_{name}.json")
        if not rep:
            continue
        out[f"Cens{tag}Share"] = _num(rep["censoring"]["censored_share"] * 100, 1)
        res = rep["results"]
        cc = res["M3-CC (drops open tickets)"]
        full = res["M3-full (oracle labels)"]
        out[f"Cens{tag}CCCov"] = _num(cc["coverage_90"][0], 3)
        out[f"Cens{tag}FullCov"] = _num(full["coverage_90"][0], 3)
        out[f"Cens{tag}CCOptTwentyFour"] = _num(cc["readiness"]["24"]["optimism"][0] * 100, 1)
        out[f"Cens{tag}CCOptSeventyTwo"] = _num(cc["readiness"]["72"]["optimism"][0] * 100, 1)
        out[f"Cens{tag}FullOptSeventyTwo"] = _num(full["readiness"]["72"]["optimism"][0] * 100, 1)
        out[f"Cens{tag}RSFCov"] = _num(res["M6 (censoring-aware)"]["coverage_90"][0], 3)
        out[f"Cens{tag}RSFFullCov"] = _num(res["M6-full (oracle labels)"]["coverage_90"][0], 3)
        out[f"Cens{tag}RSFOpt"] = _num(
            res["M6 (censoring-aware)"]["readiness"]["72"]["optimism"][0] * 100, 1
        )
        out[f"Cens{tag}RSFFullOpt"] = _num(
            res["M6-full (oracle labels)"]["readiness"]["72"]["optimism"][0] * 100, 1
        )
    sim = load("simulation.json")
    if sim:
        out.update(simulation_macros(sim))
    assert len(out) == len(set(out)), "duplicate macro names"
    lines = ["% generated by scripts/make_paper_artifacts.py -- do not edit"]
    lines += [f"\\newcommand{{\\{k}}}{{{v}}}" for k, v in out.items()]
    return "\n".join(lines) + "\n"


def d1_mape_macros() -> dict[str, str]:
    """Median-based MAPE on D1, only to show why MAPE-based literature figures are not comparable."""
    import numpy as np

    qpath, spath = RES / "stage1_D1_test_quantiles.npz", RES / "stage1_D1_scores.npz"
    if not (qpath.exists() and spath.exists()):
        return {}
    q, y = np.load(qpath), np.load(spath)["y_test"]
    mid = int(np.argmin(np.abs(q["levels"] - 0.5)))
    out = {"DOneUnderHourPct": _num((y < 1).mean() * 100, 0)}
    for key, tag in (("M1", "MOne"), ("M3_M4", "MFour")):
        ape = np.abs(q[key][:, mid] - y) / y
        out[f"DOne{tag}Mape"] = _int(round(ape.mean() * 100))
        out[f"DOne{tag}MdApe"] = _num(np.median(ape) * 100, 0)
    return out


def simulation_macros(sim: dict) -> dict[str, str]:
    out: dict[str, str] = {}
    out["SimReps"] = str(sim["design"]["replications"])
    out["SimEps"] = str(sim["design"]["episodes_per_replication"])
    names = {
        "P1": "One",
        "P2": "Two",
        "P3": "Three",
        "P4": "Four",
        "P5": "Five",
        "P6": "Six",
        "P7": "Seven",
    }
    for r in sim["scenarios"]:
        src = "Sim" if r["source"] == "D2" else "SimDOne"
        if r["scenario"]["name"] != "base":
            continue
        s = r["summary"]
        out[f"{src}ReadyShare"] = _num(r["share_repaired_before_booking"] * 100, 1)
        p2 = s["policies"]["P2"]["mean_cost"]
        out[f"{src}SixVsTwoPct"] = _num((p2 - s["policies"]["P6"]["mean_cost"]) / p2 * 100, 1)
        if r.get("realised_emergency_success_rate_P1") is not None:
            out[f"{src}EmergSuccess"] = _num(r["realised_emergency_success_rate_P1"] * 100, 0)
        out[f"{src}Pool"] = _int(r["pool_size"])
        for p, w in names.items():
            pol = s["policies"][p]
            out[f"{src}P{w}Cost"] = _num(pol["mean_cost"], 2)
            out[f"{src}P{w}Cancel"] = _num(pol["cancelled"] * 100, 1)
            out[f"{src}P{w}Unnec"] = _num(pol["unnecessary_relocation"] * 100, 1)
            out[f"{src}P{w}Gap"] = _num(s["oracle_gap_closure_vs_P1"][p], 1)
            c2, c7 = s["policies"]["P2"]["mean_cost"], s["policies"]["P7"]["mean_cost"]
            out[f"{src}P{w}GapTwo"] = _num((c2 - pol["mean_cost"]) / (c2 - c7) * 100, 1)
            out[f"{src}P{w}Resched"] = _num(pol["rescheduled"] * 100, 1)
            out[f"{src}P{w}Degraded"] = _num(pol["degraded_used"] * 100, 1)
            out[f"{src}P{w}AttMin"] = _num(pol["attendee_minutes"], 0)
        for key, label in (
            ("P5-P4", "FiveFour"),
            ("P6-P5", "SixFive"),
            ("P6-P1", "SixOne"),
            ("P6-P2", "SixTwo"),
            ("P7-P6", "SevenSix"),
        ):
            c = s["contrasts"][key]
            out[f"{src}D{label}"] = _num(c["mean"], 2)
            out[f"{src}D{label}Lo"] = _num(c["lo"], 2)
            out[f"{src}D{label}Hi"] = _num(c["hi"], 2)
            if "p_holm" in c:
                ph = c["p_holm"]
                out[f"{src}D{label}P"] = "\\ensuremath{<}0.001" if ph < 0.001 else _num(ph, 3)
    for r in sim["scenarios"]:
        if r["source"] != "D2" or r["scenario"]["name"] == "base":
            continue
        name = r["scenario"]["name"].replace("=0.5", "=half").replace("=2.0", "=double")
        key = "".join(ch for ch in name.title() if ch.isalpha())
        s = r["summary"]
        for contrast, label in (("P5-P4", "FiveFour"), ("P6-P5", "SixFive"), ("P6-P2", "SixTwo")):
            c = s["contrasts"][contrast]
            out[f"Sc{key}D{label}"] = _num(c["mean"], 2)
        out[f"Sc{key}Rescue"] = _num((r.get("realised_emergency_success_rate_P1") or 0) * 100, 0)
    return out


def main() -> int:
    GEN.mkdir(parents=True, exist_ok=True)
    FIG.mkdir(parents=True, exist_ok=True)
    (GEN / "stage1_table.tex").write_text(stage1_table())
    (GEN / "stage1_table_compact.tex").write_text(stage1_table(compact=True))
    (GEN / "stage1_ci_table.tex").write_text(stage1_ci_table())
    (GEN / "calibration_table.tex").write_text(calibration_table())
    (GEN / "censoring_table.tex").write_text(censoring_table())
    (GEN / "classifier_macros.tex").write_text(classifier_sentence())
    (GEN / "results_macros.tex").write_text(results_macros())
    reliability_figure()
    reliability_figure_column()
    stage1_figure_column()
    sim = load("simulation.json")
    if sim:
        (GEN / "policy_table.tex").write_text(policy_table(sim))
        (GEN / "contrast_table.tex").write_text(contrast_table(sim))
        (GEN / "scenario_table.tex").write_text(scenario_table(sim))
        (GEN / "policy_table_compact.tex").write_text(policy_table_compact(sim))
        (GEN / "contrast_table_compact.tex").write_text(contrast_table_compact(sim))
        (GEN / "scenario_table_compact.tex").write_text(scenario_table_compact(sim))
        policy_figure(sim)
        scenario_figure_column(sim)
        policy_figure_column(sim)
    print("wrote", sorted(p.name for p in GEN.iterdir()), sorted(p.name for p in FIG.iterdir()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
