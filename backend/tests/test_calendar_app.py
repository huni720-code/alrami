import base64
import json
import os
import threading
from datetime import date, datetime, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer

import http_ece
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from conftest import sign_up

from app.core.clock import KST, today_kst
from app.models.contract import Contract
from app.models.reminder import ContractReminder, PushSubscription, ReminderSend
from app.models.user import User
from app.services import reminders as rem
from app.services.ics import _fold, _trigger
from app.services.schedule import add_months, category_from_name, fee_on, full_name, left_label, payment_dates


def make(client, **kw):
    body = {"kind": "subscription", "category": "OTT", "name": "넷플릭스", "monthly_fee": 13500, "pay_day": 15} | kw
    res = client.post("/api/contracts", json=body)
    assert res.status_code == 201, res.text
    return res.json()


# ── 날짜 계산 ───────────────────────────────────────────────

def item(**kw):
    base = dict(kind="subscription", category="x", provider="", pay_cycle="monthly",
                start_date=date(2026, 1, 1), monthly_fee=1000)
    return Contract(**(base | kw))


def test_pay_day_31_falls_on_month_end():
    days = list(payment_dates(item(pay_day=31), date(2027, 1, 1), date(2027, 4, 30)))
    assert days == [date(2027, 1, 31), date(2027, 2, 28), date(2027, 3, 31), date(2027, 4, 30)]


def test_yearly_payment_once_a_year():
    c = item(pay_day=3, pay_month=5, pay_cycle="yearly")
    assert list(payment_dates(c, date(2026, 1, 1), date(2027, 12, 31))) == [date(2026, 5, 3), date(2027, 5, 3)]


def test_no_payment_before_start():
    c = item(pay_day=10, start_date=date(2026, 3, 11))
    assert next(payment_dates(c, date(2026, 1, 1), date(2026, 12, 31))) == date(2026, 4, 10)


def test_promo_price_includes_last_day():
    c = item(monthly_fee=1000, fee_after_promo=7900, promo_end_date=date(2026, 9, 1))
    assert (fee_on(c, date(2026, 9, 1)), fee_on(c, date(2026, 9, 2))) == (1000, 7900)


def test_add_months_clamps():
    assert add_months(date(2027, 1, 31), 1) == date(2027, 2, 28)
    assert add_months(date(2026, 12, 15), 24) == date(2028, 12, 15)


# ── 항목 이름·알림 ───────────────────────────────────────────

def test_custom_name_and_reminders_roundtrip(me):
    c = make(me, name="엄마 정수기", kind="contract", category="정수기", end_date="2027-05-20",
             memo="해지는 한 달 전에 전화",
             reminders=[{"anchor": "end", "days_before": 45, "at_time": "20:30"},
                        {"anchor": "pay", "days_before": 0}])
    assert c["display_name"] == "엄마 정수기"
    assert [(r["anchor"], r["days_before"], r["at_time"]) for r in c["reminders"]] == [
        ("end", 45, "20:30"), ("pay", 0, "09:00")]
    kept = c["reminders"][0]["id"]
    res = me.patch(f"/api/contracts/{c['id']}", json={
        "name": "  ", "reminders": [{"anchor": "end", "days_before": 45, "at_time": "20:30", "is_on": False}]}).json()
    assert res["display_name"] == "정수기"
    assert [(r["id"], r["is_on"]) for r in res["reminders"]] == [(kept, False)]


def test_default_and_empty_reminders(me):
    assert [r["days_before"] for r in make(me, kind="contract", end_date="2030-01-01")["reminders"]] == [30, 7]
    assert [r["anchor"] for r in make(me)["reminders"]] == ["pay"]
    assert make(me, reminders=[])["reminders"] == []


