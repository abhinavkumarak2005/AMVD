from apscheduler.schedulers.asyncio import AsyncIOScheduler
from app.core.database import db
from app.services.hold_cleanup import sync_expired_holds

scheduler = AsyncIOScheduler()

async def clean_expired_holds():
    if not db.pool:
        return
    
    try:
        async with db.pool.acquire(timeout=5.0) as conn:
            async with conn.transaction():
                released_count = await sync_expired_holds(conn)
                if released_count:
                    print(f"[Scheduler] Released {released_count} expired holds.")
    except Exception as e:
        print(f"[Scheduler] Error cleaning expired holds: {e}")

def start_scheduler():
    scheduler.add_job(clean_expired_holds, 'interval', minutes=2)
    scheduler.start()
    print("Background scheduler started.")

def stop_scheduler():
    scheduler.shutdown()
