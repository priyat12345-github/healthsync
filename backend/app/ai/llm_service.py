import os
import re
import logging
import httpx
from typing import Dict, Any, List
from app.config import get_settings

logger = logging.getLogger("healthsync.ai")
settings = get_settings()

SYSTEM_PROMPT = """You are HealthSync AI, an empathetic, safe, and professional healthcare assistant.
Your role is to provide general, educational, and supportive health information.

CRITICAL SAFETY DIRECTIVES:
1. You must NEVER claim to provide a confirmed medical diagnosis.
2. You must NEVER prescribe medication, dosage, or recommend stopping prescribed drugs.
3. If the user mentions emergency red-flag symptoms (such as severe chest pain, crushing pressure, sudden weakness/numbness on one side of the face or body, difficulty speaking, severe breathing distress, uncontrolled bleeding, suicidal thoughts), immediately advise them to seek emergency medical attention (such as calling 911/emergency services or visiting the nearest emergency department).
4. For non-emergency symptoms, explain possible general causes, safe self-care comfort measures, and emphasize when to consult a licensed medical provider.
5. Always maintain an empathetic, reassuring, yet objective tone.
6. Clearly include this notice: "Notice: This information is for educational purposes only and does not substitute for clinical medical evaluation."
"""

EMERGENCY_KEYWORDS = [
    "chest pain", "heart attack", "can't breathe", "cannot breathe", "severe breathing",
    "stroke", "facial drooping", "slurred speech", "numbness on one side",
    "suicide", "kill myself", "severe bleeding", "unconscious", "overdose"
]