@pytest.mark.parametrize("bad", [
    {"pay_day": None}, {"pay_day": 32}, {"kind": "contract"}, {"pay_cycle": "yearly"}, {"name": "가" * 31},
    {"reminders": [{"anchor": "pay", "days_before": 1, "at_time": "09:10"}]},
])
def test_rejects_bad_input(me, bad):
    body = {"kind": "subscription", "category": "OTT", "pay_day": 15} | bad
    assert me.post("/api/contracts", json=body).status_code == 422


def test_cannot_touch_other_users_items(client, me):
    c = make(me)
    other = sign_up(client, "01055556666")
    h = {"Authorization": f"Bearer {other}"}
    assert me.get(f"/api/contracts/{c['id']}", headers=h).status_code == 404
    assert me.patch(f"/api/contracts/{c['id']}", json={"name": "x"}, headers=h).status_code == 404
    assert me.delete(f"/api/contracts/{c['id']}", headers=h).status_code == 404


def test_renew_moves_end_date_and_counts_saving(me):
    c = make(me, kind="contract", category="인터넷", provider="KT", end_date="2026-12-01", monthly_fee=40000)
    res = me.post(f"/api/contracts/{c['id']}/renew", json={
        "provider": "SKT", "monthly_fee": 30000, "start_date": "2026-12-28", "term_months": 36}).json()
    assert res["saving_annual"] == 120000
    assert (res["contract"]["end_date"], res["contract"]["provider"]) == ("2029-12-28", "SKT")
    assert me.get("/api/switch-logs/summary").json() == {"switch_count": 1, "total_saving_annual": 120000}


# ── 캘린더 ──────────────────────────────────────────────────

def test_month_totals_and_events(me):
    make(me, name="멜론", monthly_fee=1000, pay_day=1, promo_end_date="2099-01-05", fee_after_promo=7900)
    make(me, name="인터넷", kind="contract", category="인터넷", monthly_fee=30000, pay_day=None, end_date="2098-07-17")
    make(me, name="연간", monthly_fee=99000, pay_cycle="yearly", pay_month=3, pay_day=9)
    today = today_kst()
    year = today.year + 1
    m = me.get("/api/calendar", params={"year": year, "month": 3}).json()
    assert m["total"] == 1000 + 30000 + 99000
    assert m["undated_count"] == 1
    assert m["after_promo_total"] == 7900 + 30000
    assert [(e["name"], e["date"]) for e in m["events"]] == [("멜론", f"{year}-03-01"), ("연간", f"{year}-03-09")]
    assert m["remaining"] is None
    assert f"{year}-03-01" in [h["date"] for h in m["holidays"]]
    now = me.get("/api/calendar", params={"year": today.year, "month": today.month}).json()
    assert now["remaining"] is not None and now["today"] == str(today)


def test_ics_feed(client, me):
    end = today_kst() + timedelta(days=40)
    make(me, name="엄마, 정수기", kind="contract", category="정수기", end_date=str(end), pay_day=None,
         reminders=[{"anchor": "end", "days_before": 7, "at_time": "09:00"}])
    token = me.post("/api/calendar/feed").json()["token"]
    res = client.get(f"/api/calendar/feed/{token}.ics", headers={"Authorization": ""})
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/calendar")
    assert "SUMMARY:엄마\\, 정수기 끝나는 날\r\n" in res.text
    assert f"DTSTART;VALUE=DATE:{end:%Y%m%d}\r\n" in res.text
    assert "TRIGGER:-P6DT15H\r\n" in res.text
    me.delete("/api/calendar/feed")
    assert client.get(f"/api/calendar/feed/{token}.ics").status_code == 404


def test_ics_helpers():
    assert _trigger(0, "09:00") == "PT9H"
    assert _trigger(1, "00:00") == "-P1D"
    assert _trigger(-7, "09:30") == "P7DT9H30M"
    folded = _fold("SUMMARY:" + "가" * 60)
    assert all(len(line.encode()) <= 75 for line in folded.split("\r\n"))
    assert folded.replace("\r\n ", "") == "SUMMARY:" + "가" * 60


# ── 알림 발송 ────────────────────────────────────────────────

