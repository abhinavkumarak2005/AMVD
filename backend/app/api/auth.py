import base64
import hashlib
import hmac
import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Literal, Optional

import pytz
from asyncpg import Connection
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.core.auth import supabase_admin
from app.core.config import settings
from app.core.database import get_db
from app.services.email_service import send_email
from app.services.email_templates import render_otp_email_html

router = APIRouter()

IST_TZ = pytz.timezone("Asia/Kolkata")
EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")
NAME_RE = re.compile(r"^[A-Za-z]+([ .][A-Za-z]+)*\.?$")
MAX_VERIFY_ATTEMPTS = 5


def _quota_today():
    # Resend resets daily (100/day) and monthly (3,000/month) counters on UTC day boundaries.
    return datetime.now(timezone.utc).date()


def _quota_month_start():
    today = _quota_today()
    return today.replace(day=1)


def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(hashlib.sha256(settings.JWT_SECRET.encode("utf-8")).digest())
    return Fernet(key)


def _hash_otp(email_lower: str, purpose: str, otp_code: str) -> str:
    msg = f"{email_lower}:{purpose}:{otp_code.strip()}".encode("utf-8")
    return hmac.new(settings.JWT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def _validate_strong_password(pw: str) -> str:
    if not pw or " " in pw or len(pw) < 8:
        raise ValueError("Password must be at least 8 characters without spaces.")
    if not (
        any(c.isalpha() for c in pw)
        and any(c.isdigit() for c in pw)
        and any(not c.isalnum() for c in pw)
    ):
        raise ValueError("Password must include alphabets, numbers, and special characters.")
    return pw


class SignupOtpRequest(BaseModel):
    full_name: str
    age: int = Field(..., ge=1, le=110)
    phone: str
    country_code: str = "+91"
    country_iso: str = "IN"
    email: str
    password: str

    @field_validator("full_name")
    @classmethod
    def check_name(cls, v: str) -> str:
        val = (v or "").strip()
        if not val or not NAME_RE.match(val):
            raise ValueError("Name can only contain alphabets, single spaces, and dot (.).")
        return val

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        val = (v or "").strip().lower()
        if not EMAIL_RE.match(val):
            raise ValueError("Invalid email address format.")
        return val

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        val = (v or "").strip()
        digits = re.sub(r"\D", "", val)
        if not (6 <= len(digits) <= 18):
            raise ValueError("Valid mobile number is required.")
        return val

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)


class VerifySignupOtpRequest(BaseModel):
    email: str
    otp: str = Field(..., min_length=6, max_length=6)


class ForgotPasswordOtpRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        val = (v or "").strip().lower()
        if not EMAIL_RE.match(val):
            raise ValueError("Invalid email address format.")
        return val


class VerifyResetPasswordRequest(BaseModel):
    email: str
    otp: str = Field(..., min_length=6, max_length=6)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)


class ResendOtpRequest(BaseModel):
    email: str
    purpose: Literal["signup", "reset", "confirm"] = "signup"


class ConfirmEmailOtpRequest(BaseModel):
    email: str


class VerifyConfirmOtpRequest(BaseModel):
    email: str
    otp: str = Field(..., min_length=6, max_length=6)


async def _is_phone_registered(db: Connection, phone: str, country_code: Optional[str]) -> bool:
    normalized = phone.strip()
    full_digits = re.sub(r"\D", "", normalized)
    national_digits = (
        re.sub(r"\D", "", normalized.removeprefix(country_code or ""))
        if country_code
        else full_digits
    )
    row = await db.fetchval(
        """
        SELECT 1 FROM users
        WHERE LOWER(TRIM(COALESCE(phone, ''))) = LOWER($1)
           OR REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $2
           OR (
                $3 <> ''
            AND COALESCE(phone, '') !~ '^\\+'
            AND REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') = $3
           )
        LIMIT 1
        """,
        normalized,
        full_digits,
        national_digits,
    )
    return bool(row)


