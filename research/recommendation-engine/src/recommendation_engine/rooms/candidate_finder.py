"""Candidate-room interface.

A candidate finder applies HARD feasibility constraints only. It never scores or ranks rooms:
a room that fails any constraint is excluded regardless of how cheap relocating to it would be.

Hard constraints (spec §11):

1. room is active
2. room is not the affected room
3. room is available for the whole booking period
4. capacity >= attendees
5. every required equipment item is present
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass

from recommendation_engine.schemas.booking import Booking
from recommendation_engine.schemas.common import FacilityStatus, RejectionReason
from recommendation_engine.schemas.facility import CandidateRoomsSummary, Facility, RejectedRoom


@dataclass(frozen=True)
class CandidateResult:
    """Feasible rooms plus every rejected room with its reasons."""

    feasible: tuple[Facility, ...]
    rejected: tuple[RejectedRoom, ...]
    affected_room: Facility | None = None
    """The faulted room, if the caller listed it (used for its floor, never as a candidate)."""

    @property
    def has_alternatives(self) -> bool:
        return bool(self.feasible)

    @property
    def feasible_ids(self) -> list[str]:
        return [room.room_id for room in self.feasible]

    def summary(self) -> CandidateRoomsSummary:
        return CandidateRoomsSummary(feasible=self.feasible_ids, rejected=list(self.rejected))


class CandidateFinder(ABC):
    """Filters facilities down to rooms that can legally host the booking."""

    @abstractmethod
    def find(
        self, booking: Booking, facilities: Sequence[Facility], affected_room_id: str
    ) -> CandidateResult:
        """Return feasible and rejected rooms. Output order must be deterministic."""


class HardConstraintCandidateFinder(CandidateFinder):
    """Applies the five hard constraints and records EVERY failed constraint per room."""

    def find(
        self, booking: Booking, facilities: Sequence[Facility], affected_room_id: str
    ) -> CandidateResult:
        feasible: list[Facility] = []
        rejected: list[RejectedRoom] = []
        affected: Facility | None = None
        required = set(booking.required_equipment)

        for room in sorted(facilities, key=lambda r: r.room_id):
            if room.room_id == affected_room_id:
                affected = room
                rejected.append(
                    RejectedRoom(
                        room_id=room.room_id,
                        reasons=[RejectionReason.AFFECTED_ROOM],
                        details=["this is the faulted room"],
                    )
                )
                continue

            reasons: list[RejectionReason] = []
            details: list[str] = []
            if room.status != FacilityStatus.ACTIVE:
                reasons.append(RejectionReason.INACTIVE)
                details.append(f"status is {room.status.value}")
            if not room.available:
                reasons.append(RejectionReason.UNAVAILABLE)
                details.append("marked unavailable")
            clashes = [
                iv
                for iv in room.busy_intervals
                if iv.overlaps(booking.start_time, booking.end_time)
            ]
            if clashes:
                reasons.append(RejectionReason.BUSY_DURING_BOOKING)
                details.append(
                    "booked " + ", ".join(f"{iv.start:%H:%M}-{iv.end:%H:%M}" for iv in clashes)
                )
            if room.capacity < booking.attendees:
                reasons.append(RejectionReason.INSUFFICIENT_CAPACITY)
                details.append(f"capacity {room.capacity} < {booking.attendees} attendees")
            missing = sorted(required - set(room.equipment))
            if missing:
                reasons.append(RejectionReason.MISSING_EQUIPMENT)
                details.append("missing " + ", ".join(missing))

            if reasons:
                rejected.append(
                    RejectedRoom(room_id=room.room_id, reasons=reasons, details=details)
                )
            else:
                feasible.append(room)

        return CandidateResult(
            feasible=tuple(feasible), rejected=tuple(rejected), affected_room=affected
        )
