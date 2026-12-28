"""Pydantic data contracts for the engine."""

from recommendation_engine.schemas.booking import Booking
from recommendation_engine.schemas.common import (
    ActionType,
    AdminAction,
    CategorySource,
    ErrorCode,
    FacilityStatus,
    ImportanceSource,
    RecommendationStatus,
    RejectionReason,
    TicketStatus,
)
from recommendation_engine.schemas.facility import (
    CandidateRoomsSummary,
    Facility,
    RejectedRoom,
    TimeInterval,
)
from recommendation_engine.schemas.features import FeatureVector
from recommendation_engine.schemas.feedback import FeedbackAck, RecommendationFeedback
from recommendation_engine.schemas.prediction import (
    ModelStatus,
    RepairTimePrediction,
    quantile_key,
)
from recommendation_engine.schemas.recommendation import (
    ChangeSummary,
    ErrorResponse,
    InfeasibleAction,
    OperationalContext,
    PreviousRecommendation,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationRequest,
    ReevaluationResponse,
    ScoredAction,
    TicketCategoryInfo,
)
from recommendation_engine.schemas.system import HealthResponse, ModelsResponse
from recommendation_engine.schemas.ticket import FaultTicket

__all__ = [
    "ActionType",
    "AdminAction",
    "Booking",
    "CandidateRoomsSummary",
    "CategorySource",
    "ChangeSummary",
    "ErrorCode",
    "ErrorResponse",
    "Facility",
    "FacilityStatus",
    "FaultTicket",
    "FeatureVector",
    "FeedbackAck",
    "HealthResponse",
    "ImportanceSource",
    "InfeasibleAction",
    "ModelStatus",
    "ModelsResponse",
    "OperationalContext",
    "PreviousRecommendation",
    "RecommendationFeedback",
    "RecommendationRequest",
    "RecommendationResponse",
    "RecommendationStatus",
    "ReevaluationRequest",
    "ReevaluationResponse",
    "RejectedRoom",
    "RejectionReason",
    "RepairTimePrediction",
    "ScoredAction",
    "TicketCategoryInfo",
    "TicketStatus",
    "TimeInterval",
    "quantile_key",
]