async def _issue_otp_for_email(
    db: Connection,
    *,
    email_lower: str,
    purpose: Literal["signup", "reset", "confirm"],
    recipient_name: str,
    payload_encrypted: Optional[str] = None,
) -> Dict[str, Any]:
    """Enforce daily 400 OTP cap, 40s cooldown, max 3/email/day, store hashed OTP, and send via Gmail."""
    quota_date = _quota_today()
    month_start = _quota_month_start()
    daily_limit = settings.OTP_DAILY_LIMIT
    monthly_limit = settings.EMAIL_MONTHLY_LIMIT
    cooldown_secs = settings.OTP_COOLDOWN_SECONDS
    per_email_limit = settings.OTP_PER_EMAIL_DAILY_LIMIT
    expiry_mins = settings.OTP_EXPIRY_MINUTES

    otp_code = f"{secrets.randbelow(900000) + 100000:06d}"
    otp_hash = _hash_otp(email_lower, purpose, otp_code)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=expiry_mins)

    async with db.transaction():
        rate_row = await db.fetchrow(
            """
            SELECT sent_count,
                   GREATEST(
                       0,
                       CEIL(EXTRACT(EPOCH FROM (last_sent_at + make_interval(secs => $3) - NOW())))
                   )::int AS wait_secs
            FROM public.auth_email_rate_limits
            WHERE quota_date = $1 AND email_lower = $2
            FOR UPDATE
            """,
            quota_date,
            email_lower,
            cooldown_secs,
        )

        if rate_row:
            if rate_row["wait_secs"] > 0:
                wait = int(rate_row["wait_secs"])
                raise HTTPException(
                    status_code=429,
                    detail={
                        "code": "OTP_COOLDOWN",
                        "retry_after": wait,
                        "message": f"Please wait {wait} seconds before requesting another OTP.",
                    },
                )
            if rate_row["sent_count"] >= per_email_limit:
                raise HTTPException(
                    status_code=429,
                    detail={
                        "code": "EMAIL_OTP_LIMIT_REACHED",
                        "remaining_email_otps": 0,
                        "message": (
                            f"Maximum {per_email_limit} OTPs can be sent to this email address today. "
                            "Please try again tomorrow."
                        ),
                    },
                )

        monthly_otp_used = await db.fetchval(
            """
            SELECT COALESCE(SUM(otp_count), 0)::int
            FROM public.email_daily_quota
            WHERE quota_date >= $1
            """,
            month_start,
        )
        if int(monthly_otp_used or 0) >= monthly_limit:
            raise HTTPException(
                status_code=429,
                detail={
                    "code": "DAILY_OTP_LIMIT_REACHED",
                    "daily_limit": daily_limit,
                    "monthly_limit": monthly_limit,
                    "message": (
                        f"Monthly email limit ({monthly_limit:,}) has been reached. "
                        "Please sign in or try again next month."
                    ),
                },
            )

        await db.execute(
            """
            INSERT INTO public.email_daily_quota (quota_date, otp_count)
            VALUES ($1, 0)
            ON CONFLICT (quota_date) DO NOTHING
            """,
            quota_date,
        )

        new_daily_count = await db.fetchval(
            """
            UPDATE public.email_daily_quota
            SET otp_count = otp_count + 1, updated_at = NOW()
            WHERE quota_date = $1 AND otp_count < $2
            RETURNING otp_count
            """,
            quota_date,
            daily_limit,
        )

        if new_daily_count is None:
            raise HTTPException(
                status_code=429,
                detail={
                    "code": "DAILY_OTP_LIMIT_REACHED",
                    "daily_limit": daily_limit,
                    "message": (
                        f"Today's OTP email limit ({daily_limit}) is over. "
                        "Please sign in or try again tomorrow."
                    ),
                },
            )

        new_email_count = await db.fetchval(
            """
            INSERT INTO public.auth_email_rate_limits (quota_date, email_lower, sent_count, last_sent_at)
            VALUES ($1, $2, 1, NOW())
            ON CONFLICT (quota_date, email_lower) DO UPDATE
            SET sent_count = public.auth_email_rate_limits.sent_count + 1,
                last_sent_at = NOW()
            RETURNING sent_count
            """,
            quota_date,
            email_lower,
        )

        await db.execute(
            """
            INSERT INTO public.auth_pending_otps (
                email_lower, purpose, otp_hash, payload_encrypted, attempts, expires_at, created_at
            )
            VALUES ($1, $2, $3, $4, 0, $5, NOW())
            ON CONFLICT (email_lower, purpose) DO UPDATE
            SET otp_hash = EXCLUDED.otp_hash,
                payload_encrypted = COALESCE(EXCLUDED.payload_encrypted, public.auth_pending_otps.payload_encrypted),
                attempts = 0,
                expires_at = EXCLUDED.expires_at,
                created_at = NOW()
            """,
            email_lower,
            purpose,
            otp_hash,
            payload_encrypted,
            expires_at,
        )

    subject_map = {
        "signup": "Your Devotee Account Verification OTP - Arulmigu Manakula Vinayagar Devasthanam",
        "reset": "Password Reset OTP - Arulmigu Manakula Vinayagar Devasthanam",
        "confirm": "Confirm Your Email Address OTP - Arulmigu Manakula Vinayagar Devasthanam",
    }
    html_body = render_otp_email_html(
        otp_code=otp_code,
        recipient_email=email_lower,
        recipient_name=recipient_name,
        purpose=purpose,
        expiry_minutes=expiry_mins,
        inline_cid=True,
    )

    sent = await send_email(email_lower, subject_map[purpose], html_body)
    if not sent:
        # Release the reserved quota slot and cooldown if SMTP fails
        async with db.transaction():
            await db.execute(
                """
                UPDATE public.email_daily_quota
                SET otp_count = GREATEST(0, otp_count - 1), updated_at = NOW()
                WHERE quota_date = $1
                """,
                quota_date,
            )
            await db.execute(
                """
                UPDATE public.auth_email_rate_limits
                SET sent_count = GREATEST(0, sent_count - 1),
                    last_sent_at = NOW() - make_interval(secs => $3)
                WHERE quota_date = $1 AND email_lower = $2
                """,
                quota_date,
                email_lower,
                cooldown_secs,
            )
        raise HTTPException(
            status_code=503,
            detail={
                "code": "EMAIL_SEND_FAILED",
                "message": "Unable to send the verification email right now. Please try again shortly.",
            },
        )

    return {
        "status": "sent",
        "cooldown_seconds": cooldown_secs,
        "remaining_email_otps": max(0, per_email_limit - int(new_email_count)),
        "max_email_otps": per_email_limit,
        "daily_remaining": max(0, daily_limit - int(new_daily_count)),
        "daily_limit": daily_limit,
    }


