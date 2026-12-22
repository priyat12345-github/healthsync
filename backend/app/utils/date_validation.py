import re
from datetime import datetime, date as date_cls, timedelta
from typing import Optional
from fastapi import HTTPException, status

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_future_date(
    date_str: str,
    label: str = "appointment",
    max_days_ahead: int = 365,
    time_str: Optional[str] = None,
) -> date_cls:
    """
    Strictly validates a YYYY-MM-DD date string:
    - Rejects empty, malformed, or impossible calendar dates (e.g. 2026-02-30, 2026-13-01, abc).
    - Rejects past dates (< today in local server time).
    - Rejects unreasonably far future dates (> today + max_days_ahead).
    - If time_str is provided in 'HH:MM AM/PM' format and date is today, rejects past time slots.
    """
    cleaned = (date_str or "").strip()
    if not _DATE_RE.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label} date format. Please enter a valid date (YYYY-MM-DD).",
        )

    try:
        parsed_date = datetime.strptime(cleaned, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"'{cleaned}' is not a valid calendar date. Please select a real {label} date.",
        )

    today = date_cls.today()
    if parsed_date < today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Please select a valid future {label} date. Past dates are not allowed.",
        )

    max_date = today + timedelta(days=max_days_ahead)
    if parsed_date > max_date:
        article = "an" if label[:1].lower() in "aeiou" else "a"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Please select {article} {label} date within the next {max_days_ahead} days (up to {max_date.isoformat()}).",
        )

    if time_str and parsed_date == today:
        t_clean = time_str.strip()
        try:
            parsed_time = datetime.strptime(t_clean, "%I:%M %p").time()
            now_time = datetime.now().time()
            if parsed_time <= now_time:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="The selected time slot has already passed for today. Please choose a later time or a future date.",
                )
        except ValueError:
            pass

    return parsed_date
