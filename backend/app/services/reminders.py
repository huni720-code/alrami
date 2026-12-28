"""항목별 알림 발송. 30분마다(그리고 서버가 켜질 때) run_due_reminders()가 돈다."""
import asyncio
import html
import logging
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.clock import KST, now_kst
from app.core.config import settings
from app.models.contract import Contract
from app.models.reminder import ContractReminder, PushSubscription, ReminderSend
from app.models.user import User
from app.services.notification import send_email, send_kakao_alimtalk
from app.services.push import push_enabled, send_push
from app.services.schedule import display_name, fee_on, occurs_on

logger = logging.getLogger(__name__)
MAX_ATTEMPTS = 3
# 이보다 오래 '보내는 중'이면 발송 도중 서버가 죽은 것으로 본다.
STALE_SENDING = timedelta(minutes=10)


def _when(delta: int) -> str:
    if delta == 0:
        return "오늘"
    if delta == 1:
        return "내일"
    return f"{delta}일 뒤" if delta > 0 else f"{-delta}일 전에"


def build_message(c: Contract, anchor: str, day: date, today: date) -> tuple[str, str]:
    name, delta = display_name(c), (day - today).days
    md = f"{day.month}월 {day.day}일"
    if anchor == "end":
        if c.kind == "etc":
            title = f"{name}, {_when(delta)}예요" if delta >= 0 else f"{name}, {_when(delta)} 지났어요"
            body = md
        else:
            title = f"{name}, {_when(delta)} 끝나요" if delta >= 0 else f"{name}, {_when(delta)} 끝났어요"
            body = f"약정 종료일 {md}" + (" (추정)" if c.accuracy == "estimated" else "")
    elif anchor == "promo":
        title = f"{name} 할인, {_when(delta)} 끝나요" if delta >= 0 else f"{name} 할인이 끝났어요"
        body = f"{md}까지 할인"
        if c.fee_after_promo is not None:
            body += f", 그 뒤로 {c.fee_after_promo:,}원"
    else:
        amount = fee_on(c, day)
        title = f"{name}, {_when(delta)} 결제돼요" if delta >= 0 else f"{name}, {_when(delta)} 결제됐어요"
        body = md + (f" {amount:,}원" if amount is not None else "")
    if c.memo:
        body += f"\n{c.memo}"
    return title, body


def _deliver(db: Session, user: User, c: Contract, r: ContractReminder, day: date, today: date) -> tuple[str, str | None]:
    """(status, channel). 푸시를 켰으면 푸시, 아니면 알림톡, 그것도 없으면 이메일."""
    title, body = build_message(c, r.anchor, day, today)
    tried = False
    if push_enabled() and db.query(PushSubscription.id).filter(PushSubscription.user_id == user.id).first():
        tried = True
        if send_push(db, user.id, title, body, f"/items/{c.id}"):
            return "sent", "push"
    if settings.KAKAO_ALIMTALK_KEY and settings.KAKAO_SENDER_KEY and user.phone and r.anchor == "end":
        delta = (day - today).days
        ok = asyncio.run(send_kakao_alimtalk(user.phone, settings.KAKAO_CONTRACT_TEMPLATE_CODE, {
            "username": user.username, "category": c.category, "provider": display_name(c),
            "end_date": day.strftime("%Y년 %m월 %d일"),
            "dday": "D-Day" if delta == 0 else f"D-{delta}" if delta > 0 else f"D+{-delta}",
            "message": body, "link": f"{settings.SERVICE_URL}/items/{c.id}",
        }))
        if ok:
            return "sent", "kakao"
        tried = True
    if settings.SENDGRID_API_KEY and user.email:
        link = f"{settings.SERVICE_URL}/items/{c.id}"
        ok = asyncio.run(send_email(
            user.email, f"[만기톡] {title}",
            f"<h2>{html.escape(title)}</h2><p>{html.escape(body).replace(chr(10), '<br>')}</p>"
            f'<p><a href="{link}">만기톡에서 보기</a></p>',
        ))
        if ok:
            return "sent", "email"
        tried = True
    return ("failed" if tried else "no_channel"), None


def _claim(db: Session, r: ContractReminder, day: date) -> ReminderSend | None:
    """이 알림을 내가 보내도 되면 기록을 선점한다. 이미 보냈거나 다른 서버가 보내는 중이면 None."""
    row = (
        db.query(ReminderSend)
        .filter(ReminderSend.reminder_id == r.id, ReminderSend.occurs_on == day)
        .with_for_update(skip_locked=True)
        .first()
    )
    if row:
        stale = row.status == "sending" and datetime.now(timezone.utc) - row.created_at > STALE_SENDING
        if not (row.status == "failed" or stale) or row.attempts >= MAX_ATTEMPTS:
            db.rollback()
            return None
        row.attempts += 1
        row.status = "sending"
        row.created_at = datetime.now(timezone.utc)
    else:
        row = ReminderSend(reminder_id=r.id, occurs_on=day, status="sending", attempts=1)
        db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return None
    return row


def run_due_reminders(db: Session, now: datetime | None = None) -> int:
    """지금 보내야 할 알림을 보내고 성공 건수를 돌려준다.

    어제 것까지 보므로 서버가 잠깐 꺼져 있었어도 놓치지 않는다.
    """
    now = (now or now_kst()).astimezone(KST)
    today = now.date()
    sent = 0
    reminder_ids = [
        row.id for row in
        db.query(ContractReminder.id)
        .join(Contract)
        .join(User, User.id == Contract.user_id)
        .filter(ContractReminder.is_on.is_(True), Contract.is_active.is_(True), User.is_active.is_(True))
        .all()
    ]
    for rid in reminder_ids:
        try:
            r = db.query(ContractReminder).options(joinedload(ContractReminder.contract)).get(rid)
            if r is None:
                continue
            c = r.contract
            if r.anchor == "end" and c.decision == "keep":
                continue
            hour, minute = map(int, r.at_time.split(":"))
            for send_day in (today - timedelta(days=1), today):
                due_at = datetime.combine(send_day, time(hour, minute), KST)
                # 방금 만든 알림의 '이미 지난 시각' 분은 보내지 않는다.
                if due_at > now or due_at < r.created_at:
                    continue
                day = send_day + timedelta(days=r.days_before)
                if not occurs_on(c, r.anchor, day):
                    continue
                row = _claim(db, r, day)
                if row is None:
                    continue
                row.status, row.channel = _deliver(db, c.user, c, r, day, today)
                db.commit()
                sent += row.status == "sent"
        except Exception:
            db.rollback()
            logger.exception("[REMINDER] 처리 실패 reminder_id=%s", rid)
    return sent
