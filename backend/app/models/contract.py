from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base


class Contract(Base):
    __tablename__ = "contracts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # contract(약정: 끝나는 날이 있음) | subscription(구독: 매달·매년 결제) | etc(직접 정한 날짜)
    kind = Column(String, nullable=False, default="contract", server_default="contract")
    name = Column(String, nullable=True)        # 사용자가 정한 이름. 없으면 라벨+회사+품목으로 표시
    memo = Column(String, nullable=True)        # 알림에 함께 보여줄 메모
    category = Column(String, nullable=False)   # 휴대폰/인터넷/TV/정수기/… 또는 직접 입력
    provider = Column(String, nullable=False)
    start_date = Column(Date, nullable=True)    # 이관 데이터는 없을 수 있음
    term_months = Column(Integer, nullable=True)
    # 결제 1회 금액. pay_cycle이 yearly면 1년에 한 번 내는 금액.
    monthly_fee = Column(Integer, nullable=True)
    pay_cycle = Column(String, nullable=False, default="monthly", server_default="monthly")  # monthly | yearly
    pay_day = Column(Integer, nullable=True)    # 1~31. 그 달에 없는 날이면 말일로 처리
    pay_month = Column(Integer, nullable=True)  # yearly일 때만 1~12
    promo_end_date = Column(Date, nullable=True)     # 이 날까지 monthly_fee(할인가)
    fee_after_promo = Column(Integer, nullable=True)  # 할인이 끝난 뒤 금액
    penalty_fee = Column(Integer, nullable=True)
    device_subsidy = Column(Integer, nullable=True)
    end_date = Column(Date, nullable=True)      # 항상 백엔드 계산/저장. 구독은 없을 수 있음
    accuracy = Column(String, nullable=False, default="estimated")  # estimated | confirmed
    owner_label = Column(String, nullable=True)  # 누구 것인지: 우리집/엄마집/아들 등 자유롭게
    decision = Column(String, nullable=True)  # keep(이대로 둘게요) | switch | None — keep이면 재알림 억제
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    user = relationship("User", back_populates="contracts")
    reminders = relationship(
        "ContractReminder",
        back_populates="contract",
        cascade="all, delete-orphan",
        order_by="ContractReminder.id",
    )
