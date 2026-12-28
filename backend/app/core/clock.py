"""한국 시간 기준 '오늘'. D-day·결제일·알림 판정은 모두 이 함수를 쓴다.

UTC로 계산하면 자정~오전 9시 사이에 D-day가 하루 밀린다.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")


def now_kst() -> datetime:
    return datetime.now(KST)


def today_kst() -> date:
    return now_kst().date()
