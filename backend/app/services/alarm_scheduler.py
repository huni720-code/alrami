import asyncio
import logging
from datetime import date, timezone, datetime

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.admin_log import AdminLog
from app.models.contract import Contract
from app.models.user import User
from app.models.user_profile import UserProfile
from app.services.notification import send_email, send_kakao_alimtalk

logger = logging.getLogger(__name__)
_scheduler = BackgroundScheduler(timezone="Asia/Seoul")

# 통신 카테고리 (휴대폰/인터넷/TV) — D+7 메시지 분기용
_TELECOM_CATS = {"휴대폰", "인터넷", "TV"}


# ──────────────────────────────────────────────────────────────
# 헬퍼
# ──────────────────────────────────────────────────────────────

def _already_notified(db, action: str, target_id: int, target_type: str = "user") -> bool:
    """오늘 같은 (action, target_type, target_id) 로그가 있으면 True."""
    today_start = datetime.combine(date.today(), datetime.min.time()).replace(tzinfo=timezone.utc)
    return (
        db.query(AdminLog)
        .filter(
            AdminLog.action == action,
            AdminLog.target_type == target_type,
            AdminLog.target_id == target_id,
            AdminLog.created_at >= today_start,
        )
        .first()
        is not None
    )


def _record_log(
    db,
    action: str,
    target_id: int,
    detail: dict,
    target_type: str = "user",
    performed_by: int | None = None,
) -> None:
    log = AdminLog(
        action=action,
        target_type=target_type,
        target_id=target_id,
        detail=detail,
        performed_by=performed_by or target_id,
    )
    db.add(log)
    db.commit()


def _run_async(coro) -> None:
    asyncio.run(coro)


# ──────────────────────────────────────────────────────────────
# 작업 1: 30분마다 — 항목별 알림 (app/services/reminders.py)
# ──────────────────────────────────────────────────────────────

def job_reminders() -> None:
    from app.services.reminders import run_due_reminders  # noqa: PLC0415

    db = SessionLocal()
    try:
        sent = run_due_reminders(db)
        if sent:
            logger.info("[SCHEDULER] 항목별 알림 %s건 발송", sent)
    except Exception as exc:
        logger.exception("[SCHEDULER] job_reminders 오류: %s", exc)
    finally:
        db.close()


# ──────────────────────────────────────────────────────────────
# 작업 2: 매월 25일 오전 9시 — 카드 실적 리마인더
# ──────────────────────────────────────────────────────────────

def job_card_performance() -> None:
    db = SessionLocal()
    try:
        try:
            from app.models.user_card import UserCard          # noqa: PLC0415
            from app.models.card_transaction import CardTransaction  # noqa: PLC0415
        except ImportError:
            logger.warning("[SCHEDULER] UserCard/CardTransaction 모델 미생성 — 카드 실적 알림 건너뜀")
            return

        today = date.today()
        cards = (
            db.query(UserCard)
            .filter(UserCard.performance_target.isnot(None))
            .all()
        )

        from sqlalchemy import func  # noqa: PLC0415
        user_card_map: dict[int, list] = {}
        for card in cards:
            user_card_map.setdefault(card.user_id, []).append(card)

        for user_id, user_cards in user_card_map.items():
            user = db.query(User).filter(User.id == user_id, User.is_active == True).first()  # noqa: E712
            if not user:
                continue

            lines = []
            any_below_target = False
            for card in user_cards:
                total = (
                    db.query(func.coalesce(func.sum(CardTransaction.amount), 0))
                    .filter(
                        CardTransaction.user_card_id == card.id,
                        CardTransaction.transaction_date >= date(today.year, today.month, 1),
                        CardTransaction.transaction_date <= today,
                    )
                    .scalar()
                ) or 0
                shortage = max(0, card.performance_target - total)
                if shortage > 0:
                    any_below_target = True
                lines.append(
                    f"<tr><td>{card.name}</td>"
                    f"<td>{total:,}원</td>"
                    f"<td>{card.performance_target:,}원</td>"
                    f"<td>{'달성' if shortage == 0 else f'{shortage:,}원 부족'}</td></tr>"
                )

            if not any_below_target:
                continue

            subject = "[만기톡] 카드 실적 마감이 얼마 남지 않았어요"
            body_html = (
                f"<h2>안녕하세요, {user.username}님!</h2>"
                "<p>이번 달 카드 실적을 확인해 보세요.</p>"
                '<table border="1" cellpadding="6" style="border-collapse:collapse">'
                "<tr><th>카드</th><th>현재 실적</th><th>목표</th><th>상태</th></tr>"
                f"{''.join(lines)}"
                "</table>"
                f'<p><a href="{settings.SERVICE_URL}/my-cards">카드 실적 자세히 보기 →</a></p>'
            )
            if user.email:
                _run_async(send_email(user.email, subject, body_html))

    except OperationalError as exc:
        logger.warning("[SCHEDULER] job_card_performance DB 오류 (테이블 미생성 가능): %s", exc)
    except Exception as exc:
        logger.exception("[SCHEDULER] job_card_performance 오류: %s", exc)
    finally:
        db.close()


