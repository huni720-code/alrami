from typing import Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    # 가끔 여는 알림 앱이라 로그인을 오래 유지한다(90일).
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 90

    KAKAO_CLIENT_ID: Optional[str] = None
    KAKAO_REDIRECT_URI: Optional[str] = None
    GOOGLE_CLIENT_ID: Optional[str] = None
    GOOGLE_CLIENT_SECRET: Optional[str] = None
    GOOGLE_REDIRECT_URI: Optional[str] = None

    ADMIN_EMAIL: Optional[str] = None

    SENDGRID_API_KEY: Optional[str] = None
    FROM_EMAIL: Optional[str] = None
    # 인증코드 SMS 발송 키(솔라피 등) — 미설정 시 [SMS-DEV] 로그만
    SMS_API_KEY: Optional[str] = None
    KAKAO_ALIMTALK_KEY: Optional[str] = None
    KAKAO_SENDER_KEY: Optional[str] = None
    # 카카오 알림톡 템플릿 코드 — 채널 개설·템플릿 사전심사 후 실제 코드로 교체
    KAKAO_CONTRACT_TEMPLATE_CODE: str = "ALRAMI_CONTRACT_DDAY"
    KAKAO_SWITCH_FOLLOWUP_TEMPLATE_CODE: str = "ALRAMI_SWITCH_FOLLOWUP"
    # 휴대폰 알림(웹 푸시) — scripts/make_vapid_keys.py 로 만든다. 비어 있으면 푸시 꺼짐.
    VAPID_PUBLIC_KEY: Optional[str] = None
    VAPID_PRIVATE_KEY: Optional[str] = None
    VAPID_SUBJECT: str = "mailto:admin@example.com"
    # 잠드는 무료 서버를 외부 크론이 깨워 알림을 돌릴 때 쓰는 비밀값. 비어 있으면 엔드포인트 꺼짐.
    CRON_SECRET: Optional[str] = None
    # 서비스 URL — 알림톡 갈아타기 링크에 사용
    SERVICE_URL: str = "http://localhost:5173"
    # CORS 허용 출처 — 배포 시 프론트 도메인을 콤마로 추가(예: "https://mangitalk.vercel.app")
    CORS_ORIGINS: Optional[str] = None

    class Config:
        env_file = ".env"


settings = Settings()
