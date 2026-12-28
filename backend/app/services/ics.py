"""휴대폰 기본 캘린더용 .ics (RFC 5545). 알림 시각도 VALARM으로 넣는다."""
from datetime import datetime, timedelta
from typing import Iterable

from app.services.schedule import Event, display_name

_LABEL = {"end": "끝나는 날", "promo": "할인 끝", "pay": "결제"}


def _escape(text: str) -> str:
    text = text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return text.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\\n")


def _fold(line: str) -> str:
    """한 줄 75바이트 제한. 한글이 중간에 잘리지 않게 글자 단위로 접는다."""
    out, size = [], 0
    for ch in line:
        width = len(ch.encode())
        if size + width > 74:
            out.append("\r\n ")
            size = 1
        out.append(ch)
        size += width
    return "".join(out)


def _trigger(days_before: int, at_time: str) -> str:
    """종일 일정의 시작(그날 0시) 기준 알림 시각."""
    hour, minute = map(int, at_time.split(":"))
    minutes = -days_before * 1440 + hour * 60 + minute
    sign, minutes = ("-" if minutes < 0 else ""), abs(minutes)
    days, rest = divmod(minutes, 1440)
    h, m = divmod(rest, 60)
    if not days and not h and not m:
        return "PT0M"
    time_part = (f"{h}H" if h else "") + (f"{m}M" if m else "")
    return f"{sign}P" + (f"{days}D" if days else "") + (f"T{time_part}" if time_part else "")


def build_feed(events: Iterable[Event], now: datetime) -> str:
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mangitalk//calendar//KO", "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH", "X-WR-CALNAME:만기톡", "X-WR-TIMEZONE:Asia/Seoul",
        "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H",
    ]
    for e in events:
        c = e.contract
        label = display_name(c) if (e.type == "end" and c.kind == "etc") else f"{display_name(c)} {_LABEL[e.type]}"
        details = []
        if e.type == "pay" and e.amount is not None:
            details.append(f"{e.amount:,}원")
        if e.type == "promo" and e.amount is not None:
            details.append(f"이후 {e.amount:,}원")
        if c.memo:
            details.append(c.memo)
        lines += [
            "BEGIN:VEVENT", f"UID:{e.type}-{c.id}-{e.date:%Y%m%d}@mangitalk", f"DTSTAMP:{stamp}",
            f"DTSTART;VALUE=DATE:{e.date:%Y%m%d}", f"DTEND;VALUE=DATE:{e.date + timedelta(days=1):%Y%m%d}",
            f"SUMMARY:{_escape(label)}", "TRANSP:TRANSPARENT",
        ]
        if details:
            lines.append("DESCRIPTION:" + _escape("\n".join(details)))
        for r in c.reminders:
            if r.is_on and r.anchor == e.type and not (e.type == "end" and c.decision == "keep"):
                lines += [
                    "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_escape(label)}",
                    f"TRIGGER:{_trigger(r.days_before, r.at_time)}", "END:VALARM",
                ]
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return "\r\n".join(map(_fold, lines)) + "\r\n"