async def _verify_pending_otp(
    db: Connection,
    *,
    email_lower: str,
    purpose: Literal["signup", "reset", "confirm"],
    otp_code: str,
) -> Optional[str]:
    clean_otp = (otp_code or "").strip()
    if not re.fullmatch(r"\d{6}", clean_otp):
        raise HTTPException(status_code=400, detail="Please enter the 6-digit verification code.")

    row = await db.fetchrow(
        """
        SELECT otp_hash, payload_encrypted, attempts, expires_at
        FROM public.auth_pending_otps
        WHERE email_lower = $1 AND purpose = $2
        """,
        email_lower,
        purpose,
    )
    if not row:
        raise HTTPException(
            status_code=400,
            detail="No active verification code found. Please request a new OTP.",
        )

    if row["expires_at"] <= datetime.now(pytz.UTC):
        await db.execute(
            "DELETE FROM public.auth_pending_otps WHERE email_lower = $1 AND purpose = $2",
            email_lower,
            purpose,
        )
        raise HTTPException(
            status_code=400,
            detail="This verification code has expired. Please request a new OTP.",
        )

    if int(row["attempts"] or 0) >= MAX_VERIFY_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many incorrect verification attempts. Please request a new OTP.",
        )

    expected_hash = _hash_otp(email_lower, purpose, clean_otp)
    if not hmac.compare_digest(row["otp_hash"], expected_hash):
        new_attempts = await db.fetchval(
            """
            UPDATE public.auth_pending_otps
            SET attempts = attempts + 1
            WHERE email_lower = $1 AND purpose = $2
            RETURNING attempts
            """,
            email_lower,
            purpose,
        )
        remaining = max(0, MAX_VERIFY_ATTEMPTS - int(new_attempts or 0))
        raise HTTPException(
            status_code=400,
            detail=(
                f"Incorrect verification code. {remaining} attempt(s) remaining."
                if remaining > 0
                else "Incorrect code. Maximum attempts reached; please request a new OTP."
            ),
        )

    return row["payload_encrypted"]


@router.get("/otp-quota-status")
async def get_otp_quota_status(db: Connection = Depends(get_db)):
    quota_date = _quota_today()
    month_start = _quota_month_start()
    used_today = await db.fetchval(
        "SELECT otp_count FROM public.email_daily_quota WHERE quota_date = $1",
        quota_date,
    )
    used_month = await db.fetchval(
        "SELECT COALESCE(SUM(otp_count), 0)::int FROM public.email_daily_quota WHERE quota_date >= $1",
        month_start,
    )
    used = int(used_today or 0)
    month_used = int(used_month or 0)
    daily_limit = settings.OTP_DAILY_LIMIT
    monthly_limit = settings.EMAIL_MONTHLY_LIMIT
    return {
        "daily_limit": daily_limit,
        "used_today": used,
        "remaining_today": max(0, daily_limit - used),
        "monthly_limit": monthly_limit,
        "used_this_month": month_used,
        "remaining_this_month": max(0, monthly_limit - month_used),
        "daily_limit_reached": used >= daily_limit or month_used >= monthly_limit,
        "cooldown_seconds": settings.OTP_COOLDOWN_SECONDS,
        "max_per_email": settings.OTP_PER_EMAIL_DAILY_LIMIT,
    }


