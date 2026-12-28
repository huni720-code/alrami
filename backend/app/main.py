from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - 모델 등록
from app.routers import auth_router, users_router, alarms_router, expenses_router, admin_router, recommendations_router, my_cards_router, dashboard_router, import_router, contracts_router, switch_logs_router, benchmarks_router, calendar_router, push_router, offers_router, internal_router
from app.services.alarm_scheduler import start_scheduler, stop_scheduler
from app.core.config import settings

app = FastAPI(title="만기톡 API", version="0.1.0")

# CORS 허용 출처 — 로컬 기본 + 배포 도메인(CORS_ORIGINS env, 콤마 구분)
_origins = ["http://localhost:5173", "http://localhost:5174"]
if settings.CORS_ORIGINS:
    _origins += [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(users_router, prefix="/api")
app.include_router(alarms_router, prefix="/api")
app.include_router(expenses_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(recommendations_router, prefix="/api")
app.include_router(my_cards_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")
app.include_router(import_router, prefix="/api")
app.include_router(contracts_router, prefix="/api")
app.include_router(switch_logs_router, prefix="/api")
app.include_router(benchmarks_router, prefix="/api")
app.include_router(calendar_router, prefix="/api")
app.include_router(push_router, prefix="/api")
app.include_router(offers_router, prefix="/api")
app.include_router(internal_router, prefix="/api")


@app.on_event("startup")
async def startup_event():
    start_scheduler()
    _bootstrap_admin()


def _bootstrap_admin() -> None:
    from app.core.config import settings
    from app.core.database import SessionLocal
    from app.models.user import User as UserModel
    if not settings.ADMIN_EMAIL:
        return
    db = SessionLocal()
    try:
        user = db.query(UserModel).filter(UserModel.email == settings.ADMIN_EMAIL).first()
        if user and not user.is_admin:
            user.is_admin = True
            db.commit()
    finally:
        db.close()


@app.on_event("shutdown")
async def shutdown_event():
    stop_scheduler()


@app.get("/")
def root():
    return {"message": "만기톡 API 서버가 실행 중입니다."}


@app.get("/health")
def health_check():
    return {"status": "ok"}
