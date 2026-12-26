"""Static evaluation figures (matplotlib, Agg backend, PNG).

Colours follow a validated categorical order (fixed slot per model, never cycled), 2 px lines,
recessive grid, a legend, and grey dashed reference lines for the ideal/nominal values.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from recommendation_engine.config import EngineConfig  # noqa: E402

SURFACE = "#fcfcfb"
TEXT_PRIMARY = "#0b0b0b"
TEXT_SECONDARY = "#52514e"
GRID = "#e4e3df"
REFERENCE = "#8a8984"
# Fixed categorical slot per model (colour follows the entity, not its rank).
MODEL_COLORS = {
    "per_category_baseline": "#2a78d6",
    "decision_tree": "#eb6834",
    "lightgbm_quantile": "#1baf7a",
    "lightgbm_quantile+mapie_conformal": "#4a3aa7",
    "ngboost": "#e87ba4",
    "random_survival_forest": "#008300",
}
INTERVAL_COLORS = {"50%": "#2a78d6", "80%": "#eb6834", "90%": "#1baf7a"}
SHORT_LABELS = {
    "per_category_baseline": "M1 baseline",
    "decision_tree": "M2 tree",
    "lightgbm_quantile": "M3 LightGBM",
    "lightgbm_quantile+mapie_conformal": "M3 + M4 conformal",
    "ngboost": "M5 NGBoost",
    "random_survival_forest": "M6 RSF (exp.)",
}


def label(name: str) -> str:
    return SHORT_LABELS.get(name, name)


def _style(ax: Any, title: str, xlabel: str, ylabel: str) -> None:
    ax.set_facecolor(SURFACE)
    ax.set_title(title, color=TEXT_PRIMARY, fontsize=12, loc="left")
    ax.set_xlabel(xlabel, color=TEXT_SECONDARY)
    ax.set_ylabel(ylabel, color=TEXT_SECONDARY)
    ax.tick_params(colors=TEXT_SECONDARY)
    ax.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for spine in ax.spines.values():
        spine.set_visible(False)


def _evaluated(report: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {k: v for k, v in report["repair_time_models"].items() if v.get("status") == "EVALUATED"}


def reliability_plot(report: dict[str, Any], path: Path, horizon: str) -> Path:
    fig, ax = plt.subplots(figsize=(6.4, 5.2), facecolor=SURFACE)
    ax.plot(
        [0, 1], [0, 1], linestyle="--", color=REFERENCE, linewidth=1.2, label="perfect calibration"
    )
    for name, result in _evaluated(report).items():
        curve = result["reliability"].get(horizon, [])
        if not curve:
            continue
        ax.plot(
            [c["mean_predicted"] for c in curve],
            [c["observed_frequency"] for c in curve],
            marker="o",
            markersize=5,
            linewidth=2,
            color=MODEL_COLORS.get(name, TEXT_SECONDARY),
            label=label(name),
        )
    _style(
        ax,
        f"Readiness reliability, P(repair within {horizon})",
        "Mean predicted probability",
        "Observed frequency",
    )
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.legend(frameon=False, fontsize=8, labelcolor=TEXT_SECONDARY, loc="upper left")
    fig.text(0.01, 0.01, "SYNTHETIC data - test split", color=TEXT_SECONDARY, fontsize=7)
    fig.tight_layout()
    fig.savefig(path, dpi=150, facecolor=SURFACE)
    plt.close(fig)
    return path


def coverage_plot(report: dict[str, Any], path: Path) -> Path:
    evaluated = _evaluated(report)
    names = list(evaluated)
    shown = ("50%", "80%", "90%")
    levels = [lv for lv in shown if any(lv in r["intervals"] for r in evaluated.values())]
    fig, ax = plt.subplots(figsize=(7.2, 4.6), facecolor=SURFACE)
    width = 0.8 / max(len(levels), 1)
    for i, level in enumerate(levels):
        xs = [j + (i - (len(levels) - 1) / 2) * width for j in range(len(names))]
        values = [evaluated[n]["intervals"].get(level, {}).get("coverage", 0.0) for n in names]
        ax.bar(
            xs,
            values,
            width=width * 0.92,
            color=INTERVAL_COLORS.get(level, REFERENCE),
            label=f"{level} interval (empirical)",
        )
        nominal = float(level.rstrip("%")) / 100
        ax.axhline(
            nominal, color=INTERVAL_COLORS.get(level, REFERENCE), linestyle="--", linewidth=1
        )
        for x, v in zip(xs, values, strict=True):
            ax.text(x, v + 0.015, f"{v:.2f}", ha="center", fontsize=7, color=TEXT_SECONDARY)
    _style(ax, "Prediction-interval coverage vs nominal (dashed)", "", "Coverage")
    ax.set_xticks(range(len(names)))
    ax.set_xticklabels([label(n) for n in names], fontsize=8)
    ax.set_ylim(0, 1.05)
    ax.legend(frameon=False, fontsize=8, labelcolor=TEXT_SECONDARY, loc="upper left")
    fig.text(0.01, 0.01, "SYNTHETIC data - test split", color=TEXT_SECONDARY, fontsize=7)
    fig.tight_layout()
    fig.savefig(path, dpi=150, facecolor=SURFACE)
    plt.close(fig)
    return path


def write_plots(report: dict[str, Any], directory: Path, config: EngineConfig) -> list[str]:
    directory.mkdir(parents=True, exist_ok=True)
    horizons = config.evaluation.readiness_horizons_hours
    horizon = f"{horizons[len(horizons) // 2]:g}h"
    paths = [
        reliability_plot(report, directory / f"reliability_{horizon}.png", horizon),
        coverage_plot(report, directory / "interval_coverage.png"),
    ]
    return [p.name for p in paths]
