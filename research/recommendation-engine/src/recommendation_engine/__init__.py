"""Standalone Recommendation Engine for faulted, booked facilities.

Two layers, kept strictly separate:

* **Prediction** (:mod:`recommendation_engine.prediction`) estimates the repair-time
  distribution and the probability that the room is ready before the booking.
* **Decision** (:mod:`recommendation_engine.decision`) turns that probability, the booking and
  the feasible alternative rooms into expected disruption costs and a ranked list of actions.

The engine only recommends. It never executes room changes, cancellations or ticket closures.
"""

__version__ = "0.1.0"
