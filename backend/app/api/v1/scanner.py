import csv
import io
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, WebSocket, WebSocketDisconnect, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.exceptions import ConflictError, NotFoundError
from app.core.limiter import limiter
from app.core.security import decode_access_token
from app.middleware.auth import get_user_permissions, require_permission
from app.models.auth import User
from app.models.event import Event
from app.models.operations import CheckIn, Scanner
from app.models.ticket import Booking, Ticket, TicketCategory
from app.schemas.event import EventOut
from app.schemas.scanner import (
    CategoryEntryStat,
    CheckInLogOut,
    LiveEntryStatsOut,
    ScanRequest,
    ScanResponse,
    ScannerCreate,
    ScannerEntryStat,
    ScannerOut,
    ScannerUpdate,
)
from app.services.audit_service import record_audit_log
from app.services.realtime import live_entry_hub
from app.services.scanner_service import process_qr_scan

router = APIRouter(tags=["QR Scanner & Live Entry"])


def _to_checkin_log_out(c: CheckIn) -> CheckInLogOut:
    ticket = c.ticket
    booking_ref = None
    cat_name = None
    if ticket:
        booking_ref = ticket.booking.booking_reference if ticket.booking else None
        cat_name = ticket.category.name if ticket.category else None
    return CheckInLogOut(
        id=c.id,
        ticket_id=c.ticket_id,
        ticket_code=ticket.ticket_code if ticket else None,
        booking_reference=booking_ref,
        attendee_name=ticket.attendee_name if ticket else None,
        category_name=cat_name,
        event_id=c.event_id,
        scanner_id=c.scanner_id,
        scanner_name=c.scanner.name if c.scanner else None,
        scanned_by_id=c.scanned_by_id,
        scanned_by_name=c.scanned_by.full_name if c.scanned_by else "Staff",
        result=c.result,
        gate_name=c.gate_name,
        notes=c.notes,
        scanned_at=c.scanned_at,
    )


def build_live_entry_stats(db: Session, event_id: UUID) -> LiveEntryStatsOut:
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")

    categories = db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == event_id, TicketCategory.deleted_at.is_(None))
        .order_by(TicketCategory.sort_order)
    ).all()

    checked_by_cat = dict(
        db.execute(
            select(Ticket.category_id, func.count(Ticket.id))
            .where(Ticket.event_id == event_id, Ticket.status == "used")
            .group_by(Ticket.category_id)
        ).all()
    )
    issued_by_cat = dict(
        db.execute(
            select(Ticket.category_id, func.count(Ticket.id))
            .where(Ticket.event_id == event_id, Ticket.status.in_(["active", "used"]))
            .group_by(Ticket.category_id)
        ).all()
    )

    cat_stats: List[CategoryEntryStat] = []
    total_issued = 0
    total_checked_in = 0
    for cat in categories:
        issued = int(issued_by_cat.get(cat.id, 0))
        checked = int(checked_by_cat.get(cat.id, 0))
        rem = max(0, issued - checked)
        pct = round((checked / issued * 100.0), 1) if issued > 0 else 0.0
        total_issued += issued
        total_checked_in += checked
        cat_stats.append(
            CategoryEntryStat(
                category_id=cat.id,
                category_name=cat.name,
                issued=issued,
                checked_in=checked,
                remaining=rem,
                entry_percentage=pct,
            )
        )

    total_remaining = max(0, total_issued - total_checked_in)
    entry_pct = round((total_checked_in / total_issued * 100.0), 1) if total_issued > 0 else 0.0

    # Operator / scanner breakdown
    op_rows = db.execute(
        select(
            CheckIn.scanned_by_id,
            User.full_name,
            func.max(CheckIn.gate_name),
            func.sum(case((CheckIn.result == "valid", 1), else_=0)),
            func.sum(case((CheckIn.result == "already_used", 1), else_=0)),
            func.sum(
                case((CheckIn.result.in_(["invalid", "cancelled", "refunded", "wrong_event"]), 1), else_=0)
            ),
        )
        .join(User, User.id == CheckIn.scanned_by_id)
        .where(CheckIn.event_id == event_id)
        .group_by(CheckIn.scanned_by_id, User.full_name)
    ).all()

    scanner_stats = [
        ScannerEntryStat(
            operator_id=row[0],
            operator_name=row[1],
            gate_name=row[2],
            valid_scans=int(row[3] or 0),
            duplicate_attempts=int(row[4] or 0),
            invalid_attempts=int(row[5] or 0),
        )
        for row in op_rows
    ]

    latest_logs = db.scalars(
        select(CheckIn)
        .options(
            selectinload(CheckIn.ticket).selectinload(Ticket.booking),
            selectinload(CheckIn.ticket).selectinload(Ticket.category),
            selectinload(CheckIn.scanner),
            selectinload(CheckIn.scanned_by),
        )
        .where(CheckIn.event_id == event_id)
        .order_by(CheckIn.scanned_at.desc())
        .limit(30)
    ).all()

    return LiveEntryStatsOut(
        event_id=event.id,
        event_name=event.name,
        total_tickets_issued=total_issued,
        total_checked_in=total_checked_in,
        total_remaining=total_remaining,
        entry_percentage=entry_pct,
        category_stats=cat_stats,
        scanner_stats=scanner_stats,
        latest_check_ins=[_to_checkin_log_out(c) for c in latest_logs],
    )


