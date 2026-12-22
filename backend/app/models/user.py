from datetime import datetime, timezone
from typing import Dict, Any, Optional

def user_helper(user: Dict[str, Any]) -> Dict[str, Any]:
    """Helper to standardize MongoDB user document for API output."""
    created_at = user.get("created_at")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except Exception:
            created_at = datetime.now(timezone.utc)
    elif not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)

    return {
        "id": str(user.get("_id")),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "age": user.get("age"),
        "gender": user.get("gender"),
        "phone": user.get("phone"),
        "created_at": created_at
    }
