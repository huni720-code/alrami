from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.reminder import PushSubscription
from app.models.user import User
from app.services.push import is_allowed_endpoint, push_enabled, send_push

router = APIRouter(prefix="/push", tags=["휴대폰 알림"])


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class SubscribeRequest(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: PushKeys


class UnsubscribeRequest(BaseModel):
    endpoint: str


class PushStatus(BaseModel):
    available: bool            # 서버에 키가 있는가
    public_key: Optional[str]
    device_count: int


@router.get("/status", response_model=PushStatus)
def push_status(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return {
        "available": push_enabled(),
        "public_key": settings.VAPID_PUBLIC_KEY if push_enabled() else None,
        "device_count": db.query(PushSubscription).filter(PushSubscription.user_id == current_user.id).count(),
    }


@router.post("/subscribe", status_code=status.HTTP_204_NO_CONTENT)
def subscribe(
    body: SubscribeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not is_allowed_endpoint(body.endpoint):
        raise HTTPException(status_code=422, detail="지원하지 않는 브라우저예요.")
    sub = db.query(PushSubscription).filter(PushSubscription.endpoint == body.endpoint).first()
    if sub is None:
        sub = PushSubscription(endpoint=body.endpoint)
        db.add(sub)
    # 한 기기에서 계정을 바꾸면 알림도 새 계정으로 옮긴다.
    sub.user_id, sub.p256dh, sub.auth = current_user.id, body.keys.p256dh, body.keys.auth
    db.commit()


@router.post("/unsubscribe", status_code=status.HTTP_204_NO_CONTENT)
def unsubscribe(
    body: UnsubscribeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(PushSubscription).filter(
        PushSubscription.endpoint == body.endpoint, PushSubscription.user_id == current_user.id
    ).delete()
    db.commit()


@router.post("/test")
def test_push(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    sent = send_push(db, current_user.id, "알림이 잘 켜졌어요", "정해 둔 날에 이렇게 알려드릴게요.")
    if not sent:
        raise HTTPException(status_code=502, detail="알림을 보내지 못했어요. 알림을 껐다가 다시 켜 주세요.")
    return {"sent": sent}