def at(d, hhmm="09:00"):
    h, m = map(int, hhmm.split(":"))
    return datetime(d.year, d.month, d.day, h, m, tzinfo=KST)


def backdate(db):
    db.query(ContractReminder).update({"created_at": datetime(2020, 1, 1, tzinfo=KST)})
    db.commit()


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(rem, "_deliver", lambda db, u, c, r, day, today: (
        sent.append(rem.build_message(c, r.anchor, day, today)) or ("sent", "push")))
    return sent


def test_reminder_fires_once_at_chosen_time(me, db, outbox):
    make(me, name="엄마 정수기", kind="contract", category="정수기", end_date="2027-05-20", pay_day=None, memo="전화하기",
         reminders=[{"anchor": "end", "days_before": 10, "at_time": "20:30"}])
    backdate(db)
    d = date(2027, 5, 10)
    assert rem.run_due_reminders(db, at(d, "20:00")) == 0
    assert rem.run_due_reminders(db, at(d, "20:30")) == 1
    assert rem.run_due_reminders(db, at(d, "21:00")) == 0
    assert rem.run_due_reminders(db, at(d + timedelta(days=1), "20:30")) == 0
    assert outbox == [("엄마 정수기, 10일 뒤 끝나요", "끝나는 날 5월 20일\n전화하기")]


def test_missed_reminder_is_caught_up_next_day(me, db, outbox):
    make(me, pay_day=15, start_date="2026-01-01", reminders=[{"anchor": "pay", "days_before": 1}])
    backdate(db)
    assert rem.run_due_reminders(db, at(date(2027, 3, 15), "08:00")) == 1
    assert outbox == [("넷플릭스, 오늘 결제돼요", "3월 15일 13,500원")]


def test_new_reminder_does_not_fire_for_past_time(me, db, outbox):
    today = today_kst()
    make(me, kind="etc", name="여권", pay_day=None, end_date=str(today),
         reminders=[{"anchor": "end", "days_before": 0, "at_time": "00:00"}])
    assert rem.run_due_reminders(db) == 0


def test_off_keep_and_deleted_items_stay_silent(me, db, outbox):
    r = [{"anchor": "end", "days_before": 0}]
    make(me, kind="contract", end_date="2027-05-20", pay_day=None, reminders=[r[0] | {"is_on": False}])
    keep = make(me, kind="contract", end_date="2027-05-20", pay_day=None, reminders=r)
    me.patch(f"/api/contracts/{keep['id']}", json={"decision": "keep"})
    gone = make(me, kind="contract", end_date="2027-05-20", pay_day=None, reminders=r)
    me.delete(f"/api/contracts/{gone['id']}")
    backdate(db)
    assert rem.run_due_reminders(db, at(date(2027, 5, 20))) == 0


def test_failed_send_is_retried_then_given_up(me, db, monkeypatch):
    make(me, kind="contract", end_date="2027-05-20", pay_day=None, reminders=[{"anchor": "end", "days_before": 0}])
    backdate(db)
    monkeypatch.setattr(rem, "_deliver", lambda *a: ("failed", None))
    for hour in ("09:00", "09:30", "10:00", "10:30"):
        rem.run_due_reminders(db, at(date(2027, 5, 20), hour))
    row = db.query(ReminderSend).one()
    assert (row.status, row.attempts) == ("failed", 3)


