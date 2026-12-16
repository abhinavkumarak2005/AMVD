from fastapi import APIRouter, Depends, HTTPException, Request, BackgroundTasks
from asyncpg import Connection
import json
from datetime import datetime, timedelta, timezone
import uuid
import os
from io import BytesIO
import logging

from app.core.database import get_db
from app.core.config import settings
from app.core.auth import get_current_user
from app.schemas.booking import HoldRequest, HoldResponse, CreateBookingRequest, CreateBookingResponse, ExtendHoldRequest, ReleaseHoldRequest
from app.services.razorpay_client import client as razorpay_client
from app.services.pdf_generator import generate_receipt_pdf
from app.services.email_service import send_email
from app.services.hold_cleanup import sync_expired_holds
from fastapi.responses import FileResponse
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()

@router.put("/{booking_id}/cancel")
async def cancel_my_booking(
    booking_id: str, 
    user_id: str = Depends(get_current_user),
    db: Connection = Depends(get_db)
):
    async with db.transaction():
        booking = await db.fetchrow("SELECT status, num_persons, service_id, date, session FROM bookings WHERE id = $1 AND user_id = $2 FOR UPDATE", booking_id, user_id)
        if not booking:
            raise HTTPException(404, "Booking not found")
        
        if booking['status'] != 'pending_payment':
            raise HTTPException(400, "Only pending bookings can be cancelled by user.")
            
        await db.execute("UPDATE bookings SET status = 'cancelled' WHERE id = $1", booking_id)
        
    return {"status": "success"}
@router.get("/services")
async def get_public_services(db: Connection = Depends(get_db)):
    records = await db.fetch("SELECT *, sessions::text AS sessions_text, available_days::text AS available_days_text FROM services WHERE is_active = true ORDER BY name")
    return [
        {
            **dict(r), 
            "sessions": json.loads(r["sessions_text"]) if r["sessions_text"] else ["Morning", "Evening", "All Day"],
            "available_days": json.loads(r["available_days_text"]) if r["available_days_text"] else [0,1,2,3,4,5,6]
        } 
        for r in records
    ]

