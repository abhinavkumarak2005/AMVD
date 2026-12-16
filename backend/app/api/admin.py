from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from typing import List, Optional, Any
from asyncpg import Connection
from app.core.database import get_db
from app.core.audit import log_audit, compute_diff
from app.core.auth import get_current_admin, get_current_super_admin, require_permission, get_user_permissions, get_current_user, supabase_admin
from app.services.email_service import send_email
from app.services.pdf_generator import generate_report_pdf
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
import io
import json
import os
import re
from datetime import datetime
import pytz

router = APIRouter()


def _build_ist_date_filter(
    start_date: Optional[str],
    end_date: Optional[str],
    column: str = "t.created_at",
    start_idx: int = 1,
):
    """Build SQL IST date bounds clause and asyncpg parameter list for optional start/end YYYY-MM-DD."""
    date_filter = ""
    args = []
    ist = pytz.timezone("Asia/Kolkata")
    if start_date:
        dt_start = ist.localize(datetime.strptime(start_date, "%Y-%m-%d")).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        date_filter += f" AND {column} >= ${start_idx + len(args)}"
        args.append(dt_start)
    if end_date:
        dt_end = ist.localize(datetime.strptime(end_date, "%Y-%m-%d")).replace(
            hour=23, minute=59, second=59, microsecond=999999
        )
        date_filter += f" AND {column} <= ${start_idx + len(args)}"
        args.append(dt_end)
    return date_filter, args

@router.get("/my_permissions")
async def get_my_permissions(user_id: str = Depends(get_current_user), db: Connection = Depends(get_db)):
    perms = await get_user_permissions(user_id, db)
    return perms

# --- BOOKINGS MANAGEMENT ---

@router.get("/bookings")
async def get_bookings(
    db: Connection = Depends(get_db),
    admin_id: str = Depends(get_current_admin),
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    phone: Optional[str] = None
):
    query = """
        SELECT b.id::text, b.date::text, b.session, b.status::text, b.reference,
               b.amount_rupees, b.num_persons, b.rejection_reason, b.admin_notes,
               b.hold_id::text, b.created_at::text,
               (SELECT razorpay_order_id FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1) as razorpay_order_id,
               (SELECT razorpay_payment_id FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1) as razorpay_payment_id,
               (SELECT method FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1) as payment_method,
               s.name as service_name, s.category as service_category,
               u.full_name as user_name, u.email as user_email, u.phone as user_phone,
               COALESCE(
                   (
                       SELECT json_agg(
                           json_build_object(
                               'full_name', bp.full_name,
                               'age', bp.age,
                               'relation', bp.relation,
                               'phone', bp.phone,
                               'email', bp.email
                           )
                           ORDER BY bp.sort_order
                       )
                       FROM booking_persons bp
                       WHERE bp.booking_id = b.id
                   ),
                   '[]'::json
               ) as persons
        FROM bookings b
        LEFT JOIN services s ON b.service_id = s.id
        LEFT JOIN users u ON b.user_id = u.id
        WHERE 1=1
    """
    args = []
    idx = 1

    date_clause, date_args = _build_ist_date_filter(start_date, end_date, column="b.created_at", start_idx=idx)
    query += date_clause
    args.extend(date_args)
    idx += len(date_args)

    if phone:
        clean_digits = re.sub(r"\D", "", phone)
        if clean_digits:
            query += f" AND (u.phone ILIKE ${idx} OR REGEXP_REPLACE(COALESCE(u.phone, ''), '[^0-9]', '', 'g') ILIKE ${idx+1} OR EXISTS (SELECT 1 FROM booking_persons bp2 WHERE bp2.booking_id = b.id AND bp2.phone ILIKE ${idx}))"
            args.extend([f"%{phone.strip()}%", f"%{clean_digits}%"])
            idx += 2
        else:
            query += f" AND u.phone ILIKE ${idx}"
            args.append(f"%{phone.strip()}%")
            idx += 1

    if status:
        query += f" AND b.status = ${idx}"
        args.append(status)
        idx += 1

    query += " ORDER BY b.created_at DESC"

    # Auto-cancel old pending bookings
    await db.execute("UPDATE bookings SET status = 'cancelled' WHERE status = 'pending_payment' AND created_at < NOW() - INTERVAL '15 minutes'")

    records = await db.fetch(query, *args)
    results = []
    for r in records:
        row = dict(r)
        if isinstance(row.get("persons"), str):
            row["persons"] = json.loads(row["persons"])
        elif row.get("persons") is None:
            row["persons"] = []
        results.append(row)
    return results

class BookingStatusUpdate(BaseModel):
    status: str
    reason: Optional[str] = None

@router.put("/bookings/{booking_id}/status")
async def update_booking_status(
    booking_id: str, 
    update: BookingStatusUpdate, 
    background_tasks: BackgroundTasks,
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(get_current_admin)
):
    if update.status not in ['confirmed', 'cancelled']:
        raise HTTPException(400, "Invalid status. Must be confirmed or cancelled.")

    async with db.transaction():
        booking = await db.fetchrow(
            """
            SELECT b.*, s.name as service_name, u.full_name, u.email 
            FROM bookings b
            JOIN services s ON b.service_id = s.id
            JOIN users u ON b.user_id = u.id
            WHERE b.id = $1 FOR UPDATE
            """, 
            booking_id
        )
        if not booking:
            raise HTTPException(404, "Booking not found")

        # Update status
        await db.execute("UPDATE bookings SET status = $1 WHERE id = $2", update.status, booking_id)

        # If cancelled, release slot capacity
        if update.status == 'cancelled' and booking['status'] == 'confirmed':
            await db.execute(
                """
                UPDATE slot_inventory 
                SET confirmed_count = GREATEST(0, confirmed_count - $1)
                WHERE service_id = $2 AND date = $3 AND session = $4
                """,
                booking['num_persons'], booking['service_id'], booking['date'], booking['session']
            )

        # If cancelled, send cancellation email
        if update.status == 'cancelled' and booking['email']:
            reason_text = f"<p>Reason: {update.reason}</p>" if update.reason else ""
            html = f"""
                <h1>Arulmigu Manakula Vinayagar Devasthanam</h1>
                <p>Dear {booking['full_name']},</p>
                <p>We regret to inform you that your booking for {booking['service_name']} on {booking['date']} (Ref: {booking['reference']}) has been cancelled.</p>
                {reason_text}
                <p>If you are eligible for a refund, our team will contact you shortly using your registered details to process the refund.</p>
            """
            
            def send_cancellation_email(to_email, body):
                import asyncio
                asyncio.run(send_email(to_email, "Booking Cancellation Notice", body))
                
            background_tasks.add_task(send_cancellation_email, booking['email'], html)

    await log_audit(db, admin_id, f"UPDATE_BOOKING_STATUS_{update.status.upper()}", "booking", booking_id, {"status": update.status, "reason": getattr(update, "reason", "")})
    return {"status": "success", "new_status": update.status}

