"""Hard-constraint candidate-room filtering (spec section 11)."""

from __future__ import annotations

import pytest

from recommendation_engine.rooms.candidate_finder import HardConstraintCandidateFinder
from recommendation_engine.schemas import Booking, Facility, RejectionReason

R = RejectionReason


@pytest.fixture
def booking() -> Booking:
    return Booking.model_validate(
        {
            "booking_id": "B001",
            "room_id": "ROOM_A",
            "start_time": "2026-09-24T14:00:00",
            "end_time": "2026-09-24T16:00:00",
            "event_type": "INVESTOR_PITCH",
            "attendees": 40,
            "required_equipment": ["PROJECTOR", "WHITEBOARD"],
        }
    )


def room(room_id="ROOM_X", capacity=60, equipment=("PROJECTOR", "WHITEBOARD"), **kw) -> Facility:
    return Facility.model_validate(
        {"room_id": room_id, "capacity": capacity, "equipment": list(equipment), **kw}
    )


def find(booking, *rooms):
    return HardConstraintCandidateFinder().find(booking, rooms, "ROOM_A")


def reasons_for(result, room_id):
    return next(r.reasons for r in result.rejected if r.room_id == room_id)


def test_valid_room_accepted(booking):
    result = find(booking, room("ROOM_B"))
    assert result.feasible_ids == ["ROOM_B"] and result.rejected == ()


def test_insufficient_capacity_rejected_even_if_cheap(booking):
    result = find(booking, room("ROOM_SMALL", capacity=30))
    assert result.feasible == ()
    assert reasons_for(result, "ROOM_SMALL") == [R.INSUFFICIENT_CAPACITY]


def test_exact_capacity_accepted(booking):
    assert find(booking, room("ROOM_EXACT", capacity=40)).feasible_ids == ["ROOM_EXACT"]


def test_missing_equipment_rejected(booking):
    result = find(booking, room("ROOM_NOPROJ", equipment=["WHITEBOARD"]))
    assert reasons_for(result, "ROOM_NOPROJ") == [R.MISSING_EQUIPMENT]
    assert "missing PROJECTOR" in result.rejected[0].details


def test_unavailable_room_rejected(booking):
    result = find(booking, room("ROOM_BUSY", available=False))
    assert reasons_for(result, "ROOM_BUSY") == [R.UNAVAILABLE]


@pytest.mark.parametrize("status", ["INACTIVE", "MAINTENANCE"])
def test_inactive_room_rejected(booking, status):
    result = find(booking, room("ROOM_OFF", status=status))
    assert reasons_for(result, "ROOM_OFF") == [R.INACTIVE]


def test_overlapping_reservation_rejected(booking):
    busy = [{"start": "2026-09-24T15:30:00", "end": "2026-09-24T17:00:00"}]
    result = find(booking, room("ROOM_CLASH", busy_intervals=busy))
    assert reasons_for(result, "ROOM_CLASH") == [R.BUSY_DURING_BOOKING]


def test_back_to_back_reservations_do_not_clash(booking):
    busy = [
        {"start": "2026-09-24T12:00:00", "end": "2026-09-24T14:00:00"},
        {"start": "2026-09-24T16:00:00", "end": "2026-09-24T17:00:00"},
    ]
    assert find(booking, room("ROOM_TIGHT", busy_intervals=busy)).feasible_ids == ["ROOM_TIGHT"]


def test_affected_room_never_a_candidate(booking):
    result = find(booking, room("ROOM_A", capacity=500))
    assert result.feasible == ()
    assert reasons_for(result, "ROOM_A") == [R.AFFECTED_ROOM]
    assert result.affected_room is not None and result.affected_room.room_id == "ROOM_A"


def test_all_failed_constraints_reported(booking):
    result = find(booking, room("ROOM_BAD", capacity=10, equipment=[], status="INACTIVE"))
    assert reasons_for(result, "ROOM_BAD") == [
        R.INACTIVE,
        R.INSUFFICIENT_CAPACITY,
        R.MISSING_EQUIPMENT,
    ]


def test_no_required_equipment_means_any_equipment_is_fine(booking):
    no_equipment = booking.model_copy(update={"required_equipment": []})
    assert find(no_equipment, room("ROOM_BARE", equipment=[])).feasible_ids == ["ROOM_BARE"]


def test_output_order_is_deterministic(booking):
    rooms = [room("ROOM_C"), room("ROOM_B"), room("ROOM_Z", capacity=1), room("ROOM_D")]
    a = find(booking, *rooms)
    b = find(booking, *reversed(rooms))
    assert a.feasible_ids == b.feasible_ids == ["ROOM_B", "ROOM_C", "ROOM_D"]
    assert a.summary() == b.summary()


def test_example_request_rooms(example_request_dict):
    from recommendation_engine.schemas import RecommendationRequest

    req = RecommendationRequest.model_validate(example_request_dict)
    result = HardConstraintCandidateFinder().find(req.booking, req.facilities, "ROOM_A")
    assert result.feasible_ids == ["ROOM_B", "ROOM_C"]
    assert R.INSUFFICIENT_CAPACITY in reasons_for(result, "ROOM_D")
    assert reasons_for(result, "ROOM_E") == [R.INACTIVE]
    assert R.BUSY_DURING_BOOKING in reasons_for(result, "ROOM_H")