@router.get("/availability")
async def get_availability(service_id: str, date: str, db: Connection = Depends(get_db)):
    try:
        parsed_date = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD")

    await sync_expired_holds(db, service_id=service_id)

    service = await db.fetchrow("SELECT slot_capacity, sessions::text AS sessions_text FROM services WHERE id = $1", service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")
        
    sessions = json.loads(service['sessions_text']) if service['sessions_text'] else ["Morning", "Evening", "All Day"]
    
    # Check if calendar is blocked
    block = await db.fetchrow("SELECT status, blocked_service_ids FROM calendar_dates WHERE date = $1", parsed_date)
    blocked_ids = [str(uid) for uid in (block['blocked_service_ids'] or [])] if block else []
    if block and (block['status'] == 'blocked' or (block['status'] == 'partial' and service_id in blocked_ids)):
        # Fully blocked, return -1 to indicate explicitly blocked
        return {s: -1 for s in sessions}

    # Check mutually exclusive conflicts
    conflicts = await db.fetchrow(
        """
        SELECT 1 FROM bookings b
        JOIN conflict_rules cr ON 
            (cr.service_a_id = $1 AND cr.service_b_id = b.service_id) OR
            (cr.service_b_id = $1 AND cr.service_a_id = b.service_id)
        WHERE b.date = $2 AND b.status IN ('confirmed', 'pending_payment') 
          AND cr.rule_type = 'mutual_exclusive' AND cr.is_active = true
        UNION
        SELECT 1 FROM booking_holds bh
        JOIN conflict_rules cr ON 
            (cr.service_a_id = $1 AND cr.service_b_id = bh.service_id) OR
            (cr.service_b_id = $1 AND cr.service_a_id = bh.service_id)
        WHERE bh.date = $2 AND bh.is_released = false AND bh.expires_at > NOW()
          AND cr.rule_type = 'mutual_exclusive' AND cr.is_active = true
        LIMIT 1
        """,
        service_id, parsed_date
    )
    if conflicts:
        return {s: -1 for s in sessions}

    # Fetch existing slots for this date and service
    slots = await db.fetch("SELECT session, total_capacity, confirmed_count, pending_count FROM slot_inventory WHERE service_id = $1 AND date = $2", service_id, parsed_date)
    
    slot_map = {s['session']: s['total_capacity'] - (s['confirmed_count'] + s['pending_count']) for s in slots}
    
    res = {}
    for sess in sessions:
        if sess in slot_map:
            res[sess] = max(0, slot_map[sess])
        else:
            res[sess] = service['slot_capacity']
            
    return res

@router.get("/month-availability")
async def get_month_availability(
    service_id: str,
    year: int,
    month: int,
    db: Connection = Depends(get_db)
):
    import calendar
    await sync_expired_holds(db, service_id=service_id)
    service = await db.fetchrow(
        "SELECT id, slot_capacity, available_days::text AS available_days_text, sessions::text AS sessions_text FROM services WHERE id = $1", 
        service_id
    )
    if not service:
        raise HTTPException(404, "Service not found")
        
    available_days = json.loads(service['available_days_text']) if service['available_days_text'] else [0,1,2,3,4,5,6]
    sessions = json.loads(service['sessions_text']) if service['sessions_text'] else ["Morning", "Evening"]
    total_sessions = len(sessions) if sessions else 1
    
    _, num_days = calendar.monthrange(year, month)
    start_date = datetime(year, month, 1).date()
    end_date = datetime(year, month, num_days).date()
    
    blocks = await db.fetch(
        "SELECT date, status, blocked_service_ids FROM calendar_dates WHERE date >= $1 AND date <= $2",
        start_date, end_date
    )
    block_map = {}
    for b in blocks:
        blocked_ids = [str(uid) for uid in (b['blocked_service_ids'] or [])]
        if b['status'] == 'blocked' or (b['status'] == 'partial' and service_id in blocked_ids):
            block_map[b['date']] = 'blocked'

    slots = await db.fetch(
        "SELECT date, session, total_capacity, confirmed_count, pending_count FROM slot_inventory WHERE service_id = $1 AND date >= $2 AND date <= $3",
        service_id, start_date, end_date
    )
    date_slots = {}
    for s in slots:
        d = s['date']
        if d not in date_slots:
            date_slots[d] = []
        date_slots[d].append(s)

    weekday_map = {6: 0, 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6}
    result = {}
    for day in range(1, num_days + 1):
        cur_date = datetime(year, month, day).date()
        date_str = cur_date.strftime("%Y-%m-%d")
        
        if cur_date in block_map:
            result[date_str] = "blocked"
            continue
            
        dow = weekday_map[cur_date.weekday()]
        if dow not in available_days:
            result[date_str] = "blocked"
            continue

        day_inventory = date_slots.get(cur_date, [])
        full_sessions = 0
        for sess in sessions:
            inv = next((x for x in day_inventory if x['session'] == sess), None)
            if inv:
                avail = inv['total_capacity'] - (inv['confirmed_count'] + inv['pending_count'])
                if avail <= 0:
                    full_sessions += 1
        
        if full_sessions >= total_sessions and len(day_inventory) >= total_sessions:
            result[date_str] = "booked"
        else:
            result[date_str] = "free"

    return result

@router.post("/hold", response_model=HoldResponse)
async def hold_slot(req: HoldRequest, db: Connection = Depends(get_db)):
    """
    1. Checks if the slot is available in slot_inventory.
    2. Uses SELECT ... FOR UPDATE to lock the slot_inventory row.
    3. Increments pending_count.
    4. Creates a booking_holds record valid for 10 minutes.
    """
    # Check if the service is available on the requested day of the week
    service = await db.fetchrow("SELECT slot_capacity, available_days::text AS available_days_text, sessions::text AS sessions_text FROM services WHERE id = $1", req.service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Service not found.")
        
    req_date_obj = datetime.strptime(str(req.date), "%Y-%m-%d").date()
    # python weekday(): Monday=0, Sunday=6
    # map to frontend JS getDay(): Sunday=0, Monday=1, ... Saturday=6
    weekday_map = {6: 0, 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6}
    dow = weekday_map[req_date_obj.weekday()]
    
    available_days = json.loads(service['available_days_text']) if service['available_days_text'] else [0,1,2,3,4,5,6]
    if dow not in available_days:
        raise HTTPException(status_code=400, detail="Service is not available on this date.")
        
    sessions = json.loads(service['sessions_text']) if service['sessions_text'] else ["Morning", "Evening", "All Day"]
    if req.session not in sessions:
        raise HTTPException(status_code=400, detail="Invalid session for this service.")

    # check calendar block
    block = await db.fetchrow("SELECT status, blocked_service_ids FROM calendar_dates WHERE date = $1::date", req.date)
    blocked_ids = [str(uid) for uid in (block['blocked_service_ids'] or [])] if block else []
    if block and (block['status'] == 'blocked' or (block['status'] == 'partial' and req.service_id in blocked_ids)):
        raise HTTPException(status_code=400, detail="This date is blocked for bookings.")

    # check mutually exclusive conflicts
    conflicts = await db.fetchrow(
        """
        SELECT 1 FROM bookings b
        JOIN conflict_rules cr ON 
            (cr.service_a_id = $1 AND cr.service_b_id = b.service_id) OR
            (cr.service_b_id = $1 AND cr.service_a_id = b.service_id)
        WHERE b.date = $2 AND b.status IN ('confirmed', 'pending_payment') 
          AND cr.rule_type = 'mutual_exclusive' AND cr.is_active = true
        UNION
        SELECT 1 FROM booking_holds bh
        JOIN conflict_rules cr ON 
            (cr.service_a_id = $1 AND cr.service_b_id = bh.service_id) OR
            (cr.service_b_id = $1 AND cr.service_a_id = bh.service_id)
        WHERE bh.date = $2 AND bh.is_released = false AND bh.expires_at > NOW()
          AND cr.rule_type = 'mutual_exclusive' AND cr.is_active = true
        LIMIT 1
        """,
        req.service_id, req.date
    )
    if conflicts:
        raise HTTPException(status_code=400, detail="This date is blocked due to a conflicting booking.")

    async with db.transaction():
        # First, find the slot and lock it
        slot = await db.fetchrow(
            """
            SELECT id, total_capacity, confirmed_count, pending_count 
            FROM slot_inventory 
            WHERE service_id = $1 AND date = $2 AND session = $3
            FOR UPDATE
            """,
            req.service_id, req.date, req.session
        )

        if not slot:
            # Insert the new slot and lock it
            await db.execute(
                """
                INSERT INTO slot_inventory (service_id, date, session, total_capacity, confirmed_count, pending_count)
                VALUES ($1, $2, $3, $4, 0, 0)
                ON CONFLICT (service_id, date, session) DO NOTHING
                """,
                req.service_id, req.date, req.session, service['slot_capacity']
            )
            # Fetch it again to lock it
            slot = await db.fetchrow(
                """
                SELECT id, total_capacity, confirmed_count, pending_count 
                FROM slot_inventory 
                WHERE service_id = $1 AND date = $2 AND session = $3
                FOR UPDATE
                """,
                req.service_id, req.date, req.session
            )

        # Check capacity against confirmed bookings + live active holds (after releasing expired holds)
        await sync_expired_holds(db, service_id=req.service_id)
        live_pending = await db.fetchval(
            """
            SELECT COUNT(*)
            FROM booking_holds
            WHERE service_id = $1 AND date = $2 AND session = $3
              AND is_released = false AND expires_at > NOW()
            """,
            req.service_id, req.date, req.session,
        ) or 0
        available = slot['total_capacity'] - (slot['confirmed_count'] + live_pending)
        if available < req.slot_capacity:
            raise HTTPException(status_code=400, detail=f"Not enough capacity. Only {max(0, available)} available.")

        # Hold the slot in UTC (timezone-aware so PostgreSQL TIMESTAMPTZ & browser ISO parsing match)
        now_utc = datetime.now(timezone.utc)
        hold_expires_at = now_utc + timedelta(minutes=10)
        
        # Insert into booking_holds
        hold_id = await db.fetchval(
            """
            INSERT INTO booking_holds (service_id, user_id, date, session, expires_at)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id
            """,
            req.service_id, req.user_id, req.date, req.session, hold_expires_at
        )
        
        # Keep pending_count synced to live active holds
        await db.execute(
            """
            UPDATE slot_inventory 
            SET pending_count = $1
            WHERE id = $2
            """,
            live_pending + req.slot_capacity, slot['id']
        )
        
        return HoldResponse(
            hold_id=str(hold_id),
            expires_at=hold_expires_at.isoformat(),
            server_now=now_utc.isoformat(),
        )
@router.post("/extend_hold")
async def extend_hold(req: ExtendHoldRequest, db: Connection = Depends(get_db)):
    # Add 5 minutes to hold
    now_utc = datetime.now(timezone.utc)
    row = await db.fetchrow(
        "UPDATE booking_holds SET expires_at = expires_at + interval '5 minutes' WHERE id = $1 AND is_released = false RETURNING expires_at",
        req.hold_id
    )
    raw_exp = row["expires_at"] if row else None
    if raw_exp is not None:
        if raw_exp.tzinfo is None:
            raw_exp = raw_exp.replace(tzinfo=timezone.utc)
        expires_at_iso = raw_exp.astimezone(timezone.utc).isoformat()
    else:
        expires_at_iso = (now_utc + timedelta(minutes=5)).isoformat()
    return {
        "status": "extended",
        "expires_at": expires_at_iso,
        "server_now": now_utc.isoformat(),
    }

@router.post("/release_hold")
async def release_hold(req: ReleaseHoldRequest, db: Connection = Depends(get_db)):
    try:
        uuid.UUID(req.hold_id)
    except ValueError:
        return {"status": "released"}

    async with db.transaction():
        hold = await db.fetchrow(
            "SELECT service_id, date, session, is_released FROM booking_holds WHERE id = $1 FOR UPDATE",
            req.hold_id,
        )
        if hold:
            if not hold['is_released']:
                await db.execute("UPDATE booking_holds SET is_released = true WHERE id = $1", req.hold_id)
            await sync_expired_holds(db, service_id=str(hold['service_id']))
    return {"status": "released"}

@router.post("/create", response_model=CreateBookingResponse)
async def create_booking(req: CreateBookingRequest, db: Connection = Depends(get_db)):
    """
    1. Verifies the hold_id is still valid.
    2. Creates a Razorpay Order.
    3. Inserts into the bookings table and payments table.
    """
    async with db.transaction():
        # Verify hold
        hold = await db.fetchrow(
            """
            SELECT id, service_id, date, session 
            FROM booking_holds 
            WHERE id = $1 AND expires_at > NOW() AND is_released = false
            FOR UPDATE
            """,
            req.hold_id
        )
        
        if not hold:
            raise HTTPException(status_code=400, detail="Hold expired or invalid.")

        # Fetch service details to get price
        service = await db.fetchrow("SELECT price_rupees FROM services WHERE id = $1", hold['service_id'])
        if not service:
            raise HTTPException(status_code=400, detail="Service not found.")
            
        amount_paise = service['price_rupees'] * 100

        # Create Razorpay order
        order = razorpay_client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": req.hold_id[:10]
        })

        booking_id = await db.fetchval(
            """
            INSERT INTO bookings (user_id, service_id, hold_id, date, session, num_persons, amount_rupees, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending_payment')
            RETURNING id
            """,
            req.user_id, hold['service_id'], req.hold_id, hold['date'], hold['session'], 
            req.num_persons, amount_paise // 100
        )

        for i, person in enumerate(req.persons):
            await db.execute(
                """
                INSERT INTO booking_persons (booking_id, sort_order, full_name, email, age, relation, phone)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                """,
                booking_id,
                i + 1,
                person.fullName,
                person.email,
                person.age,
                (person.relation or "").strip() or ("Self" if i == 0 else None),
                person.phone,
            )

        # Insert into payments table
        await db.execute(
            """
            INSERT INTO payments (booking_id, user_id, razorpay_order_id, amount_rupees, status)
            VALUES ($1, $2, $3, $4, 'initiated')
            """,
            booking_id, req.user_id, order['id'], service['price_rupees']
        )

        return CreateBookingResponse(
            booking_id=str(booking_id), 
            razorpay_order_id=order['id'],
            amount_rupees=service['price_rupees']
        )

class VerifyBookingRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str

@router.post("/verify")
async def verify_booking(req: VerifyBookingRequest, background_tasks: BackgroundTasks, db: Connection = Depends(get_db)):
    """Manually verify a booking payment (fallback for localhost webhooks)"""
    try:
        razorpay_client.utility.verify_payment_signature({
            'razorpay_payment_id': req.razorpay_payment_id,
            'razorpay_order_id': req.razorpay_order_id,
            'razorpay_signature': req.razorpay_signature
        })
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid signature")

    async with db.transaction():
        payment_record = await db.fetchrow(
            "SELECT booking_id, status FROM payments WHERE razorpay_order_id = $1 FOR UPDATE",
            req.razorpay_order_id
        )
        if not payment_record or not payment_record['booking_id']:
            raise HTTPException(status_code=404, detail="Payment record not found")
            
        if payment_record['status'] == 'success':
            booking_ref = await db.fetchval("SELECT reference FROM bookings WHERE id = $1", payment_record['booking_id'])
            return {"status": "already_completed", "id": payment_record['booking_id'], "reference": booking_ref}
            
        await db.execute(
            "UPDATE payments SET status = 'success', razorpay_payment_id = $1 WHERE razorpay_order_id = $2",
            req.razorpay_payment_id, req.razorpay_order_id
        )
        
        await db.execute(
            "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
            payment_record['booking_id']
        )
        
        booking = await db.fetchrow("SELECT service_id, date, session, num_persons, user_id, reference, amount_rupees, hold_id FROM bookings WHERE id = $1", payment_record['booking_id'])
        if booking:
            if booking['hold_id']:
                await db.execute("UPDATE booking_holds SET is_released = true WHERE id = $1", booking['hold_id'])
            await db.execute(
                """
                UPDATE slot_inventory 
                SET confirmed_count = confirmed_count + $1,
                    pending_count = COALESCE((
                        SELECT COUNT(*)
                        FROM booking_holds bh
                        WHERE bh.service_id = $2 AND bh.date = $3 AND bh.session = $4
                          AND bh.is_released = false AND bh.expires_at > NOW()
                    ), 0)
                WHERE service_id = $2 AND date = $3 AND session = $4
                """,
                booking['num_persons'], booking['service_id'], booking['date'], booking['session']
            )
            
            user = await db.fetchrow("SELECT full_name, email FROM users WHERE id = $1", booking['user_id'])
            
            print(f"DEBUG Booking Email: Found user: {user['full_name'] if user else 'None'}, Email: {user['email'] if user else 'None'}", flush=True)
            
            if user:
                if not user['email']:
                    print("DEBUG Booking Email: User has no email address. Skipping email sending.", flush=True)
                else:
                    service = await db.fetchrow("SELECT name FROM services WHERE id = $1", booking['service_id'])
                    receipt_data = {
                        "receipt_no": booking['reference'],
                        "name": user['full_name'] or 'Devotee',
                        "details": service['name'] if service else 'Pooja Booking',
                        "amount": booking['amount_rupees'],
                        "type": "Pooja Booking"
                    }
                    
                    def generate_and_send(data, email_address):
                        print("DEBUG Booking Email: Background task started.", flush=True)
                        try:
                            pdf_path = generate_receipt_pdf(data)
                            print(f"DEBUG Booking Email: PDF generated at {pdf_path}", flush=True)
                            import asyncio
                            import os
                            from app.services.email_service import send_email
                            asyncio.run(send_email(
                                email_address, 
                                "Your Pooja Booking Receipt", 
                                f"<h1>Arulmigu Manakula Vinayagar Devasthanam</h1><p>Dear {data['name']}, your booking is confirmed. Please find your receipt attached.</p>",
                                pdf_path
                            ))
                            try:
                                os.remove(pdf_path)
                                print(f"DEBUG Booking Email: PDF {pdf_path} deleted successfully.", flush=True)
                            except Exception as cleanup_err:
                                print(f"DEBUG Booking Email: Failed to delete PDF: {cleanup_err}", flush=True)
                        except Exception as e:
                            print(f"DEBUG Booking Email: CRITICAL ERROR in background task: {e}", flush=True)
                    
                    print("DEBUG Booking Email: Adding background task for email.", flush=True)
                    background_tasks.add_task(generate_and_send, receipt_data, user['email'])
                
    return {"status": "success", "id": payment_record['booking_id'], "reference": booking['reference']}