@router.post("/signup/request-otp")
async def request_signup_otp(req: SignupOtpRequest, db: Connection = Depends(get_db)):
    email_lower = req.email.strip().lower()

    existing_email = await db.fetchval(
        "SELECT 1 FROM public.users WHERE LOWER(email) = $1", email_lower
    )
    if not existing_email:
        existing_email = await db.fetchval(
            "SELECT 1 FROM auth.users WHERE LOWER(email) = $1", email_lower
        )
    if existing_email:
        raise HTTPException(status_code=409, detail="Email already exists. Please log in.")

    if await _is_phone_registered(db, req.phone, req.country_code):
        raise HTTPException(status_code=409, detail="Mobile number already registered. Please log in.")

    payload = {
        "full_name": req.full_name,
        "age": req.age,
        "phone": req.phone,
        "country_code": req.country_code,
        "country_iso": req.country_iso,
        "password": req.password,
    }
    encrypted = _fernet().encrypt(json.dumps(payload).encode("utf-8")).decode("ascii")

    return await _issue_otp_for_email(
        db,
        email_lower=email_lower,
        purpose="signup",
        recipient_name=req.full_name,
        payload_encrypted=encrypted,
    )


@router.post("/signup/verify-otp")
async def verify_signup_otp(req: VerifySignupOtpRequest, db: Connection = Depends(get_db)):
    email_lower = req.email.strip().lower()
    encrypted = await _verify_pending_otp(
        db, email_lower=email_lower, purpose="signup", otp_code=req.otp
    )
    if not encrypted:
        raise HTTPException(status_code=400, detail="Signup session expired. Please submit sign up again.")

    try:
        payload = json.loads(_fernet().decrypt(encrypted.encode("ascii")).decode("utf-8"))
    except (InvalidToken, ValueError):
        raise HTTPException(status_code=400, detail="Invalid signup session. Please start over.")

    if await _is_phone_registered(db, payload["phone"], payload.get("country_code")):
        raise HTTPException(status_code=409, detail="Mobile number already registered. Please log in.")

    try:
        res = supabase_admin.auth.admin.create_user(
            {
                "email": email_lower,
                "password": payload["password"],
                "email_confirm": True,
                "user_metadata": {
                    "full_name": payload["full_name"],
                    "age": int(payload["age"]),
                    "phone": payload["phone"],
                    "country_code": payload.get("country_code", "+91"),
                    "country_iso": payload.get("country_iso", "IN"),
                },
            }
        )
        if not res or not res.user:
            raise HTTPException(status_code=400, detail="Failed to create devotee account.")
        user_id = str(res.user.id)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    await db.execute(
        """
        INSERT INTO public.users (id, full_name, phone, email, age, role, is_active)
        VALUES ($1::uuid, $2, $3, $4, $5, 'devotee', true)
        ON CONFLICT (id) DO UPDATE
        SET full_name = EXCLUDED.full_name,
            phone = EXCLUDED.phone,
            email = EXCLUDED.email,
            age = EXCLUDED.age
        """,
        user_id,
        payload["full_name"],
        payload["phone"],
        email_lower,
        int(payload["age"]),
    )

    await db.execute(
        "DELETE FROM public.auth_pending_otps WHERE email_lower = $1 AND purpose = 'signup'",
        email_lower,
    )
    return {"status": "verified", "email": email_lower}


@router.post("/forgot-password/request-otp")
async def request_forgot_password_otp(
    req: ForgotPasswordOtpRequest, db: Connection = Depends(get_db)
):
    email_lower = req.email.strip().lower()
    user_row = await db.fetchrow(
        "SELECT id, full_name FROM public.users WHERE LOWER(email) = $1", email_lower
    )
    if not user_row:
        raise HTTPException(
            status_code=404,
            detail="No devotee account is registered with this email address.",
        )

    return await _issue_otp_for_email(
        db,
        email_lower=email_lower,
        purpose="reset",
        recipient_name=user_row["full_name"] or "Devotee",
    )


