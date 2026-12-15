import os
import ssl
from email.message import EmailMessage
from typing import Optional
import aiosmtplib

from app.core.config import settings
from app.services.email_templates import get_temple_logo_bytes


async def send_email(
    to_email: str,
    subject: str,
    html_content: str,
    attachment_path: Optional[str] = None,
) -> bool:
    """Send an HTML email (with optional inline temple logo CID and PDF attachment) via configured SMTP."""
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
        print(f"SMTP not configured. Email to {to_email} with subject '{subject}' logged instead.", flush=True)
        return True

    try:
        context = ssl.create_default_context()
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            use_tls=False,
            start_tls=True,
            tls_context=context,
            timeout=15,
        )
        print(f"Email successfully sent to {to_email} via {settings.SMTP_HOST}", flush=True)
        return True
    except Exception as e:
        print(f"Failed to send email to {to_email}: {e}", flush=True)
        return False
