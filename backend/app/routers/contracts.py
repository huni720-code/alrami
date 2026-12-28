from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.core.clock import today_kst
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.contract import Contract
from app.models.contract_switch_log import ContractSwitchLog
from app.models.provider_info import ProviderInfo
from app.models.reminder import ContractReminder
from app.models.user import User
from app.schemas.contract import (
    ContractCreate, ContractRenew, ContractResponse, ContractUpdate, ProviderInfoResponse,
    ReminderIn, RenewResponse,
)
from app.services.schedule import (
    GENERIC_CATEGORY, add_months, category_from_name, display_name, fee_on, left_label, next_payment, owner_labels,
)

router = APIRouter(prefix="/contracts", tags=["약정"])


def _dday(end_date: date) -> int:
    return (end_date - today_kst()).days


def _status(dday: int) -> str:
    """만료 임박도 4단계 라벨. 프론트 임계값 분산 방지 — 판정은 여기서만."""
    if dday < 0:
        return "지남"
    if dday <= 30:
        return "임박"
    if dday <= 90:
        return "점검"
    return "여유"


_PLAIN_FIELDS = (
    "id", "kind", "name", "memo", "category", "provider", "owner_label", "start_date", "term_months",
    "end_date", "accuracy", "monthly_fee", "pay_cycle", "pay_day", "pay_month", "promo_end_date",
    "fee_after_promo", "penalty_fee", "device_subsidy", "is_active", "decision", "reminders",
)


def _to_response(c: Contract) -> dict:
    today = today_kst()
    dday = _dday(c.end_date) if c.end_date else None
    next_pay = next_payment(c, today)
    return {
        **{f: getattr(c, f) for f in _PLAIN_FIELDS},
        "display_name": display_name(c),
        "current_fee": fee_on(c, today),
        "next_payment_date": next_pay,
        "next_payment_amount": fee_on(c, next_pay) if next_pay else None,
        "dday": dday,
        "left_label": left_label(c.end_date or next_pay, today) if c.end_date or next_pay else None,
        "status": _status(dday) if dday is not None else None,
    }


def _default_reminders(c: Contract) -> List[ReminderIn]:
    out = []
    if c.end_date:
        out += [ReminderIn(anchor="end", days_before=d) for d in ((30, 7) if c.kind == "contract" else (1,))]
    if c.kind == "subscription":
        out.append(ReminderIn(anchor="pay", days_before=1))
    if c.promo_end_date:
        out.append(ReminderIn(anchor="promo", days_before=3))
    return out


def _set_reminders(c: Contract, reminders: List[ReminderIn]) -> None:
    """바뀐 것만 갈아 끼운다. 그대로인 알림의 발송 기록을 지키기 위해서."""
    wanted = {(r.anchor, r.days_before, r.at_time): r.is_on for r in reminders}
    for existing in list(c.reminders):
        key = (existing.anchor, existing.days_before, existing.at_time)
        if key in wanted:
            existing.is_on = wanted.pop(key)
        else:
            c.reminders.remove(existing)
    for (anchor, days, at), is_on in wanted.items():
        c.reminders.append(ContractReminder(anchor=anchor, days_before=days, at_time=at, is_on=is_on))


def _own(db: Session, contract_id: int, user: User) -> Contract:
    contract = db.query(Contract).filter(Contract.id == contract_id, Contract.user_id == user.id).first()
    if not contract:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없어요.")
    return contract


# ── 종료일 미리 계산 (DB 저장 없음, 가입 전에도 쓴다) ──────────────────────────────
# 주의: /{contract_id} 파라미터 라우트보다 먼저 등록해야 충돌 없음

@router.get("/estimate")
def estimate_contract(
    start_date: date = Query(...),
    term_months: int = Query(..., ge=1, le=120),
):
    end = add_months(start_date, term_months)
    return {"end_date": str(end), "dday": _dday(end)}


# ── 적어 둔 집·사람 (입력할 때 고르기용) ─────────────────────────

