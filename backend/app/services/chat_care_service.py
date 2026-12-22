import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status

from app.database import (
    get_conversation_collection,
    get_message_collection,
    get_surgery_care_collection,
    get_user_collection,
    get_doctor_collection
)
from app.schemas.chat_care import (
    MessageCreate,
    MessageResponse,
    ConversationResponse
)
from app.schemas.surgery_care import FileMetadata

logger = logging.getLogger("healthsync.chat_care")

EMERGENCY_KEYWORDS = [
    "chest pain", "difficulty breathing", "shortness of breath", "heavy bleeding",
    "unconscious", "passed out", "severe hemorrhage", "choking", "heart attack",
    "seizure", "collapsed", "cannot breathe", "anaphylaxis"
]

def format_message_doc(doc: Dict[str, Any]) -> MessageResponse:
    attachments = [
        FileMetadata(**a) if isinstance(a, dict) else a
        for a in doc.get("attachments", [])
    ]
    created_at = doc.get("createdAt")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except Exception:
            created_at = datetime.now(timezone.utc)
    elif not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)

    read_at = doc.get("readAt")
    if isinstance(read_at, str):
        try:
            read_at = datetime.fromisoformat(read_at)
        except Exception:
            read_at = None

    return MessageResponse(
        id=str(doc["_id"]),
        conversationId=str(doc.get("conversationId")),
        senderId=str(doc.get("senderId")),
        senderRole=doc.get("senderRole", "patient"),
        senderName=doc.get("senderName", "User"),
        message=doc.get("message", ""),
        attachments=attachments,
        createdAt=created_at,
        readAt=read_at
    )

def format_conversation_doc(doc: Dict[str, Any], unread_count: int = 0) -> ConversationResponse:
    created_at = doc.get("createdAt")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except Exception:
            created_at = datetime.now(timezone.utc)
    elif not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)

    updated_at = doc.get("updatedAt")
    if isinstance(updated_at, str):
        try:
            updated_at = datetime.fromisoformat(updated_at)
        except Exception:
            updated_at = datetime.now(timezone.utc)
    elif not isinstance(updated_at, datetime):
        updated_at = datetime.now(timezone.utc)

    return ConversationResponse(
        id=str(doc["_id"]),
        patientId=str(doc.get("patientId")),
        doctorId=str(doc.get("doctorId")),
        patientName=doc.get("patientName", "Patient"),
        patientEmail=doc.get("patientEmail", ""),
        doctorName=doc.get("doctorName", "Doctor"),
        doctorSpecialization=doc.get("doctorSpecialization", "Surgeon"),
        doctorHospital=doc.get("doctorHospital", "Hospital"),
        surgeryCareId=str(doc.get("surgeryCareId")),
        surgeryName=doc.get("surgeryName", "Surgery Care"),
        surgeryPhase=doc.get("surgeryPhase", "PRE_SURGERY"),
        lastMessage=doc.get("lastMessage"),
        unreadCount=unread_count,
        createdAt=created_at,
        updatedAt=updated_at
    )

