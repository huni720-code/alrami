from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.clock import today_kst
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.contract import Contract
from app.models.reminder import OutboundClick
from app.models.user import User

router = APIRouter(prefix="/offers", tags=["바꿀 때 볼 곳"])

# 확인한 곳만 넣는다. 제휴를 맺으면 is_affiliate=True로 바꾸고, 화면에 '제휴'가 함께 표시된다.
# 순서는 사용자에게 유리한 순(중립 비교 먼저). 수수료 순으로 바꾸지 말 것.
_SMARTCHOICE = {
    "key": "smartchoice", "name": "스마트초이스", "url": "https://www.smartchoice.or.kr",
    "description": "통신사업자연합회가 운영하는 요금 비교", "is_affiliate": False,
}
_MOYO = {
    "key": "moyo", "name": "모요", "url": "https://www.moyoplan.com",
    "description": "알뜰폰 요금제 비교", "is_affiliate": False,
}
OFFERS = {
    "휴대폰": [_SMARTCHOICE, _MOYO],
    "인터넷": [_SMARTCHOICE],
    "TV": [_SMARTCHOICE],
}


class Offer(BaseModel):
    key: str
    name: str
    url: str
    description: str
    is_affiliate: bool


class ClickRequest(BaseModel):
    contract_id: int
    offer_key: str


def offers_for(category: str) -> list:
    return OFFERS.get(category, [])


@router.get("", response_model=List[Offer])
def list_offers(category: str, current_user: User = Depends(get_current_user)):  # noqa: ARG001
    return offers_for(category)


@router.post("/click", status_code=status.HTTP_204_NO_CONTENT)
def record_click(
    body: ClickRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c: Optional[Contract] = db.query(Contract).filter(
        Contract.id == body.contract_id, Contract.user_id == current_user.id
    ).first()
    if not c or body.offer_key not in {o["key"] for o in offers_for(c.category)}:
        raise HTTPException(status_code=404, detail="없는 링크예요.")
    db.add(OutboundClick(
        user_id=current_user.id, category=c.category, offer_key=body.offer_key,
        dday=(c.end_date - today_kst()).days if c.end_date else None,
    ))
    db.commit()