@router.get("/scanner/events", response_model=List[EventOut])
def list_scanner_events(
    _: User = Depends(require_permission("scanner:scan")),
    db: Session = Depends(get_db),
):
    events = db.scalars(
        select(Event)
        .options(
            selectinload(Event.images),
            selectinload(Event.announcements),
            selectinload(Event.ticket_categories),
        )
        .where(
            Event.deleted_at.is_(None),
            Event.status.in_(["published", "issuance_closed"]),
        )
        .order_by(Event.event_date.asc())
    ).all()
    return events


@router.post("/scanner/validate", response_model=ScanResponse)
@limiter.limit("120/minute")
def validate_qr_preview(
    request: Request,
    payload: ScanRequest,
    operator: User = Depends(require_permission("scanner:scan")),
    db: Session = Depends(get_db),
):
    return process_qr_scan(db, payload, operator, commit_checkin=False)


@router.post("/scanner/check-in", response_model=ScanResponse)
@limiter.limit("120/minute")
async def check_in_qr(
    request: Request,
    payload: ScanRequest,
    operator: User = Depends(require_permission("scanner:scan")),
    db: Session = Depends(get_db),
):
    res = process_qr_scan(db, payload, operator, commit_checkin=True)
    db.commit()

    await live_entry_hub.broadcast(
        payload.event_id,
        {
            "type": "scan_event",
            "status": res.status,
            "result": res.result,
            "ticket_code": res.ticket_code,
            "attendee_name": res.attendee_name,
            "ticket_category": res.ticket_category,
            "operator_name": operator.full_name,
            "timestamp": (res.entry_timestamp or res.previous_checkin_timestamp).isoformat()
            if (res.entry_timestamp or res.previous_checkin_timestamp)
            else None,
        },
    )
    return res


