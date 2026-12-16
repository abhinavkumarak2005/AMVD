from typing import Optional
from asyncpg import Connection


async def sync_expired_holds(conn: Connection, service_id: Optional[str] = None) -> int:
    """
    Mark any expired booking_holds as released and reconcile slot_inventory.pending_count
    with the live count of unreleased, unexpired holds.
    """
    expired_rows = await conn.fetch(
        """
        UPDATE booking_holds
        SET is_released = true
        WHERE is_released = false
          AND expires_at <= NOW()
          AND ($1::uuid IS NULL OR service_id = $1::uuid)
        RETURNING id
        """,
        service_id,
    )

    await conn.execute(
        """
        UPDATE slot_inventory si
        SET pending_count = COALESCE((
            SELECT COUNT(*)
            FROM booking_holds bh
            WHERE bh.service_id = si.service_id
              AND bh.date = si.date
              AND bh.session = si.session
              AND bh.is_released = false
              AND bh.expires_at > NOW()
        ), 0)
        WHERE ($1::uuid IS NULL OR si.service_id = $1::uuid)
          AND (
              si.pending_count <> COALESCE((
                  SELECT COUNT(*)
                  FROM booking_holds bh
                  WHERE bh.service_id = si.service_id
                    AND bh.date = si.date
                    AND bh.session = si.session
                    AND bh.is_released = false
                    AND bh.expires_at > NOW()
              ), 0)
          )
        """,
        service_id,
    )
    return len(expired_rows)
