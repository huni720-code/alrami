from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def _now():
    return datetime.now(timezone.utc)


class ContractReminder(Base):
    """항목마다 사용자가 직접 정하는 알림. 개수 제한은 스키마에서."""
    __tablename__ = "contract_reminders"

    id = Column(Integer, primary_key=True, index=True)
    contract_id = Column(Integer, ForeignKey("contracts.id", ondelete="CASCADE"), nullable=False, index=True)
    anchor = Column(String, nullable=False)        # end(끝나는 날) | pay(결제일) | promo(할인 끝나는 날)
    days_before = Column(Integer, nullable=False)  # 7=일주일 전, 0=당일, -7=일주일 뒤
    at_time = Column(String, nullable=False, default="09:00")  # 한국 시간 HH:MM (30분 단위)
    is_on = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)

    contract = relationship("Contract", back_populates="reminders")


class ReminderSend(Base):
    """발송 기록. (알림, 해당 날짜)당 한 줄이라 서버가 두 대여도 두 번 보내지 않는다."""
    __tablename__ = "reminder_sends"
    __table_args__ = (UniqueConstraint("reminder_id", "occurs_on", name="uq_reminder_occurrence"),)

    id = Column(Integer, primary_key=True, index=True)
    reminder_id = Column(Integer, ForeignKey("contract_reminders.id", ondelete="CASCADE"), nullable=False)
    occurs_on = Column(Date, nullable=False)
    status = Column(String, nullable=False)   # sending | sent | failed | no_channel
    channel = Column(String, nullable=True)   # push | kakao | email
    attempts = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)


class PushSubscription(Base):
    """웹 푸시를 켠 기기."""
    __tablename__ = "push_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    endpoint = Column(Text, nullable=False, unique=True)
    p256dh = Column(String, nullable=False)
    auth = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)

    user = relationship("User", back_populates="push_subscriptions")


class OutboundClick(Base):
    """'바꿀 때 볼 곳' 링크를 누른 기록. 제휴 협상에 쓸 실제 수요 근거."""
    __tablename__ = "outbound_clicks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    category = Column(String, nullable=False)
    offer_key = Column(String, nullable=False)
    dday = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)
