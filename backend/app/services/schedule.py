"""항목 하나에서 '언제 무엇이 있는지'를 계산한다. DB도 시계도 모르는 순수 함수."""
from calendar import monthrange
from dataclasses import dataclass
from datetime import date
from typing import Iterable, Iterator, Optional

from app.core.clock import KST
from app.models.contract import Contract


def add_months(d: date, months: int) -> date:
    """월말 넘침은 그 달 말일로 맞춘다 (1/31 + 1개월 = 2/28)."""
    index = d.month - 1 + months
    year, month = d.year + index // 12, index % 12 + 1
    return date(year, month, min(d.day, monthrange(year, month)[1]))


def expiry_status(dday: int) -> str:
    """만료 임박도 4단계 라벨. 프론트 임계값 분산 방지 — 판정은 여기서만."""
    if dday < 0:
        return "지남"
    if dday <= 30:
        return "임박"
    if dday <= 90:
        return "점검"
    return "여유"


def left_label(d: date, today: date) -> str:
    """남은 기간을 읽기 쉽게. 두 달이 넘으면 '1년 11개월 남음'처럼 달로 센다."""
    days = (d - today).days
    if days < 0:
        return f"{-days}일 지남"
    if days < 2:
        return ("오늘", "내일")[days]
    if days <= 60:
        return f"{days}일 남음"
    months = (d.year - today.year) * 12 + d.month - today.month
    if add_months(today, months) > d:
        months -= 1
    years, rest = divmod(months, 12)
    return " ".join(p for p in (f"{years}년" if years else "", f"{rest}개월" if rest else "") if p) + " 남음"


# 비교 사이트를 안내할 수 있는 품목만. 이름에 분명히 적혀 있을 때만 알아본다.
_CATEGORY_WORDS = {"휴대폰": ("휴대폰", "핸드폰", "스마트폰", "아이폰", "갤럭시"), "인터넷": ("인터넷",), "TV": ("TV", "티비")}
GENERIC_CATEGORY = "약정"


def category_from_name(name: str) -> str:
    for category, words in _CATEGORY_WORDS.items():
        if any(w in name.upper() for w in words):
            return category
    return GENERIC_CATEGORY


def display_name(c: Contract) -> str:
    return c.name or " ".join(p for p in (c.provider, c.category) if p)


def owner_labels(items: Iterable[Contract]) -> list[str]:
    """적어 둔 집·사람 이름. 먼저 적은 순서."""
    return list(dict.fromkeys(c.owner_label for c in items if c.owner_label))


def full_name(c: Contract) -> str:
    """앱 밖(알림, 휴대폰 달력)에서 쓰는 이름. 누구 것인지까지 붙인다.

    '엄마집' 항목의 이름이 이미 '엄마 정수기'면 다시 붙이지 않는다.
    """
    name, owner = display_name(c), c.owner_label
    if not owner or name.split()[0] in (owner, owner.removesuffix("집")):
        return name
    return f"{owner} {name}"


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
