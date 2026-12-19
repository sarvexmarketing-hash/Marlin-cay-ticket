import csv
import io
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.middleware.auth import require_permission
from app.models.auth import User
from app.models.event import Event
from app.models.operations import AuditLog
from app.models.ticket import Booking, BookingItem, Payment, Ticket, TicketCategory
from app.schemas.reports import (
    AuditLogOut,
    CategorySalesStat,
    DailyBookingTrend,
    OverviewMetricsOut,
)

router = APIRouter(tags=["Reports & Audit"])


@router.get("/reports/overview", response_model=OverviewMetricsOut)
def get_overview_report(
    event_id: Optional[UUID] = Query(None),
    _: User = Depends(require_permission("reports:read")),
    db: Session = Depends(get_db),
):
    if event_id:
        event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    else:
        event = db.scalar(
            select(Event)
            .where(Event.deleted_at.is_(None), Event.status.in_(["published", "issuance_closed", "draft"]))
            .order_by(Event.is_featured.desc(), Event.event_date.desc())
            .limit(1)
        )

    if not event:
        return OverviewMetricsOut(
            total_tickets_available=0,
            total_tickets_issued=0,
            total_confirmed_bookings=0,
            total_attendees_checked_in=0,
            remaining_ticket_capacity=0,
            total_revenue_recorded=Decimal("0.00"),
            pending_payments_amount=Decimal("0.00"),
            pending_payments_count=0,
            complimentary_tickets=0,
            today_bookings=0,
            category_breakdown=[],
            daily_trends=[],
        )

    categories = db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == event.id, TicketCategory.deleted_at.is_(None))
        .order_by(TicketCategory.sort_order)
    ).all()

    total_available = sum(c.total_allocated for c in categories)
    total_issued = sum(c.issued_quantity for c in categories)
    remaining_cap = max(0, total_available - total_issued)

    confirmed_bookings = db.scalar(
        select(func.count(Booking.id)).where(
            Booking.event_id == event.id,
            Booking.status == "confirmed",
            Booking.deleted_at.is_(None),
        )
    ) or 0

    checked_in = db.scalar(
        select(func.count(Ticket.id)).where(Ticket.event_id == event.id, Ticket.status == "used")
    ) or 0

    # Actual recorded payments minus refunds
    paid_sum = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0))
        .join(Booking, Booking.id == Payment.booking_id)
        .where(
            Booking.event_id == event.id,
            Booking.deleted_at.is_(None),
            Payment.payment_type == "payment",
        )
    ) or Decimal("0.00")
    refund_sum = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0))
        .join(Booking, Booking.id == Payment.booking_id)
        .where(
            Booking.event_id == event.id,
            Booking.deleted_at.is_(None),
            Payment.payment_type == "refund",
        )
    ) or Decimal("0.00")
    net_revenue = Decimal(paid_sum) - Decimal(refund_sum)

    pending_bookings = db.scalars(
        select(Booking).where(
            Booking.event_id == event.id,
            Booking.deleted_at.is_(None),
            Booking.status.in_(["pending", "confirmed"]),
            Booking.payment_status.in_(["pending", "partially_paid"]),
        )
    ).all()
    pending_amt = sum(max(Decimal("0.00"), b.final_amount - b.paid_amount) for b in pending_bookings)

    complimentary_count = db.scalar(
        select(func.count(Ticket.id))
        .join(Booking, Booking.id == Ticket.booking_id)
        .where(
            Ticket.event_id == event.id,
            Ticket.status.in_(["active", "used"]),
            Booking.is_complimentary.is_(True),
        )
    ) or 0

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_bookings = db.scalar(
        select(func.count(Booking.id)).where(
            Booking.event_id == event.id,
            Booking.deleted_at.is_(None),
            Booking.created_at >= today_start,
        )
    ) or 0

    # Category revenue breakdown from confirmed booking items
    rev_rows = dict(
        db.execute(
            select(BookingItem.category_id, func.coalesce(func.sum(BookingItem.total_price), 0))
            .join(Booking, Booking.id == BookingItem.booking_id)
            .where(
                Booking.event_id == event.id,
                Booking.status == "confirmed",
                Booking.deleted_at.is_(None),
            )
            .group_by(BookingItem.category_id)
        ).all()
    )

    cat_breakdown: List[CategorySalesStat] = []
    for c in categories:
        rem = max(0, c.total_allocated - c.issued_quantity)
        util = round((c.issued_quantity / c.total_allocated * 100.0), 1) if c.total_allocated > 0 else 0.0
        cat_breakdown.append(
            CategorySalesStat(
                category_id=c.id,
                category_name=c.name,
                price=c.price,
                total_allocated=c.total_allocated,
                issued_quantity=c.issued_quantity,
                remaining_quantity=rem,
                revenue=Decimal(rev_rows.get(c.id, 0)),
                utilization_percentage=util,
            )
        )

    # Daily trends (last 14 days)
    start_day = (datetime.now(timezone.utc) - timedelta(days=13)).date()
    recent_bookings = db.scalars(
        select(Booking)
        .options(selectinload(Booking.items))
        .where(
            Booking.event_id == event.id,
            Booking.deleted_at.is_(None),
            Booking.status != "cancelled",
            Booking.created_at >= datetime.combine(start_day, datetime.min.time(), tzinfo=timezone.utc),
        )
    ).all()

    trend_map = {}
    for offset in range(14):
        d_str = (start_day + timedelta(days=offset)).isoformat()
        trend_map[d_str] = {"bookings_count": 0, "tickets_count": 0, "revenue": Decimal("0.00")}

    for b in recent_bookings:
        d_str = b.created_at.date().isoformat()
        if d_str in trend_map:
            trend_map[d_str]["bookings_count"] += 1
            trend_map[d_str]["tickets_count"] += sum(i.quantity for i in b.items)
            trend_map[d_str]["revenue"] += b.paid_amount

    daily_trends = [
        DailyBookingTrend(
            date=d_str,
            bookings_count=vals["bookings_count"],
            tickets_count=vals["tickets_count"],
            revenue=vals["revenue"],
        )
        for d_str, vals in trend_map.items()
    ]

    return OverviewMetricsOut(
        event_id=event.id,
        event_name=event.name,
        total_tickets_available=total_available,
        total_tickets_issued=total_issued,
        total_confirmed_bookings=int(confirmed_bookings),
        total_attendees_checked_in=int(checked_in),
        remaining_ticket_capacity=remaining_cap,
        total_revenue_recorded=net_revenue,
        pending_payments_amount=Decimal(pending_amt),
        pending_payments_count=len(pending_bookings),
        complimentary_tickets=int(complimentary_count),
        today_bookings=int(today_bookings),
        category_breakdown=cat_breakdown,
        daily_trends=daily_trends,
    )