@router.post("/forgot-password/verify-reset")
async def verify_reset_password(
    req: VerifyResetPasswordRequest, db: Connection = Depends(get_db)
):
    email_lower = req.email.strip().lower()
    await _verify_pending_otp(
        db, email_lower=email_lower, purpose="reset", otp_code=req.otp
    )

    user_id = await db.fetchval(
        "SELECT id FROM public.users WHERE LOWER(email) = $1", email_lower
    )
    if not user_id:
        user_id = await db.fetchval(
            "SELECT id FROM auth.users WHERE LOWER(email) = $1", email_lower
        )
    if not user_id:
        raise HTTPException(status_code=404, detail="User account not found.")

    try:
        supabase_admin.auth.admin.update_user_by_id(
            str(user_id), {"password": req.new_password, "email_confirm": True}
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to reset password: {exc}")

    await db.execute(
        "DELETE FROM public.auth_pending_otps WHERE email_lower = $1 AND purpose = 'reset'",
        email_lower,
    )
    return {"status": "password_reset"}


@router.post("/confirm/request-otp")
async def request_confirm_email_otp(
    req: ConfirmEmailOtpRequest, db: Connection = Depends(get_db)
):
    email_lower = req.email.strip().lower()
    user_row = await db.fetchrow(
        """
        SELECT u.id, COALESCE(p.full_name, u.raw_user_meta_data ->> 'full_name', 'Devotee') AS full_name
        FROM auth.users u
        LEFT JOIN public.users p ON p.id = u.id
        WHERE LOWER(u.email) = $1
        """,
        email_lower,
    )
    if not user_row:
        raise HTTPException(status_code=404, detail="No account found with this email address.")

    return await _issue_otp_for_email(
        db,
        email_lower=email_lower,
        purpose="confirm",
        recipient_name=user_row["full_name"] or "Devotee",
    )


@router.post("/confirm/verify-otp")
async def verify_confirm_email_otp(
    req: VerifyConfirmOtpRequest, db: Connection = Depends(get_db)
):
    email_lower = req.email.strip().lower()
    await _verify_pending_otp(
        db, email_lower=email_lower, purpose="confirm", otp_code=req.otp
    )

    user_id = await db.fetchval(
        "SELECT id FROM auth.users WHERE LOWER(email) = $1", email_lower
    )
    if not user_id:
        raise HTTPException(status_code=404, detail="User account not found.")

    try:
        supabase_admin.auth.admin.update_user_by_id(str(user_id), {"email_confirm": True})
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to confirm email: {exc}")

    await db.execute(
        "DELETE FROM public.auth_pending_otps WHERE email_lower = $1 AND purpose = 'confirm'",
        email_lower,
    )
    return {"status": "confirmed"}


@router.post("/resend-otp")
async def resend_otp(req: ResendOtpRequest, db: Connection = Depends(get_db)):
    email_lower = req.email.strip().lower()
    existing = await db.fetchrow(
        """
        SELECT payload_encrypted
        FROM public.auth_pending_otps
        WHERE email_lower = $1 AND purpose = $2
        """,
        email_lower,
        req.purpose,
    )

    recipient_name = "Devotee"
    payload_encrypted = existing["payload_encrypted"] if existing else None

    if req.purpose == "signup":
        if not payload_encrypted:
            raise HTTPException(
                status_code=400,
                detail="No active signup request found. Please fill out the sign up form again.",
            )
        try:
            payload = json.loads(_fernet().decrypt(payload_encrypted.encode("ascii")).decode("utf-8"))
            recipient_name = payload.get("full_name") or "Devotee"
        except (InvalidToken, ValueError):
            raise HTTPException(status_code=400, detail="Signup session expired. Please sign up again.")
    else:
        name = await db.fetchval(
            "SELECT full_name FROM public.users WHERE LOWER(email) = $1", email_lower
        )
        if not name:
            name = await db.fetchval(
                "SELECT raw_user_meta_data ->> 'full_name' FROM auth.users WHERE LOWER(email) = $1",
                email_lower,
            )
        if not name and req.purpose == "reset":
            exists = await db.fetchval("SELECT 1 FROM public.users WHERE LOWER(email) = $1", email_lower)
            if not exists:
                raise HTTPException(status_code=404, detail="No account found with this email address.")
        recipient_name = name or "Devotee"

    return await _issue_otp_for_email(
        db,
        email_lower=email_lower,
        purpose=req.purpose,
        recipient_name=recipient_name,
        payload_encrypted=payload_encrypted,
    )
