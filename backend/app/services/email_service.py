import base64
import os
import ssl
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any, Dict, Optional

import aiosmtplib
import httpx

from app.core.config import settings
from app.services.email_templates import get_temple_logo_bytes

RESEND_API_URL = "https://api.resend.com/emails"
RESEND_DOMAINS_URL = "https://api.resend.com/domains"


def _parse_resend_timestamp(raw: str) -> Optional[datetime]:
    if not raw:
        return None
    cleaned = raw.strip().replace(" ", "T")
    if cleaned.endswith("+00"):
        cleaned += ":00"
    try:
        dt = datetime.fromisoformat(cleaned)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


async def fetch_resend_live_usage() -> Dict[str, Any]:
    """Query Resend REST API for live monthly/daily sent email counts and domain verification status."""
    api_key = (settings.RESEND_API_KEY or "").strip()
    now_utc = datetime.now(timezone.utc)
    today_utc = now_utc.date()
    month_start = now_utc.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    if not api_key:
        return {"available": False, "source": "no_resend_key"}

    headers = {"Authorization": f"Bearer {api_key}"}
    month_count = 0
    today_count = 0
    domain_status = "unknown"
    domain_name = (settings.RESEND_FROM_EMAIL or settings.SMTP_FROM_EMAIL or "").split("@")[-1] or "pondyonline.com"

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            dom_resp = await client.get(RESEND_DOMAINS_URL, headers=headers)
            if dom_resp.status_code == 200:
                for d in dom_resp.json().get("data", []):
                    if d.get("name", "").lower() == domain_name.lower():
                        domain_status = d.get("status") or "unknown"
                        break

            after_cursor: Optional[str] = None
            for _ in range(35):
                params: Dict[str, Any] = {"limit": 100}
                if after_cursor:
                    params["after"] = after_cursor
                resp = await client.get(RESEND_API_URL, headers=headers, params=params)
                if resp.status_code != 200:
                    return {
                        "available": False,
                        "source": f"resend_http_{resp.status_code}",
                        "domain": domain_name,
                        "domain_status": domain_status,
                    }
                payload = resp.json()
                rows = payload.get("data", [])
                if not rows:
                    break

                reached_prev_month = False
                for row in rows:
                    dt = _parse_resend_timestamp(row.get("created_at", ""))
                    if not dt:
                        continue
                    if dt < month_start:
                        reached_prev_month = True
                        break
                    month_count += 1
                    if dt.date() == today_utc:
                        today_count += 1

                if reached_prev_month or not payload.get("has_more"):
                    break
                after_cursor = rows[-1].get("id")
                if not after_cursor:
                    break

        return {
            "available": True,
            "source": "resend_live_api",
            "domain": domain_name,
            "domain_status": domain_status,
            "monthly_sent": month_count,
            "daily_emails_sent": today_count,
        }
    except Exception as e:
        return {
            "available": False,
            "source": f"resend_error: {e}",
            "domain": domain_name,
            "domain_status": domain_status,
        }


async def _send_via_resend(
    to_email: str,
    subject: str,
    html_content: str,
    attachment_path: Optional[str] = None,
) -> bool:
    """Send an HTML email over HTTPS (port 443) using Resend REST API."""
    sender_email = (
        settings.RESEND_FROM_EMAIL
        or settings.SMTP_FROM_EMAIL
        or settings.SMTP_USER
        or "onboarding@resend.dev"
    )
    from_name = settings.SMTP_FROM_NAME or "Arulmigu Manakula Vinayagar Devasthanam"

    payload = {
        "from": f"{from_name} <{sender_email}>",
        "to": [to_email],
        "subject": subject,
        "html": html_content,
    }

    attachments = []
    if "cid:temple-logo" in html_content:
        logo_bytes = get_temple_logo_bytes()
        if logo_bytes:
            attachments.append(
                {
                    "filename": "temple-logo.png",
                    "content": base64.b64encode(logo_bytes).decode("ascii"),
                    "content_id": "temple-logo",
                }
            )

    if attachment_path and os.path.exists(attachment_path):
        with open(attachment_path, "rb") as f:
            attachments.append(
                {
                    "filename": os.path.basename(attachment_path),
                    "content": base64.b64encode(f.read()).decode("ascii"),
                }
            )

    if attachments:
        payload["attachments"] = attachments

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                RESEND_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        if 200 <= resp.status_code < 300:
            print(f"Email successfully sent to {to_email} via Resend HTTPS API", flush=True)
            return True
        print(
            f"Resend API failed for {to_email}: HTTP {resp.status_code} {resp.text}",
            flush=True,
        )
        return False
    except Exception as e:
        print(f"Failed to send email via Resend to {to_email}: {e}", flush=True)
        return False


async def send_email(
    to_email: str,
    subject: str,
    html_content: str,
    attachment_path: Optional[str] = None,
) -> bool:
    """Send an HTML email (preferring Resend HTTPS API on port 443, falling back to SMTP)."""
    if settings.RESEND_API_KEY and settings.RESEND_API_KEY.strip():
        return await _send_via_resend(to_email, subject, html_content, attachment_path)

    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    from_name = settings.SMTP_FROM_NAME or "Arulmigu Manakula Vinayagar Devasthanam"

    msg = EmailMessage()
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = to_email
    msg["Subject"] = subject

    msg.set_content("Please view this email in an HTML-compatible email client.")
    msg.add_alternative(html_content, subtype="html")

    if "cid:temple-logo" in html_content:
        logo_bytes = get_temple_logo_bytes()
        if logo_bytes:
            html_part = msg.get_payload()[-1]
            html_part.add_related(
                logo_bytes,
                maintype="image",
                subtype="png",
                cid="<temple-logo>",
                filename="temple-logo.png",
            )

    if attachment_path and os.path.exists(attachment_path):
        with open(attachment_path, "rb") as f:
            pdf_data = f.read()

        msg.add_attachment(
            pdf_data,
            maintype="application",
            subtype="pdf",
            filename=os.path.basename(attachment_path),
        )

    if not settings.SMTP_HOST or not settings.SMTP_PASSWORD or not settings.SMTP_USER:
        print(
            f"SMTP not configured. Email to {to_email} with subject '{subject}' logged instead.",
            flush=True,
        )
        return True

    try:
        context = ssl.create_default_context()
        use_implicit_tls = int(settings.SMTP_PORT) == 465
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            use_tls=use_implicit_tls,
            start_tls=not use_implicit_tls,
            tls_context=context,
            timeout=15,
        )
        print(f"Email successfully sent to {to_email} via {settings.SMTP_HOST}", flush=True)
        return True
    except Exception as e:
        print(f"Failed to send email to {to_email}: {e}", flush=True)
        return False