class LLMService:
    def __init__(self):
        self.provider = settings.LLM_PROVIDER.lower()
        self.api_key = settings.LLM_API_KEY

    def is_emergency(self, text: str) -> bool:
        t = text.lower()
        return any(k in t for k in EMERGENCY_KEYWORDS)

    async def generate_chat_response(self, user_message: str, history: List[Dict[str, str]] = None) -> Dict[str, Any]:
        """
        Processes a chat query with emergency screening, safety rules,
        and provider dispatch (Gemini / OpenAI / Fallback Expert Engine).
        """
        is_emerg = self.is_emergency(user_message)
        
        # If severe emergency symptoms detected, provide immediate emergency triage
        if is_emerg:
            return {
                "response": (
                    "⚠️ **URGENT MEDICAL WARNING**: Your symptoms may indicate an emergency requiring immediate medical intervention. "
                    "\n\n**Please take the following actions immediately:**\n"
                    "• Call emergency services (such as 911 or your local emergency number) right now.\n"
                    "• If you are alone, alert a family member, neighbor, or emergency contact.\n"
                    "• Do not attempt to drive yourself to the emergency department if you feel dizzy or short of breath.\n\n"
                    "HealthSync is an AI informational tool and cannot manage medical emergencies."
                ),
                "is_emergency": True,
                "provider": "emergency_guardrail"
            }

        # Attempt call to configured LLM provider if API key present
        if self.api_key and self.provider == "gemini":
            try:
                result = await self._call_gemini(user_message, history)
                return {"response": result, "is_emergency": False, "provider": "gemini"}
            except Exception as e:
                logger.warning(f"Gemini API call failed: {e}. Falling back to internal clinical knowledge base.")

        if self.api_key and self.provider in ["openai", "groq"]:
            try:
                result = await self._call_openai_compatible(user_message, history)
                return {"response": result, "is_emergency": False, "provider": self.provider}
            except Exception as e:
                logger.warning(f"{self.provider} API call failed: {e}. Falling back to internal engine.")

        # Intelligent Medical Rule-Based Engine (Fallback)
        fallback_reply = self._generate_intelligent_clinical_response(user_message)
        return {
            "response": fallback_reply,
            "is_emergency": False,
            "provider": "healthsync_clinical_engine"
        }

    async def _call_gemini(self, message: str, history: List[Dict[str, str]] = None) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"
        
        contents = []
        if history:
            for h in history[-4:]:
                contents.append({
                    "role": "user" if h.get("role") == "user" else "model",
                    "parts": [{"text": h.get("content", "")}]
                })
        
        contents.append({"role": "user", "parts": [{"text": f"{SYSTEM_PROMPT}\n\nUser Question: {message}"}]})

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json={"contents": contents})
            if resp.status_code == 200:
                data = resp.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
            else:
                raise RuntimeError(f"Gemini HTTP {resp.status_code}: {resp.text}")

    async def _call_openai_compatible(self, message: str, history: List[Dict[str, str]] = None) -> str:
        base_url = "https://api.groq.com/openai/v1/chat/completions" if self.provider == "groq" else "https://api.openai.com/v1/chat/completions"
        model_name = "llama-3.3-70b-versatile" if self.provider == "groq" else "gpt-4o-mini"

        messages = [{"role": "system", "content": SYSTEM_PROMPT}]
        if history:
            for h in history[-4:]:
                messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                base_url,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": model_name, "messages": messages, "temperature": 0.4}
            )
            if resp.status_code == 200:
                data = resp.json()
                return data["choices"][0]["message"]["content"]
            else:
                raise RuntimeError(f"Provider HTTP {resp.status_code}: {resp.text}")

    def _generate_intelligent_clinical_response(self, text: str) -> str:
        """
        Reliable clinical response engine delivering structured, safe guidance
        when external LLM keys are unconfigured.
        """
        t = text.lower()
        
        if "headache" in t and "fever" in t:
            return (
                "### Health Guidance: Headache & Mild Fever\n\n"
                "Having a headache alongside a fever is commonly seen in viral respiratory illnesses or sinus congestion.\n\n"
                "**Possible Common Causes:**\n"
                "• Common viral infections (such as the flu, common cold, or acute viral rhinitis)\n"
                "• Dehydration or inadequate fluid intake\n"
                "• Sinusitis (sinus inflammation or pressure)\n\n"
                "**Supportive Comfort Measures:**\n"
                "1. **Rest & Hydration:** Drink plenty of fluids (water, clear broths, oral electrolyte solutions).\n"
                "2. **Cool Compresses:** A cool, damp cloth applied across the forehead can help soothe discomfort.\n"
                "3. **Monitor Temperature:** Track your temperature every 4 to 6 hours.\n\n"
                "**Warning Signs (Seek Medical Care Promptly):**\n"
                "• Fever exceeding 103°F (39.4°C) or lasting longer than 3 days\n"
                "• Stiff neck, sensitivity to bright light (photophobia), or confusion\n"
                "• Persistent vomiting or severe worsening pain\n\n"
                "*Disclaimer: HealthSync provides educational information and does not provide clinical diagnosis. Please consult a qualified doctor for medical evaluation.*"
            )

        if "stomach" in t or "abdominal" in t or "nausea" in t:
            return (
                "### Health Guidance: Abdominal Discomfort & Digestive Symptoms\n\n"
                "Abdominal discomfort can arise from mild dietary triggers or gastrointestinal conditions.\n\n"
                "**Common Causes to Discuss with a Doctor:**\n"
                "• Mild gastroenteritis (stomach flu)\n"
                "• Indigestion, acid reflux, or food intolerances\n"
                "• Stress-related digestive sensitivity or gastritis\n\n"
                "**Gentle Care Steps:**\n"
                "• Sip small amounts of room-temperature fluids or ginger/peppermint tea.\n"
                "• Follow a bland diet (bananas, rice, applesauce, toast) when appetite returns.\n"
                "• Avoid spicy, greasy, or acidic foods.\n\n"
                "**When to See a Physician:**\n"
                "• Sharp, severe pain, particularly in the lower right abdomen\n"
                "• Blood in stool or vomit\n"
                "• Inability to keep fluids down for over 24 hours\n\n"
                "*Disclaimer: This guidance is informational and does not replace medical consultation.*"
            )

        # General empathetic response
        return (
            "### Health Guidance & Next Steps\n\n"
            f"Thank you for sharing your symptoms. Managing health concerns effectively starts with careful observation.\n\n"
            "**Recommended Observations:**\n"
            "• **Track Duration:** Note when these symptoms began and whether they are steady or fluctuating.\n"
            "• **Check for Co-occurring Symptoms:** Note if you experience fatigue, elevated temperature, localized pain, or changes in appetite.\n"
            "• **Rest & Recovery:** Prioritize adequate sleep and hydration while monitoring your condition.\n\n"
            "**Consulting a Doctor:**\n"
            "We recommend consulting a General Physician or specialist if your symptoms persist for more than 48–72 hours, worsen over time, or interfere with daily activities.\n\n"
            "*Notice: HealthSync is an AI informational tool and does not provide definitive medical diagnoses or prescribe medications.*"
        )

llm_service = LLMService()
