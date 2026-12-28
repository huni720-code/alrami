"""항목 하나에서 '언제 무엇이 있는지'를 계산한다. DB도 시계도 모르는 순수 함수."""
from calendar import monthrange
from dataclasses import dataclass
from datetime import date
from typing import Iterator, Optional

from app.core.clock import KST
from app.models.contract import Contract


def add_months(d: date, months: int) -> date:
    """월말 넘침은 그 달 말일로 맞춘다 (1/31 + 1개월 = 2/28)."""
    index = d.month - 1 + months
    year, month = d.year + index // 12, index % 12 + 1
    return date(year, month, min(d.day, monthrange(year, month)[1]))


def display_name(c: Contract) -> str:
    if c.name:
        return c.name
    return " ".join(p for p in (c.owner_label, c.provider, c.category) if p)


def fee_on(c: Contract, d: date) -> Optional[int]:
    """그 날짜에 내는 1회 금액. 할인 종료일 당일까지는 할인가."""
    if c.promo_end_date and c.fee_after_promo is not None and d > c.promo_end_date:
        return c.fee_after_promo
    return c.monthly_fee


def _first_payable(c: Contract) -> date:
    if c.start_date:
        return c.start_date
    created = c.created_at.astimezone(KST).date() if c.created_at.tzinfo else c.created_at.date()
    return created.replace(day=1)


def payment_dates(c: Contract, start: date, end: date) -> Iterator[date]:
    """start~end(양끝 포함)의 결제일."""
    if not c.pay_day or (c.pay_cycle == "yearly" and not c.pay_month):
        return
    lower = max(start, _first_payable(c))
    year, month = lower.year, lower.month
    while (year, month) <= (end.year, end.month):
        if c.pay_cycle != "yearly" or month == c.pay_month:
            d = date(year, month, min(c.pay_day, monthrange(year, month)[1]))
            if lower <= d <= end:
                yield d
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)


def next_payment(c: Contract, today: date) -> Optional[date]:
    return next(payment_dates(c, today, add_months(today, 13)), None)


@dataclass(frozen=True)
class Event:
    date: date
    type: str  # pay | end | promo
    contract: Contract
    amount: Optional[int]


def events_between(c: Contract, start: date, end: date) -> list[Event]:
    events = [Event(d, "pay", c, fee_on(c, d)) for d in payment_dates(c, start, end)]
    if c.end_date and start <= c.end_date <= end:
        events.append(Event(c.end_date, "end", c, None))
    if c.promo_end_date and start <= c.promo_end_date <= end:
        events.append(Event(c.promo_end_date, "promo", c, c.fee_after_promo))
    return events


def occurs_on(c: Contract, anchor: str, d: date) -> bool:
    """anchor가 가리키는 일이 d에 있는가."""
    if anchor == "end":
        return c.end_date == d
    if anchor == "promo":
        return c.promo_end_date == d
    return any(True for _ in payment_dates(c, d, d))
