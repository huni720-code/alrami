from typing import List

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.deps import get_current_user
from app.models.user import User

router = APIRouter(prefix="/offers", tags=["바꿀 때 볼 곳"])

# 확인한 곳만 넣는다. 수수료를 받지 않는 단순 안내다.
_SMARTCHOICE = {
    "key": "smartchoice", "name": "스마트초이스", "url": "https://www.smartchoice.or.kr",
    "description": "통신사업자연합회가 운영하는 요금 비교",
}
_MOYO = {
    "key": "moyo", "name": "모요", "url": "https://www.moyoplan.com",
    "description": "알뜰폰 요금제 비교",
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


@router.get("", response_model=List[Offer])
def list_offers(category: str, current_user: User = Depends(get_current_user)):  # noqa: ARG001
    return OFFERS.get(category, [])