@router.get("/reports/export/bookings")
def export_bookings_csv(
    event_id: Optional[UUID] = Query(None),
    _: User = Depends(require_permission("reports:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Booking)
        .options(selectinload(Booking.items).selectinload(BookingItem.category))
        .where(Booking.deleted_at.is_(None))
        .order_by(Booking.created_at.desc())
    )
    if event_id:
        stmt = stmt.where(Booking.event_id == event_id)
    bookings = db.scalars(stmt).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Booking Reference",
            "Customer Name",
            "Phone",
            "Email",
            "City",
            "Status",
            "Payment Status",
            "Payment Method",
            "Final Amount",
            "Paid Amount",
            "Categories",
            "Created At",
        ]
    )
    for b in bookings:
        cats_str = "; ".join(f"{i.category.name if i.category else 'Pass'} x{i.quantity}" for i in b.items)
        writer.writerow(
            [
                b.booking_reference,
                b.customer_name,
                b.customer_phone,
                b.customer_email or "",
                b.customer_city or "",
                b.status,
                b.payment_status,
                b.payment_method,
                str(b.final_amount),
                str(b.paid_amount),
                cats_str,
                b.created_at.isoformat(),
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="bookings_report.csv"'},
    )


@router.get("/audit-logs", response_model=List[AuditLogOut])
def list_audit_logs(
    entity_type: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    _: User = Depends(require_permission("audit:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(AuditLog)
        .options(selectinload(AuditLog.actor))
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    )
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    logs = db.scalars(stmt).all()
    return [
        AuditLogOut(
            id=l.id,
            actor_user_id=l.actor_user_id,
            actor_name=l.actor.full_name if l.actor else None,
            actor_email=l.actor.email if l.actor else None,
            action=l.action,
            entity_type=l.entity_type,
            entity_id=l.entity_id,
            old_values=l.old_values,
            new_values=l.new_values,
            ip_address=l.ip_address,
            created_at=l.created_at,
        )
        for l in logs
    ]
