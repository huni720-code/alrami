"""휴대폰·PC 알림(웹 푸시)."""
import json
import logging
from urllib.parse import urlparse

from pywebpush import WebPushException, webpush
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.reminder import PushSubscription

logger = logging.getLogger(__name__)

# 구독 주소는 브라우저가 보내는 값이라, 서버가 아무 주소로나 요청하지 않도록 실제 푸시 서비스만 허용.
PUSH_HOSTS = (
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "push.apple.com",
    "notify.windows.com",
)


def push_enabled() -> bool:
    return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY)


def is_allowed_endpoint(endpoint: str) -> bool:
    url = urlparse(endpoint)
    host = url.hostname or ""
    return url.scheme == "https" and any(host == h or host.endswith("." + h) for h in PUSH_HOSTS)


def send_push(db: Session, user_id: int, title: str, body: str, path: str = "/calendar") -> int:
    """켜 둔 모든 기기로 보내고 성공한 기기 수를 돌려준다. 사라진 기기는 지운다."""
    if not push_enabled():
        return 0
    payload = json.dumps({"title": title, "body": body, "path": path}, ensure_ascii=False)
    sent = 0
    for sub in db.query(PushSubscription).filter(PushSubscription.user_id == user_id).all():
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=60 * 60 * 24,
                timeout=10,
            )
            sent += 1
        except WebPushException as exc:
            if exc.response is not None and exc.response.status_code in (404, 410):
                db.delete(sub)
                db.commit()
            else:
                logger.error("[PUSH] 발송 실패 sub=%s: %s", sub.id, exc)
        except Exception as exc:  # 한 기기의 네트워크 오류가 다른 기기를 막지 않게
            logger.error("[PUSH] 발송 오류 sub=%s: %s", sub.id, exc)
    return sent
