"""Small, dependency-light statistics helpers used by the research experiments."""

from __future__ import annotations

from collections.abc import Callable, Sequence

import numpy as np
from scipy import stats


def bootstrap_indices(n: int, n_boot: int, seed: int) -> np.ndarray:
    """``(n_boot, n)`` matrix of resampling indices (percentile bootstrap; Efron & Tibshirani)."""
    rng = np.random.default_rng(seed)
    return rng.integers(0, n, size=(n_boot, n), dtype=np.int32)


def mean_ci(values: np.ndarray, idx: np.ndarray, level: float = 0.95) -> tuple[float, float, float]:
    """Point estimate and percentile-bootstrap CI of the mean of ``values`` (NaNs ignored)."""
    v = np.asarray(values, dtype=float)
    point = float(np.nanmean(v))
    boots = np.nanmean(v[idx], axis=1)
    lo, hi = np.nanpercentile(boots, [(1 - level) / 2 * 100, (1 + level) / 2 * 100])
    return point, float(lo), float(hi)


def statistic_ci(
    statistic: Callable[[np.ndarray], float], idx: np.ndarray, n: int, level: float = 0.95
) -> tuple[float, float, float]:
    """Bootstrap CI of an arbitrary statistic computed from resampled row indices."""
    point = float(statistic(np.arange(n)))
    boots = np.array([statistic(row) for row in idx])
    lo, hi = np.nanpercentile(boots, [(1 - level) / 2 * 100, (1 + level) / 2 * 100])
    return point, float(lo), float(hi)


def paired_t(differences: Sequence[float] | np.ndarray, level: float = 0.95) -> dict[str, float]:
    """Mean paired difference, t-based CI and two-sided p-value (replication-level pairs)."""
    d = np.asarray(differences, dtype=float)
    n = len(d)
    mean = float(d.mean())
    if n < 2 or np.allclose(d, d[0]):
        return {"mean": mean, "lo": mean, "hi": mean, "p": 1.0 if mean == 0 else 0.0, "n": n}
    se = float(d.std(ddof=1) / np.sqrt(n))
    t_crit = float(stats.t.ppf((1 + level) / 2, df=n - 1))
    p = float(2 * stats.t.sf(abs(mean / se), df=n - 1))
    return {"mean": mean, "lo": mean - t_crit * se, "hi": mean + t_crit * se, "p": p, "n": n}


def holm(p_values: dict[str, float], alpha: float = 0.05) -> dict[str, dict[str, float | bool]]:
    """Holm (1979) step-down adjustment: adjusted p-values and rejection decisions."""
    items = sorted(p_values.items(), key=lambda kv: kv[1])
    m = len(items)
    adjusted: dict[str, dict[str, float | bool]] = {}
    running = 0.0
    for rank, (name, p) in enumerate(items):
        running = max(running, min(1.0, (m - rank) * p))
        adjusted[name] = {"p": p, "p_holm": running, "reject": running <= alpha}
    return adjusted


def harrell_c_uncensored(durations: np.ndarray, predicted_time: np.ndarray) -> float:
    """Harrell's C for fully observed durations in O(n log n).

    A pair (i, j) with t_i != t_j is concordant when the ticket that took longer also has the
    longer predicted time; ties in the prediction count one half. Equivalent to
    ``sksurv.metrics.concordance_index_censored`` when every event is observed, but avoids its
    O(n^2) cost on large test sets.
    """
    t = np.asarray(durations, dtype=float)
    m = np.asarray(predicted_time, dtype=float)
    order = np.lexsort((m, t))  # by duration, then prediction
    t, m = t[order], m[order]
    ranks = np.unique(m, return_inverse=True)[1] + 1
    size = int(ranks.max())
    tree = np.zeros(size + 1, dtype=np.int64)

    def add(i: int) -> None:
        while i <= size:
            tree[i] += 1
            i += i & -i

    def prefix(i: int) -> int:
        s = 0
        while i > 0:
            s += int(tree[i])
            i -= i & -i
        return s

    concordant = tied = comparable = 0
    inserted = 0
    start = 0
    n = len(t)
    while start < n:  # process groups of equal duration together (they are not comparable)
        end = start
        while end < n and t[end] == t[start]:
            end += 1
        for k in range(start, end):  # pairs with all strictly shorter durations
            r = int(ranks[k])
            below = prefix(r - 1)
            equal = prefix(r) - below
            concordant += below
            tied += equal
            comparable += inserted
        for k in range(start, end):
            add(int(ranks[k]))
        inserted += end - start
        start = end
    return (concordant + 0.5 * tied) / comparable if comparable else float("nan")