# --- CALENDAR MANAGEMENT ---

class BlockDateRequest(BaseModel):
    date: str
    reason: str
    service_id: Optional[str] = None

@router.post("/calendar/block")
async def block_date(
    req: BlockDateRequest, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_bookings')),
):
    # Convert string to date object for asyncpg
    try:
        parsed_date = datetime.strptime(req.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD")

    # Check if bookings already exist on this date (optionally filter by service_id)
    query = """
        SELECT b.id, b.reference, s.name as service, u.full_name, u.phone
        FROM bookings b
        JOIN services s ON b.service_id = s.id
        JOIN users u ON b.user_id = u.id
        WHERE b.date = $1::date AND b.status IN ('confirmed', 'pending_approval')
    """
    args = [parsed_date]
    if req.service_id:
        query += " AND b.service_id = $2"
        args.append(req.service_id)
        
    existing_bookings = await db.fetch(query, *args)
    
    # Just insert block record, but warn admin if bookings exist
    if req.service_id:
        await db.execute(
            """
            INSERT INTO calendar_dates (date, status, special_instructions, blocked_service_ids)
            VALUES ($1::date, 'partial'::calendar_status, $2, ARRAY[$3::uuid])
            ON CONFLICT (date) DO UPDATE SET 
                status = CASE WHEN calendar_dates.status = 'blocked'::calendar_status THEN 'blocked'::calendar_status ELSE 'partial'::calendar_status END,
                special_instructions = EXCLUDED.special_instructions,
                blocked_service_ids = array_append(calendar_dates.blocked_service_ids, $3::uuid)
            """,
            parsed_date, req.reason, req.service_id
        )
    else:
        await db.execute(
            """
            INSERT INTO calendar_dates (date, status, special_instructions)
            VALUES ($1::date, 'blocked'::calendar_status, $2)
            ON CONFLICT (date) DO UPDATE SET 
                status = 'blocked'::calendar_status,
                special_instructions = EXCLUDED.special_instructions
            """,
            parsed_date, req.reason
        )
    
    await log_audit(db, admin_id, "BLOCK_CALENDAR_DATE", "calendar", req.date, req.model_dump(mode="json"))
    return {
        "status": "success",
        "message": f"Date {req.date} blocked.",
        "affected_bookings": [dict(b) for b in existing_bookings]
    }

@router.get("/calendar/blocks")
async def get_blocked_dates(db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_calendar'))):
    records = await db.fetch("SELECT date, status, special_instructions as reason, blocked_service_ids FROM calendar_dates WHERE status IN ('blocked', 'partial') ORDER BY date")
    return [{
        "date": r['date'].isoformat(), 
        "reason": r['reason'],
        "status": r['status'],
        "service_ids": r['blocked_service_ids'] or []
    } for r in records]

@router.delete("/calendar/block/{date_str}")
async def unblock_date(date_str: str, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_calendar'))):
    try:
        parsed_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD")
        
    await db.execute("DELETE FROM calendar_dates WHERE date = $1::date", parsed_date)
    await log_audit(db, admin_id, "UNBLOCK_CALENDAR_DATE", "calendar", date_str)
    return {"status": "success"}

# --- SERVICES MANAGEMENT ---

@router.get("/services")
async def get_admin_services(db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_services'))):
    records = await db.fetch("SELECT id, name, category, price_rupees, slot_capacity, advance_days, max_persons, sessions::text, available_days::text FROM services WHERE is_active = true ORDER BY name")
    return [
        {
            **dict(r), 
            "sessions": json.loads(r["sessions"]) if r["sessions"] else ["Morning", "Evening", "All Day"],
            "available_days": json.loads(r["available_days"]) if r["available_days"] else [0,1,2,3,4,5,6]
        } 
        for r in records
    ]

class UpdateServiceRequest(BaseModel):
    price_rupees: int
    slot_capacity: int
    advance_days: int
    max_persons: int
    sessions: List[str]
    available_days: Optional[List[int]] = None

@router.put("/services/{service_id}")
async def update_service(
    service_id: str, 
    update: UpdateServiceRequest, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_services'))
):
    old_record = await db.fetchrow("SELECT price_rupees, slot_capacity, advance_days, max_persons, sessions::text, available_days::text FROM services WHERE id = $1", service_id)
    old_dict = dict(old_record) if old_record else {}
    if "sessions" in old_dict and old_dict["sessions"]:
        old_dict["sessions"] = json.loads(old_dict["sessions"])
    if "available_days" in old_dict and old_dict["available_days"]:
        old_dict["available_days"] = json.loads(old_dict["available_days"])

    await db.execute(
        "UPDATE services SET price_rupees = $1, slot_capacity = $2, advance_days = $3, max_persons = $4, sessions = $5::jsonb, available_days = COALESCE($6::jsonb, available_days) WHERE id = $7",
        update.price_rupees, update.slot_capacity, update.advance_days, update.max_persons,
        json.dumps(update.sessions),
        json.dumps(update.available_days) if update.available_days is not None else None, 
        service_id
    )
    diff = compute_diff(old_dict, update.model_dump(mode="json"))
    if diff:
        await log_audit(db, admin_id, "UPDATE_SERVICE", "service", service_id, diff)
    return {"status": "success"}

class CreateServiceRequest(BaseModel):
    name: str
    category: str
    price_rupees: int
    slot_capacity: int
    advance_days: int
    max_persons: int
    sessions: List[str]
    available_days: List[int]

@router.post("/services")
async def create_service(
    req: CreateServiceRequest, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_services'))
):
    service_id = await db.fetchval(
        """
        INSERT INTO services (name, category, session_type, price_rupees, slot_capacity, advance_days, max_persons, sessions, available_days)
        VALUES ($1, $2, 'all_day', $3, $4, $5, $6, $7::jsonb, $8::jsonb)
        RETURNING id
        """,
        req.name, req.category, req.price_rupees, req.slot_capacity, req.advance_days, req.max_persons,
        json.dumps(req.sessions), json.dumps(req.available_days)
    )
    await log_audit(db, admin_id, "CREATE_SERVICE", "service", str(service_id), req.model_dump(mode="json"))
    return {"status": "success", "id": service_id}

@router.delete("/services/{service_id}")
async def delete_service(
    service_id: str, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_services'))
):
    await db.execute("UPDATE services SET is_active = false WHERE id = $1", service_id)
    await log_audit(db, admin_id, "DELETE_SERVICE", "service", service_id, {})
    return {"status": "success"}

# --- USERS MANAGEMENT ---

@router.get("/users")
async def get_users(db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_users'))):
    records = await db.fetch("""
        SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
               (a.email_confirmed_at IS NOT NULL) AS is_verified
        FROM public.users u
        LEFT JOIN auth.users a ON u.id = a.id
        ORDER BY u.created_at DESC
    """)
    return [dict(r) for r in records]

@router.get("/users/check-email")
async def check_email_availability(email: str, db: Connection = Depends(get_db)):
    exists = await db.fetchval("SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)", email.strip())
    return {"available": not bool(exists), "exists": bool(exists)}

@router.get("/users/check-phone")
async def check_phone_availability(phone: str, country_code: Optional[str] = None, db: Connection = Depends(get_db)):
    normalized = phone.strip()
    full_digits = re.sub(r"\D", "", normalized)
    national_digits = re.sub(r"\D", "", normalized.removeprefix(country_code or "")) if country_code else full_digits
    if not full_digits:
        raise HTTPException(400, "Phone number is required")

    exists = await db.fetchval(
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
    return {"available": not bool(exists), "exists": bool(exists)}

class CreateUserRequest(BaseModel):
    full_name: str
    email: str
    phone: Optional[str] = None
    role: str
    password: str

@router.post("/users")
async def create_user(
    req: CreateUserRequest,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_users'))
):
    role_exists = await db.fetchval("SELECT name FROM roles WHERE name = $1", req.role)
    if not role_exists:
        raise HTTPException(400, "Invalid role selected")

    existing = await db.fetchval("SELECT id FROM users WHERE email = $1", req.email)
    if existing:
        raise HTTPException(400, "User with this email already exists")

    try:
        res = supabase_admin.auth.admin.create_user({
            "email": req.email,
            "password": req.password,
            "email_confirm": True,
            "user_metadata": {"full_name": req.full_name, "phone": req.phone or ""},
            "phone": req.phone if req.phone else None
        })
        if not res or not res.user:
            raise HTTPException(400, "Failed to create user in auth system")
        
        user_id = res.user.id
        await db.execute(
            """
            INSERT INTO users (id, full_name, email, phone, role, is_active)
            VALUES ($1, $2, $3, $4, $5, true)
            ON CONFLICT (id) DO UPDATE SET role = $5, full_name = $2, phone = $4, is_active = true
            """,
            user_id, req.full_name, req.email, req.phone, req.role
        )
        await log_audit(db, admin_id, "CREATE_USER", "user", str(user_id), {"email": req.email, "role": req.role, "full_name": req.full_name})
        return {"status": "success", "user_id": str(user_id)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(400, detail=str(e))

class UpdateUserStatusRequest(BaseModel):
    is_active: bool

@router.put("/users/{user_id}/status")
async def update_user_status(
    user_id: str,
    req: UpdateUserStatusRequest,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_users'))
):
    user = await db.fetchrow("SELECT id, role, is_active FROM users WHERE id = $1", user_id)
    if not user:
        raise HTTPException(404, "User not found")
        
    if str(user['id']) == str(admin_id) and not req.is_active:
        raise HTTPException(400, "You cannot disable your own account")
        
    if user['role'] == 'super_admin' and not req.is_active:
        raise HTTPException(400, "Cannot disable super admin account")

    await db.execute("UPDATE users SET is_active = $1 WHERE id = $2", req.is_active, user_id)
    
    try:
        ban_duration = "876000h" if not req.is_active else "0s"
        supabase_admin.auth.admin.update_user_by_id(user_id, {"ban_duration": ban_duration})
    except Exception:
        pass

    await log_audit(db, admin_id, "UPDATE_USER_STATUS", "user", user_id, {"is_active": req.is_active})
    return {"status": "success"}

class UpdateRoleRequest(BaseModel):
    role: str

@router.put("/users/{user_id}/role")
async def update_user_role(
    user_id: str, 
    update: UpdateRoleRequest, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_users'))
):
    role_exists = await db.fetchval("SELECT name FROM roles WHERE name = $1", update.role)
    if not role_exists:
        raise HTTPException(400, "Invalid role")
        
    await db.execute("UPDATE users SET role = $1 WHERE id = $2", update.role, user_id)
    return {"status": "success"}

@router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_users'))
):
    user = await db.fetchrow("SELECT id, role, email FROM users WHERE id = $1", user_id)
    if not user:
        raise HTTPException(404, "User not found")
        
    if user['role'] != 'devotee':
        raise HTTPException(400, "Only devotee accounts can be deleted. For staff/admin, disable their account or change their role.")
        
    booking_count = await db.fetchval("SELECT COUNT(*) FROM bookings WHERE user_id = $1", user_id)
    donation_count = await db.fetchval("SELECT COUNT(*) FROM e_undiyal_transactions WHERE user_id = $1", user_id)
    
    if booking_count > 0 or donation_count > 0:
        await db.execute("""
            UPDATE users 
            SET is_active = false,
                full_name = 'Deleted Devotee',
                email = 'deleted_' || id || '@deleted.local',
                phone = NULL
            WHERE id = $1
        """, user_id)
        try:
            supabase_admin.auth.admin.delete_user(user_id)
        except Exception:
            pass
    else:
        try:
            supabase_admin.auth.admin.delete_user(user_id)
        except Exception:
            pass
        await db.execute("DELETE FROM users WHERE id = $1", user_id)
        
    await log_audit(db, admin_id, "DELETE_DEVOTEE", "user", user_id, {"email": user['email']})
    return {"status": "success"}

# --- ROLES MANAGEMENT ---
@router.get("/roles")
async def get_roles(db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_roles'))):
    records = await db.fetch("SELECT name, permissions FROM roles")
    import json
    return [{"name": r['name'], "permissions": json.loads(r['permissions']) if isinstance(r['permissions'], str) else r['permissions']} for r in records]

class RoleCreateUpdate(BaseModel):
    name: str
    permissions: dict

@router.post("/roles")
async def create_role(req: RoleCreateUpdate, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_roles'))):
    import json
    formatted = req.name.strip().lower().replace(" ", "_")
    try:
        await db.execute("INSERT INTO roles (name, permissions) VALUES ($1, $2)", formatted, json.dumps(req.permissions))
    except Exception:
        raise HTTPException(status_code=400, detail="Role already exists")
    await log_audit(db, admin_id, "CREATE_ROLE", "role", formatted, req.model_dump(mode="json"))
    return {"status": "success"}

@router.put("/roles/{role_name}")
async def update_role(role_name: str, req: RoleCreateUpdate, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_roles'))):
    import json
    old = await db.fetchval("SELECT permissions FROM roles WHERE name = $1", role_name)
    old_perms = json.loads(old) if old and isinstance(old, str) else (old if old else {})
    
    await db.execute("UPDATE roles SET permissions = $1 WHERE name = $2", json.dumps(req.permissions), role_name)
    
    diff = compute_diff({"permissions": old_perms}, {"permissions": req.permissions})
    if diff:
        await log_audit(db, admin_id, "UPDATE_ROLE", "role", role_name, diff)
    return {"status": "success"}

class RenameRoleRequest(BaseModel):
    new_name: str

@router.put("/roles/{role_name}/rename")
async def rename_role(
    role_name: str,
    req: RenameRoleRequest,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_roles'))
):
    protected = ['super_admin', 'admin', 'devotee', 'staff']
    if role_name in protected:
        raise HTTPException(400, f"Cannot rename protected system role '{role_name}'")
        
    new_formatted = req.new_name.strip().lower().replace(" ", "_")
    if not new_formatted:
        raise HTTPException(400, "Role name cannot be empty")
        
    if new_formatted in protected:
        raise HTTPException(400, "Cannot rename to a protected system role name")
        
    exists = await db.fetchval("SELECT name FROM roles WHERE name = $1", new_formatted)
    if exists:
        raise HTTPException(400, f"Role '{new_formatted}' already exists")
        
    async with db.transaction():
        perms = await db.fetchval("SELECT permissions FROM roles WHERE name = $1", role_name)
        if not perms:
            raise HTTPException(404, "Role not found")
            
        await db.execute("INSERT INTO roles (name, permissions) VALUES ($1, $2)", new_formatted, perms)
        await db.execute("UPDATE users SET role = $1 WHERE role = $2", new_formatted, role_name)
        await db.execute("DELETE FROM roles WHERE name = $1", role_name)
        
    await log_audit(db, admin_id, "RENAME_ROLE", "role", role_name, {"old_name": role_name, "new_name": new_formatted})
    return {"status": "success", "name": new_formatted}

@router.delete("/roles/{role_name}")
async def delete_role(
    role_name: str,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_roles'))
):
    protected = ['super_admin', 'admin', 'devotee', 'staff']
    if role_name in protected:
        raise HTTPException(400, f"Cannot delete protected system role '{role_name}'")
        
    count = await db.fetchval("SELECT COUNT(*) FROM users WHERE role = $1", role_name)
    if count > 0:
        raise HTTPException(400, f"Cannot delete role '{role_name}' because {count} user(s) currently have this role. Please reassign them first.")
        
    await db.execute("DELETE FROM roles WHERE name = $1", role_name)
    await log_audit(db, admin_id, "DELETE_ROLE", "role", role_name, {})
    return {"status": "success"}

# --- SERVICE SUB MENU (CATEGORIES) MANAGEMENT ---
class ServiceCategoryCreateUpdate(BaseModel):
    name: str
    description: Optional[str] = None
    sort_order: Optional[int] = 0

@router.get("/service-categories")
async def get_service_categories(db: Connection = Depends(get_db)):
    rows = await db.fetch("SELECT * FROM service_categories ORDER BY sort_order ASC, name ASC")
    return [dict(r) for r in rows]

@router.post("/service-categories")
async def create_service_category(
    req: ServiceCategoryCreateUpdate,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_services'))
):
    slug = req.name.strip().lower().replace(" ", "_")
    try:
        cat_id = await db.fetchval("""
            INSERT INTO service_categories (name, slug, description, sort_order)
            VALUES ($1, $2, $3, $4)
            RETURNING id
        """, req.name.strip(), slug, req.description, req.sort_order or 0)
    except Exception:
        raise HTTPException(400, "Category already exists")
        
    await log_audit(db, admin_id, "CREATE_CATEGORY", "service_category", str(cat_id), req.model_dump())
    return {"status": "success", "id": str(cat_id)}

@router.put("/service-categories/{category_id}")
async def update_service_category(
    category_id: str,
    req: ServiceCategoryCreateUpdate,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_services'))
):
    slug = req.name.strip().lower().replace(" ", "_")
    old_name = await db.fetchval("SELECT name FROM service_categories WHERE id = $1", category_id)
    if not old_name:
        raise HTTPException(404, "Category not found")
        
    await db.execute("""
        UPDATE service_categories 
        SET name = $1, slug = $2, description = $3, sort_order = $4
        WHERE id = $5
    """, req.name.strip(), slug, req.description, req.sort_order or 0, category_id)
    
    if old_name != req.name.strip():
        await db.execute("UPDATE services SET category = $1 WHERE category = $2", req.name.strip(), old_name)
        
    await log_audit(db, admin_id, "UPDATE_CATEGORY", "service_category", category_id, req.model_dump())
    return {"status": "success"}

@router.delete("/service-categories/{category_id}")
async def delete_service_category(
    category_id: str,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('manage_services'))
):
    cat = await db.fetchrow("SELECT name FROM service_categories WHERE id = $1", category_id)
    if not cat:
        raise HTTPException(404, "Category not found")
        
    count = await db.fetchval("SELECT COUNT(*) FROM services WHERE category ILIKE $1", cat['name'])
    if count > 0:
        raise HTTPException(400, f"Cannot delete category '{cat['name']}' because {count} service(s) belong to it. Reassign or update those services first.")
        
    await db.execute("DELETE FROM service_categories WHERE id = $1", category_id)
    await log_audit(db, admin_id, "DELETE_CATEGORY", "service_category", category_id, {})
    return {"status": "success"}

# --- NOTICES MANAGEMENT ---

@router.get("/notices")
async def get_notices(db: Connection = Depends(get_db)):
    records = await db.fetch("SELECT * FROM notices ORDER BY created_at DESC")
    return [dict(r) for r in records]

class CreateNoticeRequest(BaseModel):
    title: str
    body: str
    type: str  # banner, popup, dashboard
    is_active: bool

@router.post("/notices")
async def create_notice(req: CreateNoticeRequest, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_notices'))):
    n_id = await db.fetchval(
        "INSERT INTO notices (title, body, type, is_active) VALUES ($1, $2, $3, $4) RETURNING id",
        req.title, req.body, req.type, req.is_active
    )
    await log_audit(db, admin_id, "CREATE_NOTICE", "notice", str(n_id), req.model_dump(mode="json"))
    return {"status": "success"}

@router.put("/notices/{notice_id}")
async def update_notice(notice_id: str, req: CreateNoticeRequest, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_notices'))):
    old_record = await db.fetchrow("SELECT title, body, type, is_active FROM notices WHERE id = $1", notice_id)
    old_dict = dict(old_record) if old_record else {}
    
    await db.execute(
        "UPDATE notices SET title = $1, body = $2, type = $3, is_active = $4 WHERE id = $5",
        req.title, req.body, req.type, req.is_active, notice_id
    )
    
    diff = compute_diff(old_dict, req.model_dump(mode="json"))
    if diff:
        await log_audit(db, admin_id, "UPDATE_NOTICE", "notice", notice_id, diff)
    return {"status": "success"}

@router.delete("/notices/{notice_id}")
async def delete_notice(notice_id: str, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_notices'))):
    await db.execute("DELETE FROM notices WHERE id = $1", notice_id)
    await log_audit(db, admin_id, "DELETE_NOTICE", "notice", notice_id)
    return {"status": "success"}

# --- DASHBOARD & ANALYTICS ---

@router.get("/dashboard")
async def get_dashboard_metrics(
    start_date: Optional[str] = None, 
    end_date: Optional[str] = None, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(get_current_admin)
):
    plain_filter, plain_args = _build_ist_date_filter(start_date, end_date, column="created_at")
    booking_filter, booking_args = _build_ist_date_filter(start_date, end_date, column="b.created_at")
    donation_filter, donation_args = _build_ist_date_filter(start_date, end_date, column="d.created_at")

    # Bookings metrics
    bookings_stats = await db.fetchrow(f"""
        SELECT 
            COUNT(id) as total_bookings,
            COALESCE(SUM(CASE WHEN status = 'confirmed' THEN amount_rupees ELSE 0 END), 0) as total_revenue
        FROM bookings
        WHERE 1=1{plain_filter}
    """, *plain_args)

    # Donations metrics
    donations_stats = await db.fetchrow(f"""
        SELECT 
            COUNT(id) as donations_count,
            COALESCE(SUM(CASE WHEN status = 'success' THEN amount_rupees ELSE 0 END), 0) as total_donations
        FROM e_undiyal_transactions
        WHERE 1=1{plain_filter}
    """, *plain_args)

    # Occupancy rate (mock for now)
    occupancy_rate = "85%"

    # Recent bookings
    recent_bookings = await db.fetch(f"""
        SELECT b.id, b.date, b.session, b.status,
               COALESCE(s.name, 'Temple Seva') as service_name,
               COALESCE(u.full_name, 'Devotee') as user_name
        FROM bookings b
        LEFT JOIN services s ON b.service_id = s.id
        LEFT JOIN users u ON b.user_id = u.id
        WHERE 1=1{booking_filter}
        ORDER BY b.created_at DESC
        LIMIT 50
    """, *booking_args)

    # Recent donations
    recent_donations = await db.fetch(f"""
        SELECT d.id, d.amount_rupees, d.reference,
               COALESCE(u.full_name, 'Anonymous Devotee') as user_name,
               d.created_at
        FROM e_undiyal_transactions d
        LEFT JOIN users u ON d.user_id = u.id
        WHERE 1=1{donation_filter}
        ORDER BY d.created_at DESC
        LIMIT 50
    """, *donation_args)

    return {
        "revenue": bookings_stats['total_revenue'],
        "bookings": bookings_stats['total_bookings'],
        "occupancy_rate": occupancy_rate,
        "donations_count": donations_stats['donations_count'],
        "total_donations": donations_stats['total_donations'],
        "recent_bookings": [dict(r) for r in recent_bookings],
        "recent_donations": [{**dict(r), "created_at": r["created_at"].isoformat()} for r in recent_donations]
    }


@router.get("/email-quota")
async def get_admin_email_quota(
    db: Connection = Depends(get_db),
    admin_id: str = Depends(get_current_admin),
):
    from datetime import timezone
    from app.core.config import settings
    from app.services.email_service import fetch_resend_live_usage

    now_utc = datetime.now(timezone.utc)
    today_utc = now_utc.date()
    month_start = today_utc.replace(day=1)

    db_otp_today = int(
        await db.fetchval(
            "SELECT COALESCE(otp_count, 0) FROM public.email_daily_quota WHERE quota_date = $1",
            today_utc,
        )
        or 0
    )
    db_otp_month = int(
        await db.fetchval(
            "SELECT COALESCE(SUM(otp_count), 0)::int FROM public.email_daily_quota WHERE quota_date >= $1",
            month_start,
        )
        or 0
    )

    resend_live = await fetch_resend_live_usage()
    monthly_limit = settings.EMAIL_MONTHLY_LIMIT
    daily_otp_limit = settings.OTP_DAILY_LIMIT

    if resend_live.get("available"):
        monthly_sent = int(resend_live["monthly_sent"])
        daily_emails_sent = int(resend_live["daily_emails_sent"])
    else:
        monthly_sent = db_otp_month
        daily_emails_sent = db_otp_today

    monthly_remaining = max(0, monthly_limit - monthly_sent)
    daily_otp_remaining = max(0, daily_otp_limit - db_otp_today, )
    # Also ensure daily remaining reflects Resend's 100/day total email ceiling
    if resend_live.get("available"):
        daily_otp_remaining = min(daily_otp_remaining, max(0, daily_otp_limit - daily_emails_sent))

    sender = (
        settings.RESEND_FROM_EMAIL
        or settings.SMTP_FROM_EMAIL
        or settings.SMTP_USER
        or "onboarding@resend.dev"
    )
    return {
        "provider": "resend_https" if settings.RESEND_API_KEY else "smtp",
        "sender": sender,
        "domain": resend_live.get("domain", sender.split("@")[-1]),
        "domain_status": resend_live.get("domain_status", "unknown"),
        "source": resend_live.get("source", "database"),
        "month_label": now_utc.strftime("%B %Y (UTC)"),
        "monthly_limit": monthly_limit,
        "monthly_sent": monthly_sent,
        "monthly_remaining": monthly_remaining,
        "daily_otp_limit": daily_otp_limit,
        "daily_otp_sent": db_otp_today,
        "daily_emails_sent": daily_emails_sent,
        "daily_otp_remaining": daily_otp_remaining,
    }

# --- DONATIONS ---

@router.get("/donations")
async def get_donations(
    start_date: Optional[str] = None, 
    end_date: Optional[str] = None, 
    phone: Optional[str] = None,
    status: Optional[str] = None,
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('view_reports'))
):
    query = """
        SELECT d.id, d.reference, d.amount_rupees, d.status, d.created_at::text, d.notes,
               d.razorpay_order_id, d.razorpay_payment_id,
               COALESCE(u.full_name, 'Anonymous Devotee') as user_name,
               COALESCE(u.email, '') as user_email,
               COALESCE(u.phone, '') as user_phone
        FROM e_undiyal_transactions d
        LEFT JOIN users u ON d.user_id = u.id
        WHERE 1=1
    """
    args = []
    idx = 1
    
    # Auto-cancel old initiated donations
    await db.execute("UPDATE e_undiyal_transactions SET status = 'cancelled' WHERE status = 'initiated' AND created_at < NOW() - INTERVAL '15 minutes'")
    
    date_clause, date_args = _build_ist_date_filter(start_date, end_date, column="d.created_at", start_idx=idx)
    query += date_clause
    args.extend(date_args)
    idx += len(date_args)
        
    if phone:
        query += f" AND u.phone ILIKE ${idx}"
        args.append(f"%{phone}%")
        idx += 1
        
    if status:
        query += f" AND d.status = ${idx}"
        args.append(status)
        idx += 1
        
    query += " ORDER BY d.created_at DESC"
    
    records = await db.fetch(query, *args)
    return [dict(r) for r in records]

class DonationStatusUpdate(BaseModel):
    status: str

@router.put("/donations/{donation_id}/status")
async def update_donation_status(
    donation_id: str, 
    update: DonationStatusUpdate, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('view_reports'))
):
    if update.status not in ['success', 'cancelled', 'failed']:
        raise HTTPException(400, "Invalid status.")

    async with db.transaction():
        donation = await db.fetchrow("SELECT id, status FROM e_undiyal_transactions WHERE id = $1 FOR UPDATE", donation_id)
        if not donation:
            raise HTTPException(404, "Donation not found")

        await db.execute("UPDATE e_undiyal_transactions SET status = $1 WHERE id = $2", update.status, donation_id)

    return {"status": "success", "new_status": update.status}

# --- AUDIT LOGS ---
@router.get("/audit-logs")
async def get_audit_logs(
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_roles')),
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    category: Optional[str] = None
):
    query = "SELECT * FROM audit_logs WHERE 1=1"
    count_query = "SELECT COUNT(*) FROM audit_logs WHERE 1=1"
    args = []
    idx = 1
    
    if search:
        query += f" AND (user_name ILIKE ${idx} OR user_role ILIKE ${idx} OR action_type ILIKE ${idx} OR entity_type ILIKE ${idx} OR details::text ILIKE ${idx})"
        count_query += f" AND (user_name ILIKE ${idx} OR user_role ILIKE ${idx} OR action_type ILIKE ${idx} OR entity_type ILIKE ${idx} OR details::text ILIKE ${idx})"
        args.append(f"%{search}%")
        idx += 1
        
    date_clause, date_args = _build_ist_date_filter(start_date, end_date, column="created_at", start_idx=idx)
    if date_clause:
        query += date_clause
        count_query += date_clause
        args.extend(date_args)
        idx += len(date_args)
        
    if category == 'devotee':
        query += f" AND (user_role = 'devotee' OR action_type IN ('PAGE_VISIT', 'LOGIN', 'LOGOUT'))"
        count_query += f" AND (user_role = 'devotee' OR action_type IN ('PAGE_VISIT', 'LOGIN', 'LOGOUT'))"
    elif category == 'admin':
        query += f" AND (user_role != 'devotee' AND action_type NOT IN ('PAGE_VISIT', 'LOGIN', 'LOGOUT'))"
        count_query += f" AND (user_role != 'devotee' AND action_type NOT IN ('PAGE_VISIT', 'LOGIN', 'LOGOUT'))"
        
    total = await db.fetchval(count_query, *args)
    
    offset = (max(1, page) - 1) * page_size
    query += f" ORDER BY created_at DESC LIMIT ${idx} OFFSET ${idx+1}"
    args.extend([page_size, offset])
    
    logs = await db.fetch(query, *args)
    
    result = []
    for l in logs:
        d = dict(l)
        if d.get('created_at'):
            d['created_at'] = d['created_at'].isoformat()
        if d.get('id'):
            d['id'] = str(d['id'])
        if d.get('user_id'):
            d['user_id'] = str(d['user_id'])
        if d.get('details') and isinstance(d['details'], str):
            try:
                d['details'] = json.loads(d['details'])
            except:
                pass
        result.append(d)
        
    return {
        "total": total or 0,
        "page": page,
        "page_size": page_size,
        "logs": result
    }

class ActivityLogRequest(BaseModel):
    action_type: str  # 'PAGE_VISIT', 'LOGIN', 'LOGOUT'
    page_url: Optional[str] = None
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    user_role: Optional[str] = None
    details: Optional[dict] = None

@router.post("/audit-logs/activity")
async def record_activity(req: ActivityLogRequest, request: Request, db: Connection = Depends(get_db)):
    client_ip = request.client.host if request.client else None
    user_role = req.user_role or "devotee"
    user_name = req.user_name
    user_id = req.user_id
    
    if user_id:
        try:
            user_row = await db.fetchrow("SELECT full_name, role FROM users WHERE id = $1", user_id)
            if user_row:
                user_name = user_row['full_name'] or user_name
                user_role = user_row['role'] or user_role
        except Exception:
            pass

    details = req.details or {}
    if req.page_url:
        details['page'] = req.page_url
        
    await db.execute("""
        INSERT INTO audit_logs (user_id, user_name, user_role, action_type, entity_type, entity_id, details, ip_address)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    """, user_id, user_name or 'Devotee / Visitor', user_role, req.action_type, 'devotee_activity', req.page_url, json.dumps(details), client_ip)
    return {"status": "success"}

class ClientActionLog(BaseModel):
    action_type: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[dict] = None

@router.post("/audit-logs/client-action")
async def log_client_action(req: ClientActionLog, db: Connection = Depends(get_db), admin_id: str = Depends(get_current_admin)):
    await log_audit(db, admin_id, req.action_type, req.entity_type, req.entity_id, req.details)
    return {"status": "success"}

# --- TAX EXEMPTIONS ---

@router.get("/tax-exemptions")
async def get_tax_exemptions(db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_exemptions'))):
    records = await db.fetch("""
        SELECT t.*, 
               u.full_name as user_name, u.email as user_email, u.phone as user_phone,
               b.reference as booking_reference,
               d.reference as donation_reference,
               t.created_at::text, t.updated_at::text
        FROM tax_exemptions t
        JOIN users u ON t.user_id = u.id
        LEFT JOIN bookings b ON t.booking_id = b.id
        LEFT JOIN e_undiyal_transactions d ON t.ehundi_id = d.id
        ORDER BY t.created_at DESC
    """)
    return [dict(r) for r in records]

class ExemptionStatusUpdate(BaseModel):
    status: str
    message: Optional[str] = None

@router.put("/tax-exemptions/{exemption_id}/status")
async def update_exemption_status(
    exemption_id: str, 
    update: ExemptionStatusUpdate, 
    background_tasks: BackgroundTasks,
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('manage_exemptions'))
):
    if update.status not in ['pending', 'approved', 'rejected']:
        raise HTTPException(400, "Invalid status.")
        
    record = await db.fetchrow(
        "SELECT t.status, u.email as user_email, u.full_name as user_name FROM tax_exemptions t JOIN users u ON t.user_id = u.id WHERE t.id = $1", 
        exemption_id
    )
    if not record:
        raise HTTPException(404, "Request not found.")
        
    old_status = record["status"]
    await db.execute("UPDATE tax_exemptions SET status = $1, handled_by = $2, updated_at = NOW() WHERE id = $3", update.status, admin_id, exemption_id)
    
    if update.message and update.status in ['approved', 'rejected']:
        subject = f"Update on your 80G Tax Exemption Request: {update.status.title()}"
        body = f"<p>Dear {record['user_name']},</p><p>{update.message}</p>"
        background_tasks.add_task(send_email, record["user_email"], subject, body)
        
    await log_audit(db, admin_id, "UPDATE_EXEMPTION_STATUS", "tax_exemption", exemption_id, {"status": {"old": old_status, "new": update.status}})
    return {"status": "success"}

# --- REPORTS ---

@router.get("/reports/metrics")
async def get_report_metrics(
    start_date: Optional[str] = None, 
    end_date: Optional[str] = None, 
    db: Connection = Depends(get_db), 
    admin_id: str = Depends(require_permission('view_reports'))
):
    date_filter, date_args = _build_ist_date_filter(start_date, end_date, column="created_at")

    # Donations
    total_donations = await db.fetchval(f"SELECT COALESCE(SUM(amount_rupees), 0) FROM e_undiyal_transactions WHERE status = 'success'{date_filter}", *date_args)
    donors_count = await db.fetchval(f"SELECT COUNT(DISTINCT user_id) FROM e_undiyal_transactions WHERE status = 'success'{date_filter}", *date_args)
    total_donations_count = await db.fetchval(f"SELECT COUNT(*) FROM e_undiyal_transactions WHERE status = 'success'{date_filter}", *date_args)

    # Bookings
    total_bookings = await db.fetchval(f"SELECT COALESCE(SUM(amount_rupees), 0) FROM bookings WHERE status = 'confirmed'{date_filter}", *date_args)
    bookings_count = await db.fetchval(f"SELECT COUNT(*) FROM bookings WHERE status = 'confirmed'{date_filter}", *date_args)
    cancelled_bookings_count = await db.fetchval(f"SELECT COUNT(*) FROM bookings WHERE status = 'cancelled'{date_filter}", *date_args)
    
    # Today's Revenue in IST (independent of date filters)
    today = datetime.now(pytz.timezone("Asia/Kolkata")).replace(hour=0, minute=0, second=0, microsecond=0)
    today_donations = await db.fetchval("SELECT COALESCE(SUM(amount_rupees), 0) FROM e_undiyal_transactions WHERE status = 'success' AND created_at >= $1", today)
    today_bookings = await db.fetchval("SELECT COALESCE(SUM(amount_rupees), 0) FROM bookings WHERE status = 'confirmed' AND created_at >= $1", today)

    return {
        "total_revenue": total_donations + total_bookings,
        "donations_revenue": total_donations,
        "bookings_revenue": total_bookings,
        "donors_count": donors_count,
        "total_donations_count": total_donations_count,
        "bookings_count": bookings_count,
        "cancelled_bookings_count": cancelled_bookings_count,
        "today_revenue": today_donations + today_bookings
    }


def _format_ist_timestamp(ts: Any) -> str:
    if not ts:
        return ""
    ist = pytz.timezone("Asia/Kolkata")
    if isinstance(ts, str):
        ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if ts.tzinfo is None:
        ts = pytz.UTC.localize(ts)
    return ts.astimezone(ist).strftime("%d %b %Y, %I:%M:%S %p IST")


async def _fetch_spreadsheet_rows(type: str, start_date: Optional[str], end_date: Optional[str], db: Connection):
    date_filter, args = _build_ist_date_filter(start_date, end_date)
    if type == "bookings":
        query = f"""
            SELECT t.reference,
                   s.name as service,
                   t.date::text as seva_date,
                   t.session as timing_slot,
                   t.created_at as booked_at,
                   t.num_persons,
                   t.amount_rupees,
                   t.status::text as status,
                   COALESCE(u.full_name, '') as user_name,
                   COALESCE(u.phone, '') as user_phone,
                   COALESCE(
                       NULLIF(u.email, ''),
                       (SELECT bp.email FROM booking_persons bp WHERE bp.booking_id = t.id AND bp.email IS NOT NULL AND bp.email <> '' ORDER BY bp.sort_order LIMIT 1),
                       ''
                   ) as user_email
            FROM bookings t
            LEFT JOIN services s ON t.service_id = s.id
            LEFT JOIN users u ON t.user_id = u.id
            WHERE 1=1 {date_filter}
            ORDER BY t.created_at DESC
        """
        records = await db.fetch(query, *args)
        headers = [
            "Reference",
            "Service",
            "Seva Date",
            "Timing Slot",
            "Booking Timestamp (IST)",
            "Devotees",
            "Amount (INR)",
            "Status",
            "Devotee Name",
            "Phone",
            "Email",
        ]
        rows = [
            [
                r["reference"],
                r["service"] or "",
                r["seva_date"] or "",
                r["timing_slot"] or "",
                _format_ist_timestamp(r["booked_at"]),
                r["num_persons"] or 1,
                r["amount_rupees"] or 0,
                (r["status"] or "").upper(),
                r["user_name"],
                r["user_phone"],
                r["user_email"],
            ]
            for r in records
        ]
        return "Bookings", headers, rows, records

    query = f"""
        SELECT t.reference,
               t.created_at as donated_at,
               t.amount_rupees,
               t.status::text as status,
               COALESCE(u.full_name, 'Anonymous Devotee') as user_name,
               COALESCE(u.phone, '') as user_phone,
               COALESCE(u.email, '') as user_email,
               COALESCE(t.notes, '') as notes
        FROM e_undiyal_transactions t
        LEFT JOIN users u ON t.user_id = u.id
        WHERE 1=1 {date_filter}
        ORDER BY t.created_at DESC
    """
    records = await db.fetch(query, *args)
    headers = [
        "Reference",
        "Donation Timestamp (IST)",
        "Amount (INR)",
        "Status",
        "Donor Name",
        "Phone",
        "Email",
        "Notes",
    ]
    rows = [
        [
            r["reference"],
            _format_ist_timestamp(r["donated_at"]),
            r["amount_rupees"] or 0,
            (r["status"] or "").upper(),
            r["user_name"],
            r["user_phone"],
            r["user_email"],
            r["notes"],
        ]
        for r in records
    ]
    return "Donations", headers, rows, records


@router.get("/reports/export")
async def export_reports(
    type: str = "bookings",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('view_reports'))
):
    _, headers, rows, _ = await _fetch_spreadsheet_rows(type, start_date, end_date, db)
    return [dict(zip(headers, row)) for row in rows]


from app.services.report_generator import build_formatted_excel, build_formatted_pdf


def _format_pdf_date(val: Any) -> str:
    if not val:
        return "-"
    ist = pytz.timezone("Asia/Kolkata")
    if isinstance(val, datetime):
        dt = val if val.tzinfo else pytz.UTC.localize(val)
        return dt.astimezone(ist).strftime("%d %b %Y")
    if hasattr(val, "strftime"):
        return val.strftime("%d %b %Y")
    s = str(val).strip()
    try:
        return datetime.strptime(s[:10], "%Y-%m-%d").strftime("%d %b %Y")
    except ValueError:
        return s or "-"


@router.get("/reports/export/xlsx")
async def export_reports_xlsx(
    type: str = "bookings",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('view_reports'))
):
    report_kind = "bookings" if type == "bookings" else "donations"
    _, headers, rows, _ = await _fetch_spreadsheet_rows(report_kind, start_date, end_date, db)
    xlsx_bytes = build_formatted_excel(report_kind, headers, rows)

    filename = f"{report_kind}_report_{datetime.now(pytz.timezone('Asia/Kolkata')).strftime('%Y-%m-%d')}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/reports/export/pdf")
async def export_reports_pdf(
    type: str = "bookings",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Connection = Depends(get_db),
    admin_id: str = Depends(require_permission('view_reports'))
):
    report_kind = "bookings" if type == "bookings" else "donations"
    date_filter, args = _build_ist_date_filter(start_date, end_date)

    if report_kind == "bookings":
        query = f"""
            SELECT t.reference,
                   t.date,
                   COALESCE(s.name, '') as service,
                   t.amount_rupees,
                   t.status::text as status,
                   COALESCE(u.full_name, '') as user_name,
                   COALESCE(u.phone, '') as user_phone
            FROM bookings t
            LEFT JOIN services s ON t.service_id = s.id
            LEFT JOIN users u ON t.user_id = u.id
            WHERE 1=1 {date_filter}
            ORDER BY t.created_at DESC
        """
        records = await db.fetch(query, *args)
        headers = ["Reference", "Date", "Service", "Amount", "Status", "User", "Phone"]
        rows = [
            [
                r["reference"],
                _format_pdf_date(r["date"]),
                r["service"],
                r["amount_rupees"] or 0,
                (r["status"] or "").upper(),
                r["user_name"],
                r["user_phone"],
            ]
            for r in records
        ]
    else:
        query = f"""
            SELECT t.reference,
                   t.created_at as donated_at,
                   t.amount_rupees,
                   t.status::text as status,
                   COALESCE(u.full_name, 'Anonymous Devotee') as user_name,
                   COALESCE(u.phone, '') as user_phone
            FROM e_undiyal_transactions t
            LEFT JOIN users u ON t.user_id = u.id
            WHERE 1=1 {date_filter}
            ORDER BY t.created_at DESC
        """
        records = await db.fetch(query, *args)
        headers = ["Reference", "Date", "Amount", "Status", "User", "Phone"]
        rows = [
            [
                r["reference"],
                _format_pdf_date(r["donated_at"]),
                r["amount_rupees"] or 0,
                (r["status"] or "").upper(),
                r["user_name"],
                r["user_phone"],
            ]
            for r in records
        ]

    pdf_bytes = build_formatted_pdf(report_kind, headers, rows)
    filename = f"{report_kind}_report_{datetime.now(pytz.timezone('Asia/Kolkata')).strftime('%Y-%m-%d')}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

# SettingsUpdate model and endpoint below

class SettingsUpdate(BaseModel):
    key: str
    value: Any

@router.put("/settings")
async def update_settings(update: SettingsUpdate, db: Connection = Depends(get_db), admin_id: str = Depends(require_permission('manage_roles'))):
    old_val = await db.fetchval("SELECT value FROM system_settings WHERE key = $1", update.key)
    # Using JSONB serialization
    import json
    await db.execute("UPDATE system_settings SET value = $1::jsonb, updated_at = NOW() WHERE key = $2", json.dumps(update.value), update.key)
    await log_audit(db, admin_id, "UPDATE_SETTING", "system_settings", update.key, {"value": {"old": json.loads(old_val) if type(old_val)==str else old_val, "new": update.value}})
    return {"status": "success"}
