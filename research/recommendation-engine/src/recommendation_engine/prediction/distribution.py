"""Model-agnostic probability calculations on repair-time distributions.

Readiness
---------
Let

* ``T`` = total repair duration, measured from ticket creation (hours),
* ``e`` = hours the ticket has already been open at evaluation time (repair not finished),
* ``L`` = hours from evaluation time until the booking starts.

The room is ready in time iff ``T <= e + L``.

* Unconditional:          ``p = P(T <= e + L)``
* Conditional on ``T > e`` (we know the repair is not finished yet):
  ``p = [F(e + L) - F(e)] / [1 - F(e)]``

At ``e = 0`` both reduce to the research definition ``p = P(T <= L)``.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
from scipy.special import ndtr, ndtri

from recommendation_engine.prediction.base import RepairTimeDistribution

# Below this survival probability, conditioning on T > e is numerically meaningless: the ticket
# has been open longer than essentially all of the model's predicted mass.
DEGENERATE_SURVIVAL = 1e-9


@dataclass(frozen=True)
class ReadinessProbability:
    probability: float
    conditioned_on_elapsed: bool
    degenerate: bool = False
    """True if the ticket is open beyond the model's support (see :func:`readiness_probability`)."""


def _clip01(value: float) -> float:
    return min(1.0, max(0.0, value))


def readiness_probability(
    distribution: RepairTimeDistribution,
    hours_until_booking: float,
    elapsed_repair_hours: float = 0.0,
    *,
    condition_on_elapsed: bool = True,
) -> ReadinessProbability:
    """Probability that the repair completes before the booking starts.

    If the booking has already started (``hours_until_booking <= 0``) the probability is 0.

    Degenerate case: if the ticket has been open so long that the model assigns (numerically)
    zero probability to ``T > e``, the conditional probability is undefined. The engine then
    returns 0 (conservative: do not count on a repair the model cannot explain) and flags it.
    """
    if elapsed_repair_hours < 0:
        raise ValueError("elapsed_repair_hours must be >= 0")
    conditioned = condition_on_elapsed and elapsed_repair_hours > 0
    if hours_until_booking <= 0:
        return ReadinessProbability(0.0, conditioned)

    f_ready = distribution.cdf(elapsed_repair_hours + hours_until_booking)
    if not conditioned:
        return ReadinessProbability(_clip01(f_ready), False)

    f_elapsed = distribution.cdf(elapsed_repair_hours)
    survival = 1.0 - f_elapsed
    if survival <= DEGENERATE_SURVIVAL:
        return ReadinessProbability(0.0, True, degenerate=True)
    return ReadinessProbability(_clip01((f_ready - f_elapsed) / survival), True)


# =========================================================================== quantile -> CDF

# Repair times are floored here before taking logs (36 seconds). Avoids log(0).
MIN_HOURS = 0.01
# Minimum log-scale spread used for tails when all quantiles coincide.
MIN_LOG_SPREAD = 1e-3