@router.get("/owners", response_model=List[str])
def list_owners(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return owner_labels(
        db.query(Contract).filter(Contract.user_id == current_user.id, Contract.is_active.is_(True)).order_by(Contract.id)
    )


# ── 약정 확인 도우미 (provider_info) ─────────────────────────────

@router.get("/provider-info", response_model=List[ProviderInfoResponse])
def list_provider_info(
    provider: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(ProviderInfo)
    if provider:
        q = q.filter(ProviderInfo.provider.ilike(f"%{provider}%"))
    return q.order_by(ProviderInfo.provider).all()


# ── 약정 목록 ─────────────────────────────────────────────────

@router.get("", response_model=List[ContractResponse])
def list_contracts(
    active_only: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Contract).options(selectinload(Contract.reminders)).filter(Contract.user_id == current_user.id)
    if active_only:
        q = q.filter(Contract.is_active == True)  # noqa: E712
    contracts = q.order_by(Contract.end_date.asc().nulls_last(), Contract.id).all()
    return [_to_response(c) for c in contracts]


# ── 하나 보기 ─────────────────────────────────────────────────

@router.get("/{contract_id}", response_model=ContractResponse)
def get_contract(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _to_response(_own(db, contract_id, current_user))


# ── 추가 ─────────────────────────────────────────────────────

@router.post("", response_model=ContractResponse, status_code=status.HTTP_201_CREATED)
def create_contract(
    body: ContractCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    data = body.model_dump(exclude={"reminders"})
    data["name"] = data["name"] or None
    data["owner_label"] = data["owner_label"] or None
    data["provider"] = data["provider"] or ""
    data["pay_cycle"] = data["pay_cycle"] or "monthly"
    # 직접 고른 날짜면 확정, 가입일+기간으로 계산했으면 추정
    data["accuracy"] = data["accuracy"] or ("confirmed" if body.end_date else "estimated")
    if body.end_date is None and body.start_date and body.term_months:
        data["end_date"] = add_months(body.start_date, body.term_months)

    if data["category"] == GENERIC_CATEGORY:
        data["category"] = category_from_name(data["name"] or "")

    contract = Contract(user_id=current_user.id, is_active=True, **data)
    _set_reminders(contract, body.reminders if body.reminders is not None else _default_reminders(contract))
    db.add(contract)
    db.commit()
    db.refresh(contract)
    return _to_response(contract)


# ── 수정 ─────────────────────────────────────────────────────

@router.patch("/{contract_id}", response_model=ContractResponse)
def update_contract(
    contract_id: int,
    body: ContractUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    contract = _own(db, contract_id, current_user)
    data = body.model_dump(exclude_unset=True, exclude={"reminders"})
    # 비울 수 없는 칸에 null이 오면 '바꾸지 않음'으로 본다.
    for field in ("kind", "category", "provider", "pay_cycle", "accuracy", "is_active"):
        if field in data and data[field] is None:
            del data[field]
    for field in ("name", "owner_label"):
        if field in data:
            data[field] = data[field] or None
    if data.get("name") and data.get("category", contract.category) == GENERIC_CATEGORY:
        data["category"] = category_from_name(data["name"])
    prev_end = contract.end_date

    for field, value in data.items():
        setattr(contract, field, value)
    # 날짜를 직접 고르지 않고 가입일·기간만 바꿨으면 종료일을 다시 계산
    if data.get("end_date") is None and (data.get("start_date") or data.get("term_months")):
        if contract.start_date and contract.term_months:
            contract.end_date = add_months(contract.start_date, contract.term_months)

    if contract.kind in ("contract", "etc") and contract.end_date is None:
        raise HTTPException(status_code=422, detail="날짜를 입력해 주세요.")
    if contract.kind == "subscription" and contract.pay_day is None:
        raise HTTPException(status_code=422, detail="결제일을 입력해 주세요.")
    if contract.pay_cycle == "yearly" and contract.pay_day and not contract.pay_month:
        raise HTTPException(status_code=422, detail="1년에 한 번 내는 달을 골라 주세요.")

    # 재약정(만기일 이동) 시 결정 초기화 — 새 주기는 다시 지켜봐야 함.
    # 단, 이번 요청에서 decision을 명시했으면 존중.
    if contract.end_date != prev_end and "decision" not in data:
        contract.decision = None
    if body.reminders is not None:
        _set_reminders(contract, body.reminders)

    contract.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(contract)
    return _to_response(contract)


# ── 새 약정으로 이어 가기 ─────────────────────────────────────

@router.post("/{contract_id}/renew", response_model=RenewResponse)
def renew_contract(
    contract_id: int,
    body: ContractRenew,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c = _own(db, contract_id, current_user)
    old_fee = fee_on(c, today_kst())
    per_year = 1 if c.pay_cycle == "yearly" else 12
    saving = (old_fee - body.monthly_fee) * per_year if old_fee is not None and body.monthly_fee is not None else None
    provider = c.provider if body.provider is None else body.provider
    db.add(ContractSwitchLog(
        user_id=current_user.id, contract_id=c.id, category=c.category, provider=provider,
        switched=True,
        # 요금이 오른 재약정은 '아낀 돈' 합계에 넣지 않는다.
        estimated_saving_annual=saving if saving and saving > 0 else None,
    ))
    c.provider = provider
    if body.monthly_fee is not None:
        c.monthly_fee = body.monthly_fee
        c.promo_end_date = c.fee_after_promo = None
    c.start_date, c.term_months = body.start_date, body.term_months
    c.end_date = add_months(body.start_date, body.term_months)
    c.accuracy = "confirmed"
    c.decision = None
    c.penalty_fee = c.device_subsidy = None
    c.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(c)
    return {"contract": _to_response(c), "saving_annual": saving}


# ── 삭제 ─────────────────────────────────────────────────────

@router.delete("/{contract_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contract(
    contract_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.delete(_own(db, contract_id, current_user))
    db.commit()