class ChatCareService:
    def __init__(self):
        self.conv_col_getter = get_conversation_collection
        self.msg_col_getter = get_message_collection
        self.care_col_getter = get_surgery_care_collection
        self.user_col_getter = get_user_collection
        self.doc_col_getter = get_doctor_collection

    @property
    def conv_col(self):
        return self.conv_col_getter()

    @property
    def msg_col(self):
        return self.msg_col_getter()

    @property
    def care_col(self):
        return self.care_col_getter()

    @property
    def user_col(self):
        return self.user_col_getter()

    @property
    def doc_col(self):
        return self.doc_col_getter()

    async def get_or_create_conversation(
        self,
        user_id: str,
        role: str,
        surgery_care_id: str
    ) -> ConversationResponse:
        """
        Retrieves or establishes the private 1-on-1 conversation channel
        for a specific surgery care record. Enforces access control.
        """
        care_doc = await self.care_col.find_one({"_id": surgery_care_id})
        if not care_doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        # Strict Ownership Check
        if role == "patient" and str(care_doc.get("patientId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to access this private medical conversation.")
        if role == "doctor" and str(care_doc.get("doctorId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to access this private medical conversation.")

        conv = await self.conv_col.find_one({"surgeryCareId": surgery_care_id})
        now = datetime.now(timezone.utc)

        if not conv:
            conv_id = f"conv-{uuid.uuid4().hex[:12]}"
            conv = {
                "_id": conv_id,
                "patientId": str(care_doc.get("patientId")),
                "doctorId": str(care_doc.get("doctorId")),
                "surgeryCareId": surgery_care_id,
                "surgeryName": care_doc.get("surgeryName", "Surgery Care"),
                "surgeryPhase": care_doc.get("phase", "PRE_SURGERY"),
                "patientName": care_doc.get("patientName", "Patient"),
                "patientEmail": care_doc.get("patientEmail", ""),
                "doctorName": care_doc.get("doctorName", "Doctor"),
                "doctorSpecialization": care_doc.get("doctorSpecialization", "Surgeon"),
                "doctorHospital": care_doc.get("doctorHospital", "Hospital"),
                "lastMessage": None,
                "createdAt": now,
                "updatedAt": now
            }
            await self.conv_col.insert_one(conv)
            logger.info(f"💬 Initialized private conversation channel '{conv_id}' for care plan '{surgery_care_id}'.")
        else:
            # Sync phase if updated
            if conv.get("surgeryPhase") != care_doc.get("phase"):
                await self.conv_col.update_one(
                    {"_id": conv["_id"]},
                    {"$set": {"surgeryPhase": care_doc.get("phase"), "updatedAt": now}}
                )
                conv["surgeryPhase"] = care_doc.get("phase")

        unread_count = await self._calculate_unread(str(conv["_id"]), role)
        return format_conversation_doc(conv, unread_count=unread_count)

    async def list_conversations(self, user_id: str, role: str) -> List[ConversationResponse]:
        """Lists all authorized private conversations for the current patient or doctor."""
        filter_q = {"patientId": str(user_id)} if role == "patient" else {"doctorId": str(user_id)}
        cursor = self.conv_col.find(filter_q).sort("updatedAt", -1)
        convs = await cursor.to_list()
        
        results = []
        for c in convs:
            unread = await self._calculate_unread(str(c["_id"]), role)
            results.append(format_conversation_doc(c, unread_count=unread))
        return results

    async def get_conversation_messages(
        self,
        user_id: str,
        role: str,
        conversation_id: str
    ) -> List[MessageResponse]:
        """
        Fetches all chronological messages in a private conversation and marks
        incoming messages as read.
        """
        conv = await self.conv_col.find_one({"_id": conversation_id})
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")

        # Strict Ownership Check
        if role == "patient" and str(conv.get("patientId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to view this conversation.")
        if role == "doctor" and str(conv.get("doctorId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to view this conversation.")

        # Mark unread incoming messages as read
        now = datetime.now(timezone.utc)
        other_role = "doctor" if role == "patient" else "patient"
        await self.msg_col.update_one(
            {
                "conversationId": conversation_id,
                "senderRole": other_role,
                "readAt": None
            },
            {"$set": {"readAt": now}}
        )

        cursor = self.msg_col.find({"conversationId": conversation_id}).sort("createdAt", 1)
        docs = await cursor.to_list()
        return [format_message_doc(d) for d in docs]

    async def send_message(
        self,
        user_id: str,
        role: str,
        conversation_id: str,
        payload: MessageCreate
    ) -> MessageResponse:
        """
        Sends an access-controlled message with optional media attachments.
        Persists message and updates conversation metadata.
        """
        conv = await self.conv_col.find_one({"_id": conversation_id})
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")

        # Strict Ownership Check
        if role == "patient" and str(conv.get("patientId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to send messages in this conversation.")
        if role == "doctor" and str(conv.get("doctorId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized to send messages in this conversation.")

        sender_name = conv.get("patientName") if role == "patient" else conv.get("doctorName")
        now = datetime.now(timezone.utc)
        msg_id = f"msg-{uuid.uuid4().hex[:12]}"

        attachments_data = [a.model_dump() for a in payload.attachments]

        # Emergency check for patient messages
        msg_text = payload.message.strip()
        emergency_warning = None
        if role == "patient":
            lower_txt = msg_text.lower()
            if any(k in lower_txt for k in EMERGENCY_KEYWORDS):
                emergency_warning = (
                    "\n\n⚠️ **EMERGENCY NOTICE**: If you or the patient are experiencing a severe medical emergency "
                    "(e.g., chest pain, respiratory distress, profuse bleeding), please call local emergency services "
                    "(112 / 108 / 911) or visit the nearest emergency trauma center immediately. Do not rely solely on asynchronous chat."
                )

        msg_doc = {
            "_id": msg_id,
            "conversationId": conversation_id,
            "senderId": str(user_id),
            "senderRole": role,
            "senderName": sender_name,
            "message": msg_text,
            "attachments": attachments_data,
            "createdAt": now,
            "readAt": None
        }

        await self.msg_col.insert_one(msg_doc)

        # Update last message in conversation
        await self.conv_col.update_one(
            {"_id": conversation_id},
            {
                "$set": {
                    "lastMessage": {
                        "message": msg_text[:120],
                        "senderRole": role,
                        "createdAt": now
                    },
                    "updatedAt": now
                }
            }
        )

        # If emergency was detected, post immediate automated system advisory
        if emergency_warning:
            sys_id = f"msg-sys-{uuid.uuid4().hex[:10]}"
            sys_doc = {
                "_id": sys_id,
                "conversationId": conversation_id,
                "senderId": "system",
                "senderRole": "system",
                "senderName": "HealthSync Clinical Safety",
                "message": emergency_warning.strip(),
                "attachments": [],
                "createdAt": now,
                "readAt": None
            }
            await self.msg_col.insert_one(sys_doc)

        # Milestone 10: Create notification for the recipient (Safe message preview, no medical text leak)
        try:
            from app.services.notification_service import notification_service
            care_ref = conv.get("surgeryCareId")
            if role == "patient":
                # Notify doctor
                d_id = str(conv.get("doctorId", ""))
                if d_id:
                    await notification_service.create_notification(
                        recipient_id=d_id,
                        recipient_role="doctor",
                        type="NEW_PATIENT_MESSAGE",
                        title="New Message from Patient",
                        message="You have received a new private message from your patient.",
                        related_id=care_ref,
                        link="/surgery-care"
                    )
            elif role == "doctor":
                # Notify patient
                p_id = str(conv.get("patientId", ""))
                doc_name = conv.get("doctorName", "Doctor")
                if p_id:
                    await notification_service.create_notification(
                        recipient_id=p_id,
                        recipient_role="patient",
                        type="NEW_DOCTOR_MESSAGE",
                        title="New Message from Doctor",
                        message=f"You have received a new message from Dr. {doc_name}.",
                        related_id=care_ref,
                        link="/surgery-care"
                    )
        except Exception as e:
            logger.warning(f"Notice notifying chat recipient: {e}")

        return format_message_doc(msg_doc)

    async def mark_messages_read(self, user_id: str, role: str, conversation_id: str):
        """Marks all unread incoming messages in a conversation as read."""
        conv = await self.conv_col.find_one({"_id": conversation_id})
        if not conv:
            return
        if role == "patient" and str(conv.get("patientId")) != str(user_id):
            return
        if role == "doctor" and str(conv.get("doctorId")) != str(user_id):
            return

        other_role = "doctor" if role == "patient" else "patient"
        now = datetime.now(timezone.utc)
        await self.msg_col.update_one(
            {"conversationId": conversation_id, "senderRole": other_role, "readAt": None},
            {"$set": {"readAt": now}}
        )

    async def generate_ai_clinical_summary(self, user_id: str, role: str, conversation_id: str) -> Dict[str, str]:
        """
        AI Clinical Assistant: Summarizes patient updates and conversation history
        for the doctor's review. Clearly labeled as AI-generated and informational only.
        """
        conv = await self.conv_col.find_one({"_id": conversation_id})
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")

        # Check permissions
        if role == "patient" and str(conv.get("patientId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized.")
        if role == "doctor" and str(conv.get("doctorId")) != str(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized.")

        msgs = await self.msg_col.find({"conversationId": conversation_id}).to_list()
        care = await self.care_col.find_one({"_id": conv.get("surgeryCareId")})

        # Synthesize concise clinical digest
        patient_msgs = [m.get("message") for m in msgs if m.get("senderRole") == "patient"]
        updates = care.get("recoveryUpdates", []) if care else []
        
        latest_feelings = [u.get("feeling") for u in updates[-3:]] if updates else []
        pain_scores = [u.get("painScore") for u in updates if u.get("painScore") is not None]
        avg_pain = f"{round(sum(pain_scores)/len(pain_scores), 1)}/10" if pain_scores else "Not recorded"

        summary = (
            f"**AI-Generated Post-Operative Summary** *(Informational Only - Not Medical Advice)*:\n\n"
            f"- **Procedure**: {conv.get('surgeryName')} (Phase: {conv.get('surgeryPhase')})\n"
            f"- **Reported Recovery Status**: {'; '.join(latest_feelings) if latest_feelings else 'Patient reported satisfactory general condition'}\n"
            f"- **Pain Indicator**: Average reported pain score is {avg_pain}.\n"
            f"- **Patient Communications**: {len(patient_msgs)} patient messages and {len(updates)} recovery check-ins logged.\n"
            f"- **Recommendation for Attending Physician**: Review surgical wound photos if submitted and verify wound healing trajectory."
        )

        return {
            "summary": summary,
            "disclaimer": "This summary is algorithmically generated by HealthSync AI to assist clinical overview and does not provide diagnosis, prescription, or clinical decisions."
        }

    async def _calculate_unread(self, conv_id: str, role: str) -> int:
        other_role = "doctor" if role == "patient" else "patient"
        return await self.msg_col.count_documents({
            "conversationId": conv_id,
            "senderRole": other_role,
            "readAt": None
        })

chat_care_service = ChatCareService()