@router.get("/scanner/history", response_model=List[CheckInLogOut])
def get_scan_history(
    event_id: Optional[UUID] = Query(None),
    limit: int = Query(50, ge=1, le=300),
    _: User = Depends(require_permission("entry:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(CheckIn)
        .options(
            selectinload(CheckIn.ticket).selectinload(Ticket.booking),
            selectinload(CheckIn.ticket).selectinload(Ticket.category),
            selectinload(CheckIn.scanner),
            selectinload(CheckIn.scanned_by),
        )
        .order_by(CheckIn.scanned_at.desc())
        .limit(limit)
    )
    if event_id:
        stmt = stmt.where(CheckIn.event_id == event_id)
    logs = db.scalars(stmt).all()
    return [_to_checkin_log_out(c) for c in logs]


@router.get("/scanner/live-stats/{event_id}", response_model=LiveEntryStatsOut)
def get_live_entry_stats(
    event_id: UUID,
    _: User = Depends(require_permission("entry:read")),
    db: Session = Depends(get_db),
):
    return build_live_entry_stats(db, event_id)


@router.get("/scanner/export-logs/{event_id}")
def export_entry_logs_csv(
    event_id: UUID,
    _: User = Depends(require_permission("entry:read")),
    db: Session = Depends(get_db),
):
    logs = db.scalars(
        select(CheckIn)
        .options(
            selectinload(CheckIn.ticket).selectinload(Ticket.booking),
            selectinload(CheckIn.ticket).selectinload(Ticket.category),
            selectinload(CheckIn.scanned_by),
        )
        .where(CheckIn.event_id == event_id)
        .order_by(CheckIn.scanned_at.desc())
    ).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Scanned At (UTC)",
            "Result",
            "Ticket ID",
            "Booking Ref",
            "Attendee Name",
            "Category",
            "Operator",
            "Gate",
            "Notes",
        ]
    )
    for log in logs:
        writer.writerow(
            [
                log.scanned_at.isoformat(),
                log.result,
                log.ticket.ticket_code if log.ticket else "",
                log.ticket.booking.booking_reference if (log.ticket and log.ticket.booking) else "",
                log.ticket.attendee_name if log.ticket else "",
                log.ticket.category.name if (log.ticket and log.ticket.category) else "",
                log.scanned_by.full_name if log.scanned_by else "",
                log.gate_name or "",
                log.notes or "",
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="entry_logs_{event_id}.csv"'},
    )


@router.get("/scanners", response_model=List[ScannerOut])
def list_scanners(
    _: User = Depends(require_permission("scanners:read")),
    db: Session = Depends(get_db),
):
    return db.scalars(select(Scanner).order_by(Scanner.created_at.desc())).all()


@router.post("/scanners", response_model=ScannerOut, status_code=status.HTTP_201_CREATED)
def create_scanner(
    payload: ScannerCreate,
    actor: User = Depends(require_permission("scanners:write")),
    db: Session = Depends(get_db),
):
    if db.scalar(select(Scanner).where(Scanner.device_identifier == payload.device_identifier)):
        raise ConflictError("Scanner device identifier already exists")
    scanner = Scanner(**payload.model_dump())
    db.add(scanner)
    db.flush()
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="scanner.create",
        entity_type="scanner",
        entity_id=str(scanner.id),
        new_values={"name": scanner.name, "device_identifier": scanner.device_identifier},
    )
    db.commit()
    db.refresh(scanner)
    return scanner


@router.patch("/scanners/{scanner_id}", response_model=ScannerOut)
def update_scanner(
    scanner_id: UUID,
    payload: ScannerUpdate,
    actor: User = Depends(require_permission("scanners:write")),
    db: Session = Depends(get_db),
):
    scanner = db.get(Scanner, scanner_id)
    if not scanner:
        raise NotFoundError("Scanner not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(scanner, k, v)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="scanner.update",
        entity_type="scanner",
        entity_id=str(scanner.id),
    )
    db.commit()
    db.refresh(scanner)
    return scanner


@router.websocket("/ws/events/{event_id}/entry")
async def entry_updates_websocket(
    websocket: WebSocket,
    event_id: UUID,
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    raw_token = token
    if not raw_token:
        auth_header = websocket.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    if not raw_token:
        db.close()
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        payload = decode_access_token(raw_token)
        user_id = UUID(str(payload.get("sub")))
    except Exception:
        db.close()
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    user = db.get(User, user_id)
    if not user or user.deleted_at is not None or not user.is_active:
        db.close()
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    perms = set(get_user_permissions(user))
    if not (user.role and user.role.name == "super_admin") and "entry:read" not in perms:
        db.close()
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # Release DB connection back to pool before entering long-lived WebSocket loop
    db.close()

    await live_entry_hub.connect(str(event_id), websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        live_entry_hub.disconnect(str(event_id), websocket)