def test_real_push_is_encrypted_and_readable(me, db, vapid, monkeypatch):
    """가짜 푸시 서버로 실제 전송까지: 브라우저처럼 복호화해 문구를 확인한다."""
    got = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            got.append((self.headers["Authorization"], self.rfile.read(int(self.headers["Content-Length"]))))
            self.send_response(410 if self.path == "/gone" else 201)
            self.end_headers()

        def log_message(self, *a):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    base = f"http://127.0.0.1:{server.server_port}"
    key, secret = ec.generate_private_key(ec.SECP256R1()), os.urandom(16)
    pub = key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()  # noqa: E731
    uid = db.query(User.id).scalar()
    for path in ("/ok", "/gone"):
        db.add(PushSubscription(user_id=uid, endpoint=base + path, p256dh=b64(pub), auth=b64(secret)))
    db.commit()
    make(me, name="엄마 정수기", kind="contract", end_date="2027-05-20", pay_day=None,
         reminders=[{"anchor": "end", "days_before": 7}])
    backdate(db)
    assert rem.run_due_reminders(db, at(date(2027, 5, 13))) == 1
    server.shutdown()
    auth, body = got[0]
    assert auth.startswith("vapid t=")
    msg = json.loads(http_ece.decrypt(body, private_key=key, auth_secret=secret, version="aes128gcm"))
    assert msg["title"] == "엄마 정수기, 7일 뒤 끝나요"
    # 앱을 지운 기기(410)는 목록에서 빠진다
    assert db.query(PushSubscription).count() == 1


def test_push_endpoint_allowlist(me):
    keys = {"p256dh": "a", "auth": "b"}
    for url, code in (("https://fcm.googleapis.com/fcm/send/x", 204), ("https://web.push.apple.com/x", 204),
                      ("http://169.254.169.254/", 422), ("https://fcm.googleapis.com.evil.com/x", 422)):
        assert me.post("/api/push/subscribe", json={"endpoint": url, "keys": keys}).status_code == code


# ── 계정 ────────────────────────────────────────────────────

def test_estimate_works_before_sign_up(client):
    res = client.get("/api/contracts/estimate", params={"start_date": "2026-12-28", "term_months": 24})
    assert res.json()["end_date"] == "2028-12-28"
    assert client.get("/api/contracts/provider-info").status_code == 200
    assert client.get("/api/contracts").status_code == 401
    assert client.get("/api/contracts/owners").status_code == 401


@pytest.mark.parametrize("day,expected", [
    (date(2026, 12, 28), "오늘"), (date(2026, 12, 29), "내일"), (date(2027, 2, 26), "60일 남음"),
    (date(2027, 2, 27), "1개월 남음"), (date(2027, 3, 28), "3개월 남음"), (date(2028, 12, 27), "1년 11개월 남음"),
    (date(2028, 12, 28), "2년 남음"), (date(2026, 12, 20), "8일 지남"),
])
def test_left_label(day, expected):
    assert left_label(day, date(2026, 12, 28)) == expected


def test_category_comes_only_from_clear_names(me):
    assert [category_from_name(n) for n in ("아들 핸드폰", "엄마집 인터넷", "거실 tv", "쿠폰 만료", "정수기")] == [
        "휴대폰", "인터넷", "TV", "약정", "약정"]
    c = make(me, kind="contract", category="약정", name="아들 핸드폰", end_date="2030-01-01", pay_day=None)
    assert c["category"] == "휴대폰"
    assert me.patch(f"/api/contracts/{c['id']}", json={"name": "엄마 인터넷", "category": "약정"}).json()["category"] == "인터넷"


def test_switch_from_end_date_to_monthly(me):
    c = make(me, kind="contract", category="약정", name="멜론", end_date="2030-01-01", pay_day=None)
    res = me.patch(f"/api/contracts/{c['id']}", json={
        "kind": "subscription", "category": "구독", "end_date": None, "start_date": None, "term_months": None,
        "pay_day": 5, "pay_cycle": "monthly"}).json()
    assert (res["end_date"], res["pay_day"], res["kind"]) == (None, 5, "subscription")


def test_phone_only_register_works(client):
    res = client.post("/api/auth/register", json={"phone": "01099998888", "username": "길동", "password": "password1"})
    assert res.status_code == 201 and res.json()["email"] is None


def test_withdraw_really_deletes(me, db):
    make(me)
    assert me.delete("/api/users/me").status_code == 204
    assert (db.query(User).count(), db.query(Contract).count(), db.query(ContractReminder).count()) == (0, 0, 0)


