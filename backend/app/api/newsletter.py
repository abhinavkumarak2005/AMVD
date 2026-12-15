from fastapi import APIRouter, Depends, HTTPException
from asyncpg import Connection
from pydantic import BaseModel, EmailStr
from app.core.database import get_db

router = APIRouter()


class NewsletterSubscribeRequest(BaseModel):
    email: EmailStr


@router.post("/subscribe")
async def subscribe_newsletter(req: NewsletterSubscribeRequest, db: Connection = Depends(get_db)):
    """Subscribe an email address to temple announcements and darshan updates."""
    normalized_email = req.email.strip().lower()
    try:
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email TEXT NOT NULL UNIQUE,
                is_active BOOLEAN NOT NULL DEFAULT true,
                subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
            ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
            """
        )
        existing = await db.fetchrow(
            "SELECT id, is_active FROM public.newsletter_subscribers WHERE LOWER(email) = $1",
            normalized_email,
        )
        if existing:
            if not existing["is_active"]:
                await db.execute(
                    "UPDATE public.newsletter_subscribers SET is_active = true, subscribed_at = now() WHERE id = $1",
                    existing["id"],
                )
                return {
                    "status": "subscribed",
                    "message": "Your subscription has been reactivated. Thank you!",
                }
            return {
                "status": "already_subscribed",
                "message": "You are already subscribed to temple updates.",
            }

        await db.execute(
            "INSERT INTO public.newsletter_subscribers (email) VALUES ($1)",
            normalized_email,
        )
        return {
            "status": "subscribed",
            "message": "Thank you for subscribing to darshan and festival updates.",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Unable to process subscription: {exc}")
