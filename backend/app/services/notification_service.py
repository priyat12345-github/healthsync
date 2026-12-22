import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status
from app.database import get_notification_collection
from app.schemas.notification import (
    NotificationResponse,
    NotificationListResponse,
    UnreadCountResponse,
    NotificationType,
    NotificationRole
)

logger = logging.getLogger("healthsync.notifications")

class NotificationService:
    def __init__(self):
        self._get_col = get_notification_collection

    @property
    def col(self):
        return self._get_col()

    def _doc_to_response(self, doc: Dict[str, Any]) -> NotificationResponse:
        created_at = doc.get("createdAt") or doc.get("created_at")
        if isinstance(created_at, str):
            try:
                created_at = datetime.fromisoformat(created_at)
            except Exception:
                created_at = datetime.now(timezone.utc)
        elif not isinstance(created_at, datetime):
            created_at = datetime.now(timezone.utc)

        return NotificationResponse(
            id=str(doc.get("_id")),
            _id=str(doc.get("_id")),
            recipientId=str(doc.get("recipientId") or doc.get("recipient_id", "")),
            recipientRole=str(doc.get("recipientRole") or doc.get("recipient_role", "patient")),
            type=str(doc.get("type", "GENERAL")),
            title=str(doc.get("title", "")),
            message=str(doc.get("message", "")),
            relatedId=doc.get("relatedId") or doc.get("related_id"),
            link=doc.get("link"),
            isRead=bool(doc.get("isRead") or doc.get("is_read", False)),
            createdAt=created_at
        )

    async def create_notification(
        self,
        recipient_id: str,
        recipient_role: str,
        type: str,
        title: str,
        message: str,
        related_id: Optional[str] = None,
        link: Optional[str] = None
    ) -> Optional[NotificationResponse]:
        """
        Creates a system notification with lightweight deduplication to prevent duplicate rapid events.
        """
        if not recipient_id:
            logger.warning("Attempted to create notification without recipientId.")
            return None

        clean_recipient_id = str(recipient_id).strip()
        clean_role = str(recipient_role).strip().lower()

        # Deduplication check: check if identical notification was created in the last 60 seconds
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=60)
        
        try:
            recent_duplicate = await self.col.find_one({
                "recipientId": clean_recipient_id,
                "type": type,
                "relatedId": related_id,
                "title": title,
                "createdAt": {"$gte": cutoff}
            })
            if recent_duplicate:
                logger.info(f"Skipping duplicate notification for {clean_recipient_id} ({type}).")
                return self._doc_to_response(recent_duplicate)
        except Exception as e:
            logger.debug(f"Deduplication notice: {e}")

        notif_id = f"notif-{uuid.uuid4().hex[:12]}"
        doc = {
            "_id": notif_id,
            "recipientId": clean_recipient_id,
            "recipient_id": clean_recipient_id,
            "recipientRole": clean_role,
            "recipient_role": clean_role,
            "type": type,
            "title": title,
            "message": message,
            "relatedId": related_id,
            "related_id": related_id,
            "link": link,
            "isRead": False,
            "is_read": False,
            "createdAt": now,
            "created_at": now
        }

        await self.col.insert_one(doc)
        logger.info(f"🔔 Created notification [{type}] for {clean_role} {clean_recipient_id}: {title}")
        return self._doc_to_response(doc)

    async def get_user_notifications(
        self,
        user_id: str,
        role: str,
        page: int = 1,
        limit: int = 20,
        unread_only: bool = False
    ) -> NotificationListResponse:
        """
        Fetches notifications strictly belonging to the authenticated user with pagination and unread counts.
        """
        clean_user_id = str(user_id).strip()
        query: Dict[str, Any] = {
            "$or": [
                {"recipientId": clean_user_id},
                {"recipient_id": clean_user_id}
            ]
        }
        if unread_only:
            query["$and"] = [{"$or": [{"isRead": False}, {"is_read": False}]}]

        # Total unread count
        unread_query = {
            "$or": [
                {"recipientId": clean_user_id},
                {"recipient_id": clean_user_id}
            ],
            "isRead": False
        }
        unread_count = await self.col.count_documents(unread_query)
        total_matching = await self.col.count_documents(query)

        cursor = self.col.find(query).sort("createdAt", -1)
        skip = max(0, (page - 1) * limit)
        docs = await cursor.to_list(300)
        paged_docs = docs[skip:skip + limit]

        items = [self._doc_to_response(d) for d in paged_docs]

        return NotificationListResponse(
            notifications=items,
            total=total_matching,
            unread_count=unread_count,
            unreadCount=unread_count,
            page=page,
            limit=limit
        )

    async def get_unread_count(self, user_id: str) -> UnreadCountResponse:
        """Returns the number of unread notifications for the authenticated user."""
        clean_user_id = str(user_id).strip()
        count = await self.col.count_documents({
            "$or": [
                {"recipientId": clean_user_id},
                {"recipient_id": clean_user_id}
            ],
            "isRead": False
        })
        return UnreadCountResponse(unread_count=count, unreadCount=count)

    async def mark_as_read(self, user_id: str, notification_id: str) -> NotificationResponse:
        """
        Marks an individual notification as read.
        Enforces strict recipient ownership.
        """
        clean_user_id = str(user_id).strip()
        doc = await self.col.find_one({"_id": notification_id})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found."
            )

        doc_recip = str(doc.get("recipientId") or doc.get("recipient_id", "")).strip()
        if doc_recip != clean_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to modify another user's notification."
            )

        now = datetime.now(timezone.utc)
        await self.col.update_one(
            {"_id": notification_id},
            {"$set": {"isRead": True, "is_read": True, "readAt": now}}
        )

        updated = await self.col.find_one({"_id": notification_id})
        return self._doc_to_response(updated)

    async def mark_all_as_read(self, user_id: str) -> Dict[str, Any]:
        """
        Marks all unread notifications for the authenticated user as read.
        """
        clean_user_id = str(user_id).strip()
        now = datetime.now(timezone.utc)
        res = await self.col.update_many(
            {
                "$or": [
                    {"recipientId": clean_user_id},
                    {"recipient_id": clean_user_id}
                ],
                "isRead": False
            },
            {"$set": {"isRead": True, "is_read": True, "readAt": now}}
        )
        return {
            "message": "All notifications marked as read.",
            "modified_count": res.modified_count if hasattr(res, "modified_count") else 1
        }

notification_service = NotificationService()
