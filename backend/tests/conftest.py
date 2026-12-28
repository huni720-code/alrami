"""실제 PostgreSQL이 필요하다 (운영과 같은 마이그레이션을 그대로 태운다).

  createdb alrami_test
  TEST_DATABASE_URL=postgresql://postgres@localhost/alrami_test pytest

DB 이름이 _test로 끝나야만 돈다 — 매번 비우기 때문에 운영 DB 보호용.
"""
import base64
import os
import subprocess
import sys
from pathlib import Path

import pytest

URL = os.environ.get("TEST_DATABASE_URL", "")
if not URL.split("?")[0].endswith("_test"):
    pytest.exit("TEST_DATABASE_URL이 필요해요 (이름이 _test로 끝나는 PostgreSQL DB).", returncode=2)
os.environ["DATABASE_URL"] = URL
os.environ["SECRET_KEY"] = "test-secret"
for key in ("SENDGRID_API_KEY", "KAKAO_ALIMTALK_KEY", "KAKAO_SENDER_KEY", "CRON_SECRET", "ADMIN_EMAIL",
            "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"):
    os.environ[key] = ""

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def schema():
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, check=True)


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.execute(text("TRUNCATE users RESTART IDENTITY CASCADE"))
    session.commit()
    session.close()


@pytest.fixture
def client(db):
    # lifespan(스케줄러)은 켜지 않는다.
    return TestClient(app)


def sign_up(client, phone):
    client.post("/api/auth/register", json={"phone": phone, "password": "password1"}).raise_for_status()
    return client.post("/api/auth/login", json={"identifier": phone, "password": "password1"}).json()["access_token"]


@pytest.fixture
def me(client):
    token = sign_up(client, "01011112222")
    client.headers["Authorization"] = f"Bearer {token}"
    return client


@pytest.fixture
def vapid(monkeypatch):
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

    from app.core.config import settings
    key = ec.generate_private_key(ec.SECP256R1())
    b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()  # noqa: E731
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY",
                        b64(key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)))
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", b64(key.private_numbers().private_value.to_bytes(32, "big")))
