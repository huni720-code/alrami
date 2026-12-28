import secrets
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from typing import List, Optional

import holidays
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session, selectinload

from app.core.clock import today_kst
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.contract import Contract
from app.models.user import User
from app.services.ics import build_feed
from app.services.schedule import Event, add_months, display_name, events_between, expiry_status, fee_on, left_label, owner_labels

router = APIRouter(prefix="/calendar", tags=["캘린더"])

UPCOMING_DAYS = 60
UPCOMING_LIMIT = 8


class CalendarEvent(BaseModel):
    date: date
    type: str           # pay | end | promo
    item_id: int
    kind: str
    name: str
    owner: Optional[str]
    category: str
    amount: Optional[int]
    days_left: int
    left_label: str
    status: Optional[str]  # 끝나는 날만. 여유 | 점검 | 임박 | 지남


class Holiday(BaseModel):
    date: date
    name: str


class MonthResponse(BaseModel):
    today: date
    year: int
    month: int
    total: int                 # 이 달에 나가는 돈 합계
    remaining: Optional[int]   # 오늘 이후 남은 금액. 이번 달을 볼 때만
    after_promo_total: Optional[int]  # 지금 할인이 모두 끝나면 매달 나갈 돈. 할인 중인 항목이 없으면 None
    undated_count: int         # 결제일을 몰라 합계에만 들어간 항목 수
    item_count: int
    owners: List[str]          # 적어 둔 집·사람. 고르기 단추용
    owner: Optional[str]       # 지금 골라 보는 집·사람. None이면 전체
    events: List[CalendarEvent]
    upcoming: List[CalendarEvent]
    holidays: List[Holiday]


@lru_cache(maxsize=16)
def _holidays(year: int) -> dict:
    return dict(holidays.KR(years=year, language="ko").items())


def _active(db: Session, user: User) -> List[Contract]:
    return (
        db.query(Contract)
        .options(selectinload(Contract.reminders))
        .filter(Contract.user_id == user.id, Contract.is_active.is_(True))
        .order_by(Contract.id)
        .all()
    )


def _event_out(e: Event, today: date) -> CalendarEvent:
    return CalendarEvent(
        date=e.date, type=e.type, item_id=e.contract.id, kind=e.contract.kind, name=display_name(e.contract),
        owner=e.contract.owner_label,
        category=e.contract.category, amount=e.amount, days_left=(e.date - today).days,
        left_label=left_label(e.date, today),
        status=expiry_status((e.date - today).days) if e.type == "end" else None,
    )


# 같은 날이면 끝나는 일을 결제보다 먼저 보여준다.
_ORDER = {"end": 0, "promo": 1, "pay": 2}


def _collect(items: List[Contract], start: date, end: date, today: date) -> List[CalendarEvent]:
    found = [e for c in items for e in events_between(c, start, end)]
    return [_event_out(e, today) for e in sorted(found, key=lambda e: (e.date, _ORDER[e.type], e.contract.id))]


def _undated_monthly(c: Contract) -> bool:
    return c.pay_cycle == "monthly" and not c.pay_day and c.monthly_fee is not None


@router.get("", response_model=MonthResponse)
def month_view(
    year: int = Query(..., ge=2020, le=2045),
    month: int = Query(..., ge=1, le=12),
    owner: Optional[str] = Query(None, max_length=20),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = today_kst()
    first, last = date(year, month, 1), date(year, month, monthrange(year, month)[1])
    items = _active(db, current_user)
    owners = owner_labels(items)
    # 마지막 항목을 지웠거나 이름을 바꿔 없어진 집이면 전체를 보여준다.
    owner = owner if owner in owners else None
    if owner:
        items = [c for c in items if c.owner_label == owner]
    events = _collect(items, first, last, today)

    undated = [c for c in items if _undated_monthly(c)]
    pays = [e for e in events if e.type == "pay"]
    total = sum(e.amount or 0 for e in pays) + sum(fee_on(c, last) or 0 for c in undated)

    in_promo = [
        c for c in items
        if c.promo_end_date and c.fee_after_promo is not None and c.promo_end_date >= today
    ]
    after_promo = None
    if in_promo:
        # 매달 내는 돈끼리만 비교. 1년에 한 번 내는 항목은 달마다 섞이면 헷갈려서 뺀다.
        monthly = [c for c in items if c.pay_cycle == "monthly"]
        if any(c.pay_cycle == "monthly" for c in in_promo):
            after_promo = sum(
                (c.fee_after_promo if c in in_promo else fee_on(c, today)) or 0 for c in monthly
            )

    return MonthResponse(
        today=today, year=year, month=month, total=total,
        remaining=sum(e.amount or 0 for e in pays if e.date >= today)
        if (year, month) == (today.year, today.month) else None,
        after_promo_total=after_promo,
        undated_count=len(undated), item_count=len(items), events=events,
        owners=owners, owner=owner,
        upcoming=_collect(items, today, today + timedelta(days=UPCOMING_DAYS), today)[:UPCOMING_LIMIT],
        holidays=[Holiday(date=d, name=n) for d, n in sorted(_holidays(year).items()) if d.month == month],
    )


# ── 휴대폰 기본 캘린더에 연결 (.ics 구독) ──────────────────────

class FeedResponse(BaseModel):
    token: Optional[str]


@router.get("/feed", response_model=FeedResponse)
def get_feed(current_user: User = Depends(get_current_user)):
    return {"token": current_user.calendar_token}


@router.post("/feed", response_model=FeedResponse)
def turn_on_feed(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not current_user.calendar_token:
        current_user.calendar_token = secrets.token_urlsafe(24)
        db.commit()
    return {"token": current_user.calendar_token}


@router.delete("/feed", response_model=FeedResponse)
def turn_off_feed(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    current_user.calendar_token = None
    db.commit()
    return {"token": None}


@router.get("/feed/{token}.ics")
def feed(token: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.calendar_token == token, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=404, detail="없는 주소예요.")
    today = today_kst()
    start, end = today.replace(day=1), add_months(today, 12)
    events = [e for c in _active(db, user) for e in events_between(c, start, end)]
    # 먼 미래의 종료일도 달력에는 미리 보이게
    events += [
        Event(c.end_date, "end", c, None)
        for c in _active(db, user) if c.end_date and c.end_date > end
    ]
    return Response(
        build_feed(events, datetime.now(timezone.utc)),
        media_type="text/calendar; charset=utf-8",
        headers={"Cache-Control": "private, max-age=3600"},
    )