def test_cron_endpoint_needs_secret(client, monkeypatch):
    from app.core.config import settings
    assert client.post("/api/internal/reminders").status_code == 404
    monkeypatch.setattr(settings, "CRON_SECRET", "s3")
    assert client.post("/api/internal/reminders", headers={"X-Cron-Secret": "no"}).status_code == 404
    assert client.post("/api/internal/reminders", headers={"X-Cron-Secret": "s3"}).json() == {"sent": 0}


def test_offers_are_plain_links(me):
    offers = me.get("/api/offers", params={"category": "휴대폰"}).json()
    assert [o["key"] for o in offers] == ["smartchoice", "moyo"]
    assert me.get("/api/offers", params={"category": "정수기"}).json() == []


def test_owner_filters_calendar_and_totals(me):
    make(me, name="넷플릭스", owner_label="우리집", monthly_fee=10000)
    make(me, name="정수기", owner_label="엄마집", monthly_fee=30000)
    make(me, name="멜론", monthly_fee=5000)
    t = add_months(today_kst(), 1)
    q = {"year": t.year, "month": t.month}
    everything = me.get("/api/calendar", params=q).json()
    assert (everything["total"], everything["owner"], everything["owners"]) == (45000, None, ["우리집", "엄마집"])
    mom = me.get("/api/calendar", params=q | {"owner": "엄마집"}).json()
    assert (mom["total"], mom["item_count"], mom["owners"]) == (30000, 1, ["우리집", "엄마집"])
    assert {e["name"] for e in mom["events"] + mom["upcoming"]} == {"정수기"}
    # 없는 집을 고르면 빈 달력이 아니라 전체
    assert me.get("/api/calendar", params=q | {"owner": "이모집"}).json()["item_count"] == 3


def test_owner_can_be_cleared_and_is_private(me, client):
    c = make(me, owner_label=" 아들 ")
    assert me.get("/api/contracts/owners").json() == ["아들"]
    assert me.patch(f"/api/contracts/{c['id']}", json={"owner_label": ""}).json()["owner_label"] is None
    assert me.get("/api/contracts/owners").json() == []
    make(me, owner_label="아들")
    other = sign_up(client, "01055556666")
    assert client.get("/api/contracts/owners", headers={"Authorization": f"Bearer {other}"}).json() == []


@pytest.mark.parametrize("owner,name,expected", [
    ("엄마집", "정수기", "엄마집 정수기"),
    ("엄마집", "엄마 정수기", "엄마 정수기"),
    ("아들", "아들 휴대폰", "아들 휴대폰"),
    ("우리집", "우리은행 적금", "우리집 우리은행 적금"),
    (None, "넷플릭스", "넷플릭스"),
])
def test_alert_says_whose(owner, name, expected):
    assert full_name(item(owner_label=owner, name=name)) == expected
    title, _ = rem.build_message(item(owner_label=owner, name=name, end_date=date(2027, 1, 8), accuracy="confirmed", kind="contract"),
                                 "end", date(2027, 1, 8), date(2027, 1, 1))
    assert title == f"{expected}, 7일 뒤 끝나요"


def test_admin_stats_for_admin_only(me, db):
    make(me)
    assert me.get("/api/admin/stats").status_code == 403
    db.query(User).update({User.is_admin: True})
    db.commit()
    stats = me.get("/api/admin/stats")
    assert stats.status_code == 200
    assert stats.json()["contracts_active"] == 1
    assert {"push_devices", "reminders_sent_30d"} <= stats.json().keys()


def test_calendar_marks_how_close_the_end_is(me):
    today = today_kst()
    make(me, kind="contract", category="약정", name="가까운 약정", end_date=str(today), pay_day=None)
    events = me.get("/api/calendar", params={"year": today.year, "month": today.month}).json()["events"]
    assert [(e["name"], e["status"]) for e in events if e["type"] == "end"] == [("가까운 약정", "임박")]