# ──────────────────────────────────────────────────────────────
# 작업 3: 매월 1일 오전 8시 — 월간 절약 리포트
# ──────────────────────────────────────────────────────────────

def job_monthly_report() -> None:
    from sqlalchemy import func  # noqa: PLC0415
    from app.models.expense import Expense  # noqa: PLC0415

    today = date.today()
    if today.month == 1:
        last_year, last_month = today.year - 1, 12
    else:
        last_year, last_month = today.year, today.month - 1

    import calendar  # noqa: PLC0415
    last_day = calendar.monthrange(last_year, last_month)[1]
    period_start = date(last_year, last_month, 1)
    period_end = date(last_year, last_month, last_day)

    db = SessionLocal()
    try:
        users = (
            db.query(User)
            .join(UserProfile, UserProfile.user_id == User.id)
            .filter(User.is_active == True, UserProfile.onboarding_completed == True)  # noqa: E712
            .all()
        )

        for user in users:
            total_expense = (
                db.query(func.coalesce(func.sum(Expense.amount), 0))
                .filter(
                    Expense.user_id == user.id,
                    Expense.expense_date >= datetime.combine(period_start, datetime.min.time()),
                    Expense.expense_date <= datetime.combine(period_end, datetime.max.time()),
                )
                .scalar()
            ) or 0

            achieved_cards = 0
            try:
                from app.models.user_card import UserCard            # noqa: PLC0415
                from app.models.card_transaction import CardTransaction  # noqa: PLC0415
                cards = db.query(UserCard).filter(UserCard.user_id == user.id).all()
                for card in cards:
                    if card.performance_target:
                        ct = (
                            db.query(func.coalesce(func.sum(CardTransaction.amount), 0))
                            .filter(
                                CardTransaction.user_card_id == card.id,
                                CardTransaction.transaction_date >= period_start,
                                CardTransaction.transaction_date <= period_end,
                            )
                            .scalar()
                        ) or 0
                        if ct >= card.performance_target:
                            achieved_cards += 1
            except (ImportError, OperationalError):
                pass

            subject = f"[만기톡] {last_year}년 {last_month}월 절약 현황 리포트"
            body_html = (
                f"<h2>안녕하세요, {user.username}님!</h2>"
                f"<h3>{last_year}년 {last_month}월 지출 요약</h3>"
                '<table border="1" cellpadding="6" style="border-collapse:collapse">'
                "<tr><th>항목</th><th>내용</th></tr>"
                f"<tr><td>총 지출액</td><td>{int(total_expense):,}원</td></tr>"
                f"<tr><td>카드 실적 달성</td><td>{achieved_cards}개</td></tr>"
                "</table>"
                f'<p><a href="{settings.SERVICE_URL}/dashboard">만기톡 대시보드에서 자세히 보기 →</a></p>'
            )
            if user.email:
                _run_async(send_email(user.email, subject, body_html))

    except Exception as exc:
        logger.exception("[SCHEDULER] job_monthly_report 오류: %s", exc)
    finally:
        db.close()


# ──────────────────────────────────────────────────────────────
# 작업 4: 매일 오전 9:30 — 약정 만료 7일 후 "갈아탔어요?" 후속
# ──────────────────────────────────────────────────────────────
#
# 대상: is_active=True 인 통신(휴대폰/인터넷/TV) 약정 중 end_date == 오늘 - 7일
# 조건: 해당 contract_id 에 대한 switch_log 가 없는 경우에만 발송
# 채널: 카카오 알림톡 → 키 없으면 이메일 fallback
# 주: _TELECOM_CATS 는 파일 상단에 정의됨


