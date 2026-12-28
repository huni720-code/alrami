"""calendar items, per-item reminders, web push, outbound clicks

Revision ID: a9b0c1d2e3f4
Revises: f7a8b9c0d1e2
Create Date: 2026-12-28 00:00:00.000000

기존 약정은 그대로 두고, 사용자별 공통 알림 시점(alarm_days)을 항목별 알림으로 옮긴다.
"""
import json
from datetime import datetime, timezone
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a9b0c1d2e3f4"
down_revision: Union[str, Sequence[str], None] = "f7a8b9c0d1e2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("contracts", sa.Column("kind", sa.String(), nullable=False, server_default="contract"))
    op.add_column("contracts", sa.Column("name", sa.String(), nullable=True))
    op.add_column("contracts", sa.Column("memo", sa.String(), nullable=True))
    op.add_column("contracts", sa.Column("pay_cycle", sa.String(), nullable=False, server_default="monthly"))
    op.add_column("contracts", sa.Column("pay_day", sa.Integer(), nullable=True))
    op.add_column("contracts", sa.Column("pay_month", sa.Integer(), nullable=True))
    op.add_column("contracts", sa.Column("promo_end_date", sa.Date(), nullable=True))
    op.add_column("contracts", sa.Column("fee_after_promo", sa.Integer(), nullable=True))
    op.alter_column("contracts", "end_date", existing_type=sa.Date(), nullable=True)

    op.add_column("users", sa.Column("calendar_token", sa.String(), nullable=True))
    op.create_index("ix_users_calendar_token", "users", ["calendar_token"], unique=True)

    reminders = op.create_table(
        "contract_reminders",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("contract_id", sa.Integer(), sa.ForeignKey("contracts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("anchor", sa.String(), nullable=False),
        sa.Column("days_before", sa.Integer(), nullable=False),
        sa.Column("at_time", sa.String(), nullable=False),
        sa.Column("is_on", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_contract_reminders_id", "contract_reminders", ["id"])
    op.create_index("ix_contract_reminders_contract_id", "contract_reminders", ["contract_id"])
    op.create_table(
        "reminder_sends",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reminder_id", sa.Integer(), sa.ForeignKey("contract_reminders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("occurs_on", sa.Date(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("channel", sa.String(), nullable=True),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("reminder_id", "occurs_on", name="uq_reminder_occurrence"),
    )
    op.create_index("ix_reminder_sends_id", "reminder_sends", ["id"])
    op.create_table(
        "push_subscriptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("endpoint", sa.Text(), nullable=False, unique=True),
        sa.Column("p256dh", sa.String(), nullable=False),
        sa.Column("auth", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_push_subscriptions_id", "push_subscriptions", ["id"])
    op.create_index("ix_push_subscriptions_user_id", "push_subscriptions", ["user_id"])
    op.create_table(
        "outbound_clicks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("category", sa.String(), nullable=False),
        sa.Column("offer_key", sa.String(), nullable=False),
        sa.Column("dday", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_outbound_clicks_id", "outbound_clicks", ["id"])
    op.create_index("ix_outbound_clicks_user_id", "outbound_clicks", ["user_id"])

    bind = op.get_bind()
    now = datetime.now(timezone.utc)
    rows = bind.execute(sa.text(
        "SELECT c.id, p.alarm_days FROM contracts c LEFT JOIN user_profiles p ON p.user_id = c.user_id"
    )).fetchall()
    batch = []
    for contract_id, raw in rows:
        days = None
        if raw:
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list) and all(isinstance(d, int) for d in parsed):
                    days = parsed
            except ValueError:
                pass
        for d in ([30, 7, 0, -7] if days is None else days):
            batch.append({"contract_id": contract_id, "anchor": "end", "days_before": d,
                          "at_time": "09:00", "is_on": True, "created_at": now})
    if batch:
        op.bulk_insert(reminders, batch)


def downgrade() -> None:
    op.drop_table("outbound_clicks")
    op.drop_table("push_subscriptions")
    op.drop_table("reminder_sends")
    op.drop_table("contract_reminders")
    op.drop_index("ix_users_calendar_token", table_name="users")
    op.drop_column("users", "calendar_token")
    # 끝나는 날이 없는 구독은 이전 구조에 담을 수 없다.
    op.execute("DELETE FROM contracts WHERE end_date IS NULL")
    op.alter_column("contracts", "end_date", existing_type=sa.Date(), nullable=False)
    for col in ("fee_after_promo", "promo_end_date", "pay_month", "pay_day", "pay_cycle", "memo", "name", "kind"):
        op.drop_column("contracts", col)
