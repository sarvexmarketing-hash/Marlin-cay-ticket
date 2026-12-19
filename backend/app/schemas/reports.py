from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel


class CategorySalesStat(BaseModel):
    category_id: UUID
    category_name: str
    price: Decimal
    total_allocated: int
    issued_quantity: int
    remaining_quantity: int
    revenue: Decimal
    utilization_percentage: float


class DailyBookingTrend(BaseModel):
    date: str
    bookings_count: int
    tickets_count: int
    revenue: Decimal


class OverviewMetricsOut(BaseModel):
    event_id: Optional[UUID] = None
    event_name: Optional[str] = None
    total_tickets_available: int
    total_tickets_issued: int
    total_confirmed_bookings: int
    total_attendees_checked_in: int
    remaining_ticket_capacity: int
    total_revenue_recorded: Decimal
    pending_payments_amount: Decimal
    pending_payments_count: int
    complimentary_tickets: int
    today_bookings: int
    category_breakdown: List[CategorySalesStat]
    daily_trends: List[DailyBookingTrend]


class AuditLogOut(BaseModel):
    id: UUID
    actor_user_id: Optional[UUID] = None
    actor_name: Optional[str] = None
    actor_email: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    old_values: Optional[Dict[str, Any]] = None
    new_values: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
