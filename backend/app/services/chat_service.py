import uuid
import re
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import HTTPException, status
from app.database import get_chat_session_collection, get_chat_message_collection
from app.schemas.chat import ChatMessageResponse, ChatSessionResponse, ChatResponse
from app.services.ai_service import ai_service, AIServiceError

def generate_title(message_text: str) -> str:
    cleaned = re.sub(r'^[^\w]+', '', message_text.strip())
    if not cleaned:
        return "Health Consultation"
    # Take first 5-7 words or up to 35 characters
    words = cleaned.split()
    title = " ".join(words[:6])
    if len(title) > 35:
        title = title[:35].rsplit(" ", 1)[0]
    return title.capitalize()

class ChatService:
    async def init_indexes(self):
        """Ensures required indexes exist for chat performance and isolation."""
        try:
            sessions_col = get_chat_session_collection()
            messages_col = get_chat_message_collection()
            await sessions_col.create_index("user_id")
            await messages_col.create_index("session_id")
            await messages_col.create_index("user_id")
        except Exception:
            pass

    async def create_session(self, user_id: str, title: Optional[str] = None) -> str:
        sessions_col = get_chat_session_collection()
        session_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
        await sessions_col.insert_one({
            "_id": session_id,
            "user_id": user_id,
            "title": title or "New Conversation",
            "created_at": now
        })
        return session_id

    async def send_message(self, user_id: str, message_text: str, session_id: Optional[str] = None) -> Dict[str, Any]:
        sessions_col = get_chat_session_collection()
        messages_col = get_chat_message_collection()
        now = datetime.now(timezone.utc)
        
        session_title = "Health Consultation"

        # 1. Validate or initialize session
        if session_id:
            sess = await sessions_col.find_one({"_id": session_id})
            if not sess:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
            # Verify user ownership
            owner_id = sess.get("user_id") or sess.get("patient_id")
            if str(owner_id) != str(user_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Forbidden: You do not have permission to access this chat session."
                )
            session_title = sess.get("title", session_title)
        else:
            session_id = str(uuid.uuid4())
            session_title = generate_title(message_text)
            await sessions_col.insert_one({
                "_id": session_id,
                "user_id": user_id,
                "title": session_title,
                "created_at": now
            })

        # 2. Persist user message
        user_msg_id = str(uuid.uuid4())
        user_doc = {
            "_id": user_msg_id,
            "session_id": session_id,
            "user_id": user_id,
            "role": "user",
            "message": message_text,
            "is_emergency": False,
            "created_at": now
        }
        await messages_col.insert_one(user_doc)

        # 3. Retrieve conversation history for context (up to last 6 messages)
        cursor = messages_col.find({"session_id": session_id}).sort("created_at", 1)
        history_docs = await cursor.to_list(10)
        formatted_history = [
            {
                "role": doc.get("role") or ("user" if doc.get("sender") == "user" else "assistant"),
                "content": doc.get("message") or doc.get("text", "")
            }
            for doc in history_docs[:-1]  # Exclude current message since it's passed directly
        ]

        # 4. Invoke AI service with healthcare guardrails
        try:
            ai_res = await ai_service.generate_response(message_text, formatted_history)
        except AIServiceError as e:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(e)
            )

        # 5. Persist AI response message
        ai_msg_id = str(uuid.uuid4())
        ai_now = datetime.now(timezone.utc)
        ai_doc = {
            "_id": ai_msg_id,
            "session_id": session_id,
            "user_id": user_id,
            "role": "assistant",
            "message": ai_res["response"],
            "is_emergency": ai_res.get("is_emergency", False),
            "created_at": ai_now
        }
        await messages_col.insert_one(ai_doc)

        return {
            "response": ai_res["response"],
            "session_id": session_id,
            "title": session_title,
            "is_emergency": ai_res.get("is_emergency", False),
            "user_message": {
                "id": user_msg_id,
                "session_id": session_id,
                "user_id": user_id,
                "role": "user",
                "message": message_text,
                "text": message_text,
                "is_emergency": False,
                "created_at": now
            },
            "ai_message": {
                "id": ai_msg_id,
                "session_id": session_id,
                "user_id": user_id,
                "role": "assistant",
                "message": ai_res["response"],
                "text": ai_res["response"],
                "is_emergency": ai_res.get("is_emergency", False),
                "created_at": ai_now
            }
        }

    async def get_sessions(self, user_id: str) -> List[ChatSessionResponse]:
        sessions_col = get_chat_session_collection()
        cursor = sessions_col.find({
            "$or": [{"user_id": user_id}, {"patient_id": user_id}]
        }).sort("created_at", -1)
        docs = await cursor.to_list(100)
        return [
            ChatSessionResponse(
                id=str(d["_id"]),
                title=d.get("title", "Health Consultation"),
                created_at=d.get("created_at") or datetime.now(timezone.utc)
            )
            for d in docs
        ]

    async def get_session_messages(self, user_id: str, session_id: str) -> List[ChatMessageResponse]:
        sessions_col = get_chat_session_collection()
        messages_col = get_chat_message_collection()

        sess = await sessions_col.find_one({"_id": session_id})
        if not sess:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
        
        owner_id = sess.get("user_id") or sess.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to view this conversation."
            )

        cursor = messages_col.find({"session_id": session_id}).sort("created_at", 1)
        docs = await cursor.to_list(200)
        return [
            ChatMessageResponse(
                id=str(d["_id"]),
                session_id=str(d["session_id"]),
                user_id=str(d.get("user_id") or d.get("patient_id", user_id)),
                role=d.get("role") or ("user" if d.get("sender") == "user" else "assistant"),
                message=d.get("message") or d.get("text", ""),
                text=d.get("text") or d.get("message", ""),
                is_emergency=d.get("is_emergency", False),
                created_at=d.get("created_at") or datetime.now(timezone.utc)
            )
            for d in docs
        ]

    async def delete_session(self, user_id: str, session_id: str) -> Dict[str, str]:
        sessions_col = get_chat_session_collection()
        messages_col = get_chat_message_collection()

        sess = await sessions_col.find_one({"_id": session_id})
        if not sess:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

        owner_id = sess.get("user_id") or sess.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to delete this conversation."
            )

        await sessions_col.delete_one({"_id": session_id})
        await messages_col.delete_many({"session_id": session_id})
        return {"message": "Conversation deleted successfully."}

chat_service = ChatService()