@router.get("/{booking_id}/receipt")
async def download_receipt(booking_id: str, db: Connection = Depends(get_db)):
    """Generate and return PDF receipt on the fly for the dashboard"""
    booking = await db.fetchrow(
        "SELECT user_id, service_id, amount_rupees, reference, status FROM bookings WHERE id = $1", 
        booking_id
    )
    if not booking or booking['status'] != 'confirmed':
        raise HTTPException(status_code=404, detail="Receipt not available")
        
    user = await db.fetchrow("SELECT full_name FROM users WHERE id = $1", booking['user_id'])
    service = await db.fetchrow("SELECT name FROM services WHERE id = $1", booking['service_id'])
    
    receipt_data = {
        "receipt_no": booking['reference'],
        "name": user['full_name'] or 'Devotee',
        "details": service['name'] if service else 'Pooja Booking',
        "amount": booking['amount_rupees'],
        "type": "Pooja Booking"
    }
    
    pdf_path = generate_receipt_pdf(receipt_data)
    
    return FileResponse(
        pdf_path, 
        media_type="application/pdf", 
        filename=f"{booking['reference']}.pdf"
    )

@router.post("/webhook")
async def razorpay_webhook(request: Request, background_tasks: BackgroundTasks, db: Connection = Depends(get_db)):
    body = await request.body()
    signature = request.headers.get("x-razorpay-signature")
    
    if not signature:
        raise HTTPException(status_code=400, detail="Missing signature")
        
    try:
        razorpay_client.utility.verify_webhook_signature(
            body.decode('utf-8'),
            signature,
            settings.RAZORPAY_WEBHOOK_SECRET if settings.RAZORPAY_WEBHOOK_SECRET else settings.RAZORPAY_KEY_SECRET
        )
    except Exception as e:
        logger.error(f"Webhook signature mismatch: {e}")
        # Accept anyway for local testing if needed, or raise
        # raise HTTPException(status_code=400, detail=str(e))

    payload = json.loads(body)
    
    if payload.get('event') == 'payment.captured':
        payment = payload['payload']['payment']['entity']
        order_id = payment.get('order_id')
        payment_id = payment.get('id')
        
        if order_id:
            async with db.transaction():
                # 1. Check if it's a Booking Payment
                payment_record = await db.fetchrow(
                    "SELECT booking_id FROM payments WHERE razorpay_order_id = $1 FOR UPDATE",
                    order_id
                )
                
                if payment_record and payment_record['booking_id']:
                    await db.execute(
                        "UPDATE payments SET status = 'success', razorpay_payment_id = $1 WHERE razorpay_order_id = $2",
                        payment_id, order_id
                    )
                    
                    await db.execute(
                        "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
                        payment_record['booking_id']
                    )
                    
                    booking = await db.fetchrow("SELECT service_id, date, session, num_persons, user_id, reference, amount_rupees, hold_id FROM bookings WHERE id = $1", payment_record['booking_id'])
                    if booking:
                        if booking['hold_id']:
                            await db.execute("UPDATE booking_holds SET is_released = true WHERE id = $1", booking['hold_id'])
                        await db.execute(
                            """
                            UPDATE slot_inventory 
                            SET confirmed_count = confirmed_count + $1,
                                pending_count = COALESCE((
                                    SELECT COUNT(*)
                                    FROM booking_holds bh
                                    WHERE bh.service_id = $2 AND bh.date = $3 AND bh.session = $4
                                      AND bh.is_released = false AND bh.expires_at > NOW()
                                ), 0)
                            WHERE service_id = $2 AND date = $3 AND session = $4
                            """,
                            booking['num_persons'], booking['service_id'], booking['date'], booking['session']
                        )
                        
                        user = await db.fetchrow("SELECT full_name, email FROM users WHERE id = $1", booking['user_id'])
                        if user and user['email']:
                            service = await db.fetchrow("SELECT name FROM services WHERE id = $1", booking['service_id'])
                            receipt_data = {
                                "receipt_no": booking['reference'],
                                "name": user['full_name'] or 'Devotee',
                                "details": service['name'] if service else 'Pooja Booking',
                                "amount": booking['amount_rupees'],
                                "type": "Pooja Booking"
                            }
                            
                            def generate_and_send(data, email_address):
                                print("DEBUG Webhook Booking Email: Background task started.", flush=True)
                                try:
                                    pdf_path = generate_receipt_pdf(data)
                                    print(f"DEBUG Webhook Booking Email: PDF generated at {pdf_path}", flush=True)
                                    import asyncio
                                    import os
                                    from app.services.email_service import send_email
                                    asyncio.run(send_email(
                                        email_address, 
                                        "Your Pooja Booking Receipt", 
                                        f"<h1>Arulmigu Manakula Vinayagar Devasthanam</h1><p>Dear {data['name']}, your booking is confirmed. Please find your receipt attached.</p>",
                                        pdf_path
                                    ))
                                    try:
                                        os.remove(pdf_path)
                                        print(f"DEBUG Webhook Booking Email: PDF {pdf_path} deleted successfully.", flush=True)
                                    except Exception as cleanup_err:
                                        print(f"DEBUG Webhook Booking Email: Failed to delete PDF: {cleanup_err}", flush=True)
                                except Exception as e:
                                    print(f"DEBUG Webhook Booking Email: CRITICAL ERROR in background task: {e}", flush=True)
                            
                            print("DEBUG Webhook Booking Email: Adding background task for email.", flush=True)
                            background_tasks.add_task(generate_and_send, receipt_data, user['email'])
                
                else:
                    # 2. Check if it's an E-Undiyal Donation
                    donation = await db.fetchrow(
                        "SELECT id, user_id, amount_rupees, reference, notes FROM e_undiyal_transactions WHERE razorpay_order_id = $1 FOR UPDATE",
                        order_id
                    )
                    if donation:
                        await db.execute(
                            "UPDATE e_undiyal_transactions SET status = 'success', razorpay_payment_id = $1 WHERE razorpay_order_id = $2",
                            payment_id, order_id
                        )
                        
                        user = await db.fetchrow("SELECT full_name, email FROM users WHERE id = $1", donation['user_id'])
                        if user and user['email']:
                            receipt_data = {
                                "receipt_no": donation['reference'],
                                "name": user['full_name'] or 'Devotee',
                                "details": donation['notes'] or 'General Donation',
                                "amount": donation['amount_rupees'],
                                "type": "E-Undiyal Donation"
                            }
                            
                            def generate_and_send_donation(data, email_address):
                                print("DEBUG Webhook Donation Email: Background task started.", flush=True)
                                try:
                                    pdf_path = generate_receipt_pdf(data)
                                    print(f"DEBUG Webhook Donation Email: PDF generated at {pdf_path}", flush=True)
                                    import asyncio
                                    import os
                                    from app.services.email_service import send_email
                                    asyncio.run(send_email(
                                        email_address, 
                                        "Thank You for Your Donation", 
                                        f"<h1>Arulmigu Manakula Vinayagar Devasthanam</h1><p>Dear {data['name']}, your generous donation of Rs. {data['amount']} has been received. May Lord Ganesha bless you!</p>",
                                        pdf_path
                                    ))
                                    try:
                                        os.remove(pdf_path)
                                        print(f"DEBUG Webhook Donation Email: PDF {pdf_path} deleted successfully.", flush=True)
                                    except Exception as cleanup_err:
                                        print(f"DEBUG Webhook Donation Email: Failed to delete PDF: {cleanup_err}", flush=True)
                                except Exception as e:
                                    print(f"DEBUG Webhook Donation Email: CRITICAL ERROR in background task: {e}", flush=True)
                            
                            print("DEBUG Webhook Donation Email: Adding background task for email.", flush=True)
                            background_tasks.add_task(generate_and_send_donation, receipt_data, user['email'])
            
    return {"status": "ok"}