class InterpolatedQuantileDistribution(RepairTimeDistribution):
    """A continuous distribution reconstructed from a handful of predicted quantiles.

    Used by quantile models (M1 baseline, M3 LightGBM, M3+M4 conformal), which only output
    ``q_tau`` at a few levels ``tau``. Construction:

    1. **Rearrangement** - quantile values are sorted, so crossing quantiles (possible with
       independently trained quantile regressors) cannot produce a non-monotone CDF
       (Chernozhukov, Fernandez-Val & Galichon, 2010).
    2. **Interior** (``q_min <= t <= q_max``) - ``tau`` is interpolated linearly against
       ``log t``. Repair times are right-skewed; log-linear interpolation is exact for a
       log-uniform segment and much closer to typical duration shapes than linear-in-``t``.
    3. **Tails** (``t < q_min`` or ``t > q_max``) - a log-normal-shaped tail::

           P(T <= t) = Phi( z(tau_edge) + (ln t - ln q_edge) / sigma )
           sigma     = (ln q_max - ln q_min) / (z(tau_max) - z(tau_min))

       where ``z = Phi^-1``. The tail meets the interior exactly at ``q_min`` and ``q_max``,
       is monotone, and keeps ``P`` inside (0, 1) (up to floating-point saturation many sigmas
       out). ``sigma`` is the spread of a log-normal matching the outermost quantiles.

    ``P(T <= t) = 0`` for ``t <= 0`` (repair time is positive).
    """

    def __init__(self, levels: Sequence[float] | np.ndarray, values: Sequence[float] | np.ndarray):
        taus = np.asarray(levels, dtype=float)
        if taus.ndim != 1 or len(taus) < 2:
            raise ValueError("need at least two quantile levels")
        if np.any(np.diff(taus) <= 0) or taus[0] <= 0 or taus[-1] >= 1:
            raise ValueError("levels must be strictly increasing in (0, 1)")
        raw = np.asarray(values, dtype=float)
        if raw.shape != taus.shape or not np.all(np.isfinite(raw)):
            raise ValueError("values must be finite and match levels")

        q = np.maximum(np.sort(raw), MIN_HOURS)  # rearrangement + positivity floor
        self.levels = taus
        self.values = q
        self._log_q = np.log(q)
        self._z = ndtri(taus)
        spread = (self._log_q[-1] - self._log_q[0]) / (self._z[-1] - self._z[0])
        self.sigma = float(max(spread, MIN_LOG_SPREAD))

        # For the CDF, tied quantile values collapse to one knot carrying the highest level
        # (right-continuity: P(T <= q) is the largest tau with q_tau = q).
        knots_x: list[float] = []
        knots_tau: list[float] = []
        for log_q, tau in zip(self._log_q, taus, strict=True):
            if knots_x and log_q <= knots_x[-1]:
                knots_tau[-1] = tau
            else:
                knots_x.append(log_q)
                knots_tau.append(tau)
        self._cdf_x = np.asarray(knots_x)
        self._cdf_tau = np.asarray(knots_tau)

    def cdf(self, t_hours: float) -> float:
        if t_hours <= 0:
            return 0.0
        log_t = float(np.log(t_hours))
        if log_t < self._log_q[0]:
            return float(ndtr(self._z[0] + (log_t - self._log_q[0]) / self.sigma))
        if log_t > self._log_q[-1]:
            return float(ndtr(self._z[-1] + (log_t - self._log_q[-1]) / self.sigma))
        if len(self._cdf_x) == 1:  # all quantiles identical
            return float(self._cdf_tau[0])
        return float(np.interp(log_t, self._cdf_x, self._cdf_tau))

    def cdf_many(self, t_hours: np.ndarray) -> np.ndarray:
        t = np.asarray(t_hours, dtype=float)
        out = np.zeros_like(t)
        pos = t > 0
        log_t = np.log(t[pos])
        if len(self._cdf_x) == 1:
            interior = np.full_like(log_t, self._cdf_tau[0])
        else:
            interior = np.interp(log_t, self._cdf_x, self._cdf_tau)
        low = ndtr(self._z[0] + (log_t - self._log_q[0]) / self.sigma)
        high = ndtr(self._z[-1] + (log_t - self._log_q[-1]) / self.sigma)
        out[pos] = np.where(
            log_t < self._log_q[0], low, np.where(log_t > self._log_q[-1], high, interior)
        )
        return out

    def quantile(self, tau: float) -> float:
        if not 0.0 < tau < 1.0:
            raise ValueError("tau must be in (0, 1)")
        if tau < self.levels[0]:
            return float(np.exp(self._log_q[0] + (ndtri(tau) - self._z[0]) * self.sigma))
        if tau > self.levels[-1]:
            return float(np.exp(self._log_q[-1] + (ndtri(tau) - self._z[-1]) * self.sigma))
        return float(np.exp(np.interp(tau, self.levels, self._log_q)))

    def __repr__(self) -> str:
        pairs = ", ".join(f"{t:.2f}:{v:.3f}" for t, v in zip(self.levels, self.values, strict=True))
        return f"InterpolatedQuantileDistribution({pairs})"


# =========================================================================== parametric


