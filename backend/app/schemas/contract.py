from datetime import date
from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Kind = Literal["contract", "subscription", "etc"]
Anchor = Literal["end", "pay", "promo"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]
Memo = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
# 연 1회 결제 금액까지 담는 상한. 만원 단위 오입력(×10000) 방지.
Won = Annotated[int, Field(ge=0, le=20_000_000)]


class ReminderIn(BaseModel):
    anchor: Anchor
    days_before: int = Field(ge=-60, le=365)  # 음수 = 지난 뒤
    at_time: str = Field(default="09:00", pattern=r"^([01]\d|2[0-3]):(00|30)$")
    is_on: bool = True


class ReminderOut(ReminderIn):
    id: int
    model_config = ConfigDict(from_attributes=True)


class _ItemFields(BaseModel):
    name: Optional[Name] = None
    memo: Optional[Memo] = None
    provider: Optional[Label] = None
    owner_label: Optional[Label] = None
    start_date: Optional[date] = None
    term_months: Optional[int] = Field(default=None, ge=1, le=120)
    end_date: Optional[date] = None   # 직접 입력 시 계산 생략
    monthly_fee: Optional[Won] = None
    pay_cycle: Optional[Literal["monthly", "yearly"]] = None
    pay_day: Optional[int] = Field(default=None, ge=1, le=31)
    pay_month: Optional[int] = Field(default=None, ge=1, le=12)
    promo_end_date: Optional[date] = None
    fee_after_promo: Optional[Won] = None
    penalty_fee: Optional[Won] = None
    device_subsidy: Optional[Won] = None
    accuracy: Optional[Literal["estimated", "confirmed"]] = None
    # 생략하면 만들 때 기본 알림이 붙고, 고칠 때는 그대로 둔다. 빈 배열은 '알림 없음'.
    reminders: Optional[List[ReminderIn]] = Field(default=None, max_length=10)


class ContractCreate(_ItemFields):
    kind: Kind = "contract"
    category: Label = Field(min_length=1)

    @model_validator(mode="after")
    def dates_present(self) -> "ContractCreate":
        has_end = self.end_date is not None or (self.start_date is not None and self.term_months is not None)
        if self.kind in ("contract", "etc") and not has_end:
            raise ValueError("날짜를 입력해 주세요.")
        if self.kind == "subscription" and self.pay_day is None:
            raise ValueError("결제일을 입력해 주세요.")
        if self.pay_cycle == "yearly" and self.pay_day is not None and self.pay_month is None:
            raise ValueError("1년에 한 번 내는 달을 골라 주세요.")
        return self


class ContractUpdate(_ItemFields):
    kind: Optional[Kind] = None
    category: Optional[Label] = Field(default=None, min_length=1)
    is_active: Optional[bool] = None
    decision: Optional[Literal["keep", "switch"]] = None


class ContractRenew(BaseModel):
    """끝난 약정을 새 약정으로 이어 간다. 아낀 금액은 서버가 계산."""
    provider: Optional[Label] = None
    monthly_fee: Optional[Won] = None
    start_date: date
    term_months: int = Field(ge=1, le=120)


class ContractResponse(BaseModel):
    id: int
    kind: str
    name: Optional[str]
    display_name: str
    memo: Optional[str]
    category: str
    provider: str
    owner_label: Optional[str]
    start_date: Optional[date]
    term_months: Optional[int]
    end_date: Optional[date]
    accuracy: str
    monthly_fee: Optional[int]
    current_fee: Optional[int]  # 할인 종료를 반영한 지금 금액
    pay_cycle: str
    pay_day: Optional[int]
    pay_month: Optional[int]
    next_payment_date: Optional[date]
    next_payment_amount: Optional[int]
    promo_end_date: Optional[date]
    fee_after_promo: Optional[int]
    penalty_fee: Optional[int]
    device_subsidy: Optional[int]
    is_active: bool
    left_label: Optional[str]  # '1년 11개월 남음'. 끝나는 날이 없으면 다음 결제일까지
    dday: Optional[int]    # 끝나는 날까지. 양수=남은 일수, 0=당일, 음수=지남
    status: Optional[str]  # 여유 | 점검 | 임박 | 지남 (백엔드 판정)
    decision: Optional[str] = None  # keep | switch | None
    reminders: List[ReminderOut]


class RenewResponse(BaseModel):
    contract: ContractResponse
    saving_annual: Optional[int]  # 양수=아낌, 음수=더 냄, None=금액을 몰라 계산 불가


class ProviderInfoResponse(BaseModel):
    provider: str
    short_number: Optional[str]
    center_number: Optional[str]
    app_name: Optional[str]
    check_path: Optional[str]
    category_hint: Optional[str]

    model_config = ConfigDict(from_attributes=True)
