import hmac

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.services.reminders import run_due_reminders

router = APIRouter(prefix="/internal", include_in_schema=False)


@router.post("/reminders")
def trigger_reminders(x_cron_secret: str = Header(default=""), db: Session = Depends(get_db)):
    """잠드는 무료 서버용. 외부 크론이 30분마다 부르면 깨어나면서 알림을 보낸다. 중복 발송은 없다."""
    if not settings.CRON_SECRET or not hmac.compare_digest(x_cron_secret.encode(), settings.CRON_SECRET.encode()):
        raise HTTPException(status_code=404)
    return {"sent": run_due_reminders(db)}