class LogNormalDistribution(RepairTimeDistribution):
    """``ln T ~ Normal(mu, sigma^2)``; exact CDF and quantiles (used by NGBoost, M5)."""

    def __init__(self, mu: float, sigma: float):
        if not np.isfinite(mu) or not np.isfinite(sigma) or sigma <= 0:
            raise ValueError(f"invalid log-normal parameters mu={mu}, sigma={sigma}")
        self.mu = float(mu)
        self.sigma = float(sigma)

    def cdf(self, t_hours: float) -> float:
        if t_hours <= 0:
            return 0.0
        return float(ndtr((np.log(t_hours) - self.mu) / self.sigma))

    def quantile(self, tau: float) -> float:
        if not 0.0 < tau < 1.0:
            raise ValueError("tau must be in (0, 1)")
        return float(np.exp(self.mu + self.sigma * ndtri(tau)))

    def cdf_many(self, t_hours: np.ndarray) -> np.ndarray:
        t = np.asarray(t_hours, dtype=float)
        out = np.zeros_like(t)
        pos = t > 0
        out[pos] = ndtr((np.log(t[pos]) - self.mu) / self.sigma)
        return out

    def crps(self, y: float) -> float:
        """Closed-form CRPS of a log-normal (Baran & Lerch, 2015)."""
        z = (np.log(max(y, 1e-12)) - self.mu) / self.sigma
        mean_term = np.exp(self.mu + self.sigma**2 / 2.0)
        return float(
            y * (2.0 * ndtr(z) - 1.0)
            - 2.0 * mean_term * (ndtr(z - self.sigma) + ndtr(self.sigma / np.sqrt(2.0)) - 1.0)
        )

    def __repr__(self) -> str:
        return f"LogNormalDistribution(mu={self.mu:.4f}, sigma={self.sigma:.4f})"


class SurvivalStepDistribution(RepairTimeDistribution):
    """Right-continuous step CDF ``F(t) = 1 - S(t)`` from a survival curve (RSF, M6).

    ``S`` is known only up to the last observed event time. Beyond it the curve is held flat, so
    ``F`` may never reach 1 (the censored tail). Quantiles above ``1 - S(t_max)`` are therefore
    not identified; :meth:`quantile` returns ``t_max`` for them, a lower bound, and
    :attr:`max_identified_level` tells callers where that starts.
    """

    def __init__(self, times: Sequence[float], survival: Sequence[float]):
        t = np.asarray(times, dtype=float)
        s = np.asarray(survival, dtype=float)
        if t.ndim != 1 or t.shape != s.shape or len(t) == 0:
            raise ValueError("times and survival must be equal-length, non-empty 1-D arrays")
        if np.any(np.diff(t) <= 0):
            raise ValueError("times must be strictly increasing")
        self.times = t
        # enforce a valid survival curve: in [0, 1] and non-increasing
        self.survival_curve = np.minimum.accumulate(np.clip(s, 0.0, 1.0))

    @property
    def max_identified_level(self) -> float:
        return float(1.0 - self.survival_curve[-1])

    def cdf(self, t_hours: float) -> float:
        if t_hours < self.times[0]:
            return 0.0
        idx = int(np.searchsorted(self.times, t_hours, side="right")) - 1
        return float(1.0 - self.survival_curve[idx])

    def cdf_many(self, t_hours: np.ndarray) -> np.ndarray:
        t = np.asarray(t_hours, dtype=float)
        idx = np.searchsorted(self.times, t, side="right") - 1
        out = 1.0 - self.survival_curve[np.clip(idx, 0, None)]
        return np.where(idx < 0, 0.0, out)

    def quantile(self, tau: float) -> float:
        if not 0.0 < tau < 1.0:
            raise ValueError("tau must be in (0, 1)")
        cdf = 1.0 - self.survival_curve
        idx = int(np.searchsorted(cdf, tau - 1e-12, side="left"))
        return float(self.times[min(idx, len(self.times) - 1)])


def numerical_crps(distribution: RepairTimeDistribution, y: float, upper: float = 500.0) -> float:
    """CRPS = integral over t >= 0 of ``(F(t) - 1{t >= y})^2`` dt, by the trapezoid rule.

    Uses a dense log-spaced grid (plus ``y`` itself). Accurate to ~1e-3 for the repair-time
    distributions used here; validated against the closed form for log-normals in the tests.
    Only meaningful when ``F`` reaches 1 within ``upper`` hours.
    """
    grid = np.unique(np.concatenate([[0.0], np.geomspace(1e-3, upper, 4000), [y]]))
    cdf = distribution.cdf_many(grid)
    left, right = grid <= y, grid >= y  # integrate each side of the step separately
    below = np.trapezoid(cdf[left] ** 2, grid[left])
    above = np.trapezoid((1.0 - cdf[right]) ** 2, grid[right])
    return float(below + above)