def job_switch_followup() -> None:
    from datetime import timedelta  # noqa: PLC0415
    from app.models.contract_switch_log import ContractSwitchLog  # noqa: PLC0415

    today = date.today()
    # D+10: D+7 정보성 만기 알림(job_contract_dday)과 같은 날 2건 발송되는 것을 피해 3일 간격
    target_date = today - timedelta(days=10)
    db = SessionLocal()
    try:
        contracts = (
            db.query(Contract)
            .filter(
                Contract.end_date == target_date,
                Contract.is_active == True,  # noqa: E712
            )
            .all()
        )

        for c in contracts:
            if c.category not in _TELECOM_CATS:
                continue

            # '이대로 둘게요'(keep) 결정 시 갈아탔어요 후속도 건너뜀
            if getattr(c, "decision", None) == "keep":
                continue

            already_answered = (
                db.query(ContractSwitchLog)
                .filter(ContractSwitchLog.contract_id == c.id)
                .first()
            )
            if already_answered:
                continue

            action = "alarm.switch_followup"
            if _already_notified(db, action, c.id, target_type="contract"):
                logger.info("[SCHEDULER] switch_followup 중복 건너뜀 contract_id=%s", c.id)
                continue

            user = (
                db.query(User)
                .filter(User.id == c.user_id, User.is_active == True)  # noqa: E712
                .first()
            )
            if not user:
                continue

            recipient_phone = getattr(user, "phone", None) or user.email or f"user#{user.id}"
            variables = {
                "username": user.username,
                "category": c.category,
                "provider": c.provider,
                "link": f"{settings.SERVICE_URL}/dashboard",
            }

            _run_async(
                send_kakao_alimtalk(
                    recipient_phone,
                    settings.KAKAO_SWITCH_FOLLOWUP_TEMPLATE_CODE,
                    variables,
                )
            )

            # 이메일 — DEV FALLBACK ONLY (알림톡 키 없을 때만). 사용자 노출 채널은 카톡 단일.
            # email None(전화번호 단독 가입)이면 건너뜀.
            if not settings.KAKAO_ALIMTALK_KEY and user.email:
                subject = f"[만기톡] {c.provider} {c.category} — 갈아탔어요?"
                body_html = (
                    f"<h2>안녕하세요, {user.username}님!</h2>"
                    f"<p>{c.provider} {c.category} 약정이 만료된 지 7일이 지났어요.</p>"
                    f"<p>혹시 이미 갈아타셨나요? 앱에서 알려주시면 얼마나 아꼈는지 기록해드릴게요.</p>"
                    f'<p><a href="{settings.SERVICE_URL}/dashboard">갈아탔어요 응답하기 →</a></p>'
                )
                _run_async(send_email(user.email, subject, body_html))

            _record_log(
                db,
                action,
                target_id=c.id,
                detail={
                    "user_id": user.id,
                    "category": c.category,
                    "provider": c.provider,
                    "end_date": str(c.end_date),
                },
                target_type="contract",
                performed_by=user.id,
            )
            logger.info(
                "[SCHEDULER] switch_followup 발송 user_id=%s contract_id=%s",
                user.id, c.id,
            )

    except Exception as exc:
        logger.exception("[SCHEDULER] job_switch_followup 오류: %s", exc)
    finally:
        db.close()


# ──────────────────────────────────────────────────────────────
# 스케줄러 시작 / 종료
# ──────────────────────────────────────────────────────────────

def start_scheduler() -> None:
    # 알림 시각이 30분 단위라 그때만 돈다. 켜질 때 한 번 더 돌아 꺼져 있던 동안의 알림을 챙긴다.
    _scheduler.add_job(job_reminders, "cron", minute="0,30", id="reminders", max_instances=1, coalesce=True)
    _scheduler.add_job(job_reminders, id="reminders_startup")
    _scheduler.add_job(job_switch_followup, "cron", hour=9, minute=30, id="switch_followup")
    # FROZEN: card_performance and monthly_report jobs suspended (code preserved)
    # _scheduler.add_job(job_card_performance, "cron", day=25, hour=9, minute=0, id="card_performance")
    # _scheduler.add_job(job_monthly_report,   "cron", day=1,  hour=8, minute=0, id="monthly_report")
    _scheduler.start()
    logger.info("[SCHEDULER] 알림 스케줄러 시작됨 (reminders, switch_followup)")


def stop_scheduler() -> None:
    if _scheduler.running:
        _scheduler.shutdown(wait=False)
        logger.info("[SCHEDULER] 알림 스케줄러 종료됨")
