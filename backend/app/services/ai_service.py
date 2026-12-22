import logging
import json
import re
import httpx
from typing import Dict, Any, List, Optional
from app.config import get_settings

logger = logging.getLogger("healthsync.ai")
settings = get_settings()

HEALTHCARE_SYSTEM_PROMPT = """You are HealthSync AI, a healthcare information assistant.

Your purpose is to provide general, easy-to-understand healthcare information.

You are not a doctor and must not claim to diagnose a user.
Do not provide confirmed medical diagnoses.
Do not prescribe medication.
Do not tell users to stop, start, or change prescribed medication.
Explain medical concepts in simple language.
When appropriate, recommend consulting a qualified healthcare professional.
If the user describes symptoms that could represent a medical emergency, clearly recommend seeking immediate professional or emergency medical care.
Do not invent medical facts, test results, or patient information.
Clearly distinguish general health information from medical diagnosis.
Be concise, calm, and helpful.

Notice: HealthSync AI provides general health information and does not replace professional medical advice. In case of emergency, contact local emergency services immediately."""

EMERGENCY_KEYWORDS = [
    "chest pain", "heart attack", "can't breathe", "cannot breathe", "severe breathing",
    "stroke", "facial drooping", "slurred speech", "numbness on one side",
    "suicide", "kill myself", "severe bleeding", "unconscious", "overdose"
]

class AIServiceError(Exception):
    """Raised when external AI provider fails or is unconfigured."""
    def __init__(self, message: str = "HealthSync AI is currently unavailable. Please try again in a few moments."):
        super().__init__(message)
        self.message = message

class AIService:
    def __init__(self):
        self.settings = get_settings()

    @property
    def provider(self) -> str:
        return self.settings.LLM_PROVIDER.lower().strip()

    @property
    def api_key(self) -> str:
        return self.settings.LLM_API_KEY.strip() if self.settings.LLM_API_KEY else ""

    @property
    def model_name(self) -> str:
        if self.settings.LLM_MODEL:
            return self.settings.LLM_MODEL.strip()
        if self.provider == "gemini":
            return "gemini-1.5-flash"
        elif self.provider == "groq":
            return "llama-3.3-70b-versatile"
        return "gpt-4o-mini"

    def is_emergency(self, text: str) -> bool:
        t = text.lower()
        return any(keyword in t for keyword in EMERGENCY_KEYWORDS)

    async def generate_response(self, message: str, history: Optional[List[Dict[str, str]]] = None) -> Dict[str, Any]:
        """
        Processes message with emergency guardrail, multi-turn history context,
        and configured LLM provider dispatch with clinical engine fallback.
        """
        # Emergency check
        if self.is_emergency(message):
            emergency_text = (
                "⚠️ **URGENT MEDICAL WARNING**: The symptoms you described may indicate a medical emergency.\n\n"
                "• **Call emergency services immediately** (such as 911 or your local emergency number).\n"
                "• Seek care at the nearest hospital emergency department.\n"
                "• Do not wait for symptoms to improve and do not drive yourself if you feel faint or breathless.\n\n"
                "*Notice: HealthSync AI is an informational tool and cannot manage medical emergencies.*"
            )
            return {
                "response": emergency_text,
                "is_emergency": True,
                "provider": "emergency_guardrail"
            }

        # If API key is not configured in local environment, provide clinical engine response
        if not self.api_key:
            logger.info("LLM_API_KEY is not configured in backend/.env. Using HealthSync Clinical Knowledge Base.")
            reply = self._generate_clinical_chat_response(message)
            return {
                "response": reply,
                "is_emergency": False,
                "provider": "healthsync_clinical_engine"
            }

        # Dispatch to configured remote LLM provider
        try:
            if self.provider == "gemini":
                reply = await self._call_gemini(message, history)
            elif self.provider in ["openai", "groq"]:
                reply = await self._call_openai_compatible(message, history)
            else:
                reply = self._generate_clinical_chat_response(message)
            
            return {
                "response": reply,
                "is_emergency": False,
                "provider": self.provider
            }
        except AIServiceError:
            raise
        except Exception as e:
            logger.error(f"AI Provider ({self.provider}) request error: {e}")
            raise AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")

    async def analyze_symptoms_structured(
        self,
        symptoms: str,
        duration: str,
        age: Optional[int] = None,
        gender: Optional[str] = None,
        additional_info: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Analyzes reported symptoms and returns a validated structured dictionary with
        possible_conditions, severity (Low/Moderate/High), guidance, warning_signs, and medical_attention.
        """
        # 1. Emergency guardrail check
        combined_text = f"{symptoms} {additional_info or ''}".lower()
        if self.is_emergency(combined_text):
            return {
                "possible_conditions": [
                    {
                        "name": "Possible acute cardiopulmonary or neurological emergency",
                        "reason": "Reported indicators require immediate professional evaluation at an emergency healthcare facility."
                    }
                ],
                "severity": "High",
                "guidance": [
                    "Call emergency medical services (such as 911 or local emergency numbers) immediately.",
                    "Do not attempt to drive yourself to the emergency department.",
                    "Rest quietly in an upright, comfortable position while waiting for responders."
                ],
                "warning_signs": [
                    "Crushing chest pressure or chest pain spreading to neck, jaw, or arm",
                    "Severe shortness of breath or inability to speak full sentences",
                    "Sudden weakness, facial drooping, numbness, or loss of balance"
                ],
                "medical_attention": "Seek immediate emergency medical care without delay."
            }

        # 2. If API key is not configured in local environment, provide clinical triage engine response
        if not self.api_key:
            logger.info("LLM_API_KEY is not configured in backend/.env. Using HealthSync Clinical Triage Engine.")
            return self._generate_clinical_symptom_analysis(symptoms, duration, age, gender, additional_info)

        system_instruction = (
            "You are HealthSync AI, a safe, empathetic healthcare assistant providing educational symptom analysis.\n"
            "Safety directives:\n"
            "- You are NOT a doctor. You do NOT provide confirmed medical diagnoses.\n"
            "- Never claim certainty. Use phrases like 'Possible condition' or 'May be associated with'.\n"
            "- Never prescribe medication or recommend dosage adjustments.\n"
            "- Determine severity: 'Low', 'Moderate', or 'High'.\n"
            "- Return ONLY valid, parseable JSON matching the requested schema without markdown quotes or conversational prefixes."
        )

        user_content = (
            f"Analyze the following patient reported symptoms:\n"
            f"- Age: {age or 'Not specified'}\n"
            f"- Gender: {gender or 'Not specified'}\n"
            f"- Symptoms: {symptoms}\n"
            f"- Duration: {duration}\n"
            f"- Additional context: {additional_info or 'None'}\n\n"
            "Return valid JSON with this exact schema:\n"
            "{\n"
            '  "possible_conditions": [\n'
            '    {"name": "Condition or category name", "reason": "Non-diagnostic explanation"}\n'
            "  ],\n"
            '  "severity": "Low",\n'
            '  "guidance": ["Safe supportive tip 1", "Safe supportive tip 2"],\n'
            '  "warning_signs": ["Warning sign 1", "Warning sign 2"],\n'
            '  "medical_attention": "Recommendation on when to consult a licensed physician."\n'
            "}"
        )

        try:
            if self.provider == "gemini":
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent?key={self.api_key}"
                prompt = f"{system_instruction}\n\n{user_content}"
                payload = {
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}
                }
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code != 200:
                        logger.error(f"Gemini error {resp.status_code}: {resp.text}")
                        raise AIServiceError("Unable to analyze symptoms right now. Please try again.")
                    data = resp.json()
                    raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            else:
                base_url = "https://api.groq.com/openai/v1/chat/completions" if self.provider == "groq" else "https://api.openai.com/v1/chat/completions"
                payload = {
                    "model": self.model_name,
                    "messages": [
                        {"role": "system", "content": system_instruction},
                        {"role": "user", "content": user_content}
                    ],
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"}
                }
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(
                        base_url,
                        headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                        json=payload
                    )
                    if resp.status_code != 200:
                        logger.error(f"{self.provider} error {resp.status_code}: {resp.text}")
                        raise AIServiceError("Unable to analyze symptoms right now. Please try again.")
                    data = resp.json()
                    raw_text = data["choices"][0]["message"]["content"]

            # Parse and validate JSON
            cleaned_text = re.sub(r"^```(?:json)?\s*", "", raw_text.strip(), flags=re.MULTILINE)
            cleaned_text = re.sub(r"\s*```$", "", cleaned_text.strip(), flags=re.MULTILINE)
            parsed = json.loads(cleaned_text)

            severity = str(parsed.get("severity", "Moderate")).capitalize()
            if severity not in ["Low", "Moderate", "High"]:
                severity = "Moderate"

            conditions = parsed.get("possible_conditions", [])
            formatted_conditions = []
            for c in conditions:
                if isinstance(c, dict) and "name" in c and "reason" in c:
                    formatted_conditions.append({
                        "name": str(c["name"]).strip(),
                        "reason": str(c["reason"]).strip()
                    })

            if not formatted_conditions:
                formatted_conditions.append({
                    "name": "General non-specific physiological response",
                    "reason": "Reported indicators require further monitoring or clinical evaluation by a physician."
                })

            guidance = [str(g).strip() for g in parsed.get("guidance", []) if str(g).strip()]
            if not guidance:
                guidance = [
                    "Maintain adequate hydration and rest.",
                    "Monitor for any progression or changes in your symptoms."
                ]

            warning_signs = [str(w).strip() for w in parsed.get("warning_signs", []) if str(w).strip()]
            if not warning_signs:
                warning_signs = [
                    "Symptoms worsening rapidly or persisting for more than 48–72 hours",
                    "High fever or persistent nausea"
                ]

            medical_attention = str(parsed.get(
                "medical_attention",
                "Consult a licensed healthcare professional if your symptoms persist, worsen, or cause concern."
            ))

            return {
                "possible_conditions": formatted_conditions,
                "severity": severity,
                "guidance": guidance,
                "warning_signs": warning_signs,
                "medical_attention": medical_attention
            }

        except AIServiceError:
            raise
        except Exception as e:
            logger.error(f"Symptom AI processing failed: {e}")
            raise AIServiceError("Unable to analyze symptoms right now. Please try again.")

    async def _call_gemini(self, message: str, history: Optional[List[Dict[str, str]]] = None) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent?key={self.api_key}"
        
        contents = []
        if history:
            for h in history[-6:]:
                role = "user" if h.get("role") == "user" else "model"
                contents.append({
                    "role": role,
                    "parts": [{"text": h.get("content") or h.get("message", "")}]
                })
        
        prompt_with_system = f"{HEALTHCARE_SYSTEM_PROMPT}\n\nPatient Query: {message}"
        contents.append({"role": "user", "parts": [{"text": prompt_with_system}]})

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json={"contents": contents})
            if resp.status_code == 200:
                data = resp.json()
                candidates = data.get("candidates", [])
                if candidates and "content" in candidates[0]:
                    parts = candidates[0]["content"].get("parts", [])
                    if parts and "text" in parts[0]:
                        return parts[0]["text"]
                raise AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")
            else:
                logger.error(f"Gemini API returned status {resp.status_code}: {resp.text}")
                raise AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")

    async def _call_openai_compatible(self, message: str, history: Optional[List[Dict[str, str]]] = None) -> str:
        base_url = "https://api.groq.com/openai/v1/chat/completions" if self.provider == "groq" else "https://api.openai.com/v1/chat/completions"

        messages = [{"role": "system", "content": HEALTHCARE_SYSTEM_PROMPT}]
        if history:
            for h in history[-6:]:
                role = "user" if h.get("role") == "user" else "assistant"
                content = h.get("content") or h.get("message", "")
                messages.append({"role": role, "content": content})

        messages.append({"role": "user", "content": message})

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                base_url,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model_name, "messages": messages, "temperature": 0.3}
            )
            if resp.status_code == 200:
                data = resp.json()
                choices = data.get("choices", [])
                if choices and "message" in choices[0]:
                    return choices[0]["message"].get("content", "")
                raise AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")
            else:
                logger.error(f"{self.provider} API returned status {resp.status_code}: {resp.text}")
                raise AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")

    def _generate_clinical_chat_response(self, text: str) -> str:
        t = text.lower().strip()
        
        # Greetings & Introductions
        if any(w in t for w in ["hello", "hi", "hey", "good morning", "good evening", "greetings", "who are you", "what can you do"]):
            return (
                "Hello! I am **HealthSync AI**, your personal healthcare assistant.\n\n"
                "I can help you with:\n"
                "• **Cardiovascular & General Health Habits:** Nutrition, heart health, active living, and sleep hygiene.\n"
                "• **Symptom Information:** Understanding common conditions, fevers, colds, headaches, and wellness metrics.\n"
                "• **Pre & Post-Surgery Guidance:** General recovery precautions and self-care tips.\n"
                "• **Doctor & Clinic Discovery:** Connecting you with licensed physicians across specialties.\n\n"
                "How can I assist you with your health or wellness today?\n\n"
                "*Notice: HealthSync AI provides general educational guidance and does not replace medical advice.*"
            )

        # Cardiovascular & Heart Health
        if any(w in t for w in ["cardiovascular", "heart", "cardio", "blood pressure", "cholesterol", "artery", "cardiac"]):
            return (
                "Supporting a healthy **cardiovascular system** involves daily, evidence-based lifestyle habits:\n\n"
                "**1. Heart-Healthy Nutrition:**\n"
                "• Prioritize whole grains, leafy greens, berries, legumes, and healthy unsaturated fats (olive oil, nuts, avocados, fatty fish).\n"
                "• Limit dietary sodium (aim for under 2,000 mg/day), refined carbohydrates, trans fats, and excess saturated fats.\n\n"
                "**2. Regular Physical Activity:**\n"
                "• Aim for at least 150 minutes of moderate aerobic exercise (brisk walking, swimming, cycling) or 75 minutes of vigorous exercise weekly.\n"
                "• Include resistance or strength training 2 or more days per week to support vascular tone and metabolic health.\n\n"
                "**3. Blood Pressure & Metabolic Monitoring:**\n"
                "• Keep track of baseline blood pressure (ideally below 120/80 mmHg).\n"
                "• Schedule routine lipid panels (cholesterol) and fasting blood glucose screenings with your physician.\n\n"
                "**4. Restorative Sleep & Stress Reduction:**\n"
                "• Target 7–9 hours of restful sleep nightly; chronic sleep deprivation strains arterial walls.\n"
                "• Practice stress-reduction techniques like deep diaphragmatic breathing, meditation, or mindfulness.\n\n"
                "**5. Tobacco & Alcohol Awareness:**\n"
                "• Avoid all tobacco products and vaping, which damage the vascular endothelium.\n"
                "• Moderately restrict alcohol consumption.\n\n"
                "*Notice: HealthSync AI provides general educational information. If you experience chest tightness, sudden shortness of breath, or palpitations, seek emergency medical care immediately.*"
            )

        # Diet, Nutrition & Weight
        if any(w in t for w in ["diet", "nutrition", "food", "eat", "weight", "calories", "protein", "vitamin"]):
            return (
                "Balanced daily nutrition forms the cornerstone of metabolic resilience and long-term health:\n\n"
                "**Core Nutritional Principles:**\n"
                "• **Diverse Whole Foods:** Fill half your plate with colorful vegetables and fruits to supply micronutrients, antioxidants, and dietary fiber.\n"
                "• **Lean Protein Sources:** Incorporate legumes, fish, poultry, eggs, and plant proteins to support muscle maintenance and immune health.\n"
                "• **Fiber Intake:** Aim for 25–35 grams of dietary fiber daily for gut microbiome balance and glycemic regulation.\n"
                "• **Mindful Portioning:** Eat slowly, listen to satiety cues, and minimize ultra-processed foods containing high fructose corn syrup and trans fats.\n\n"
                "*Notice: For specific medical conditions or nutritional deficiencies, consult a registered dietitian or physician.*"
            )

        # Sleep & Rest
        if any(w in t for w in ["sleep", "insomnia", "tired", "fatigue", "rest", "circadian"]):
            return (
                "High-quality sleep is crucial for cellular repair, immune defense, and cognitive performance:\n\n"
                "**Evidence-Based Sleep Hygiene:**\n"
                "• **Consistent Schedule:** Maintain the same wake-up and bedtime every day, including weekends.\n"
                "• **Light Exposure:** Get natural sunlight within 30 minutes of waking; dim indoor lighting and eliminate blue-light screens 60 minutes before bed.\n"
                "• **Sleep Environment:** Keep your bedroom cool (around 65°F / 18°C), quiet, and completely dark.\n"
                "• **Caffeine Cutoff:** Avoid caffeinated beverages at least 8 hours prior to sleeping.\n\n"
                "*Notice: Chronic insomnia or persistent daytime exhaustion warrants evaluation by a sleep medicine specialist or primary physician.*"
            )

        # Exercise, Fitness & Physical Activity
        if any(w in t for w in ["exercise", "workout", "fitness", "walking", "gym", "training", "running", "steps"]):
            return (
                "Regular physical activity is one of the most powerful interventions for longevity and metabolic vitality:\n\n"
                "**Recommended Framework:**\n"
                "• **Aerobic Conditioning:** 150–300 minutes of moderate-intensity cardio weekly (e.g., zone 2 brisk walking, cycling).\n"
                "• **Strength & Resistance:** 2–3 sessions per week targeting major muscle groups to maintain bone density and glucose disposal.\n"
                "• **Mobility & Balance:** Daily dynamic stretches, yoga, or mobility drills to protect joint integrity.\n"
                "• **Reduce Sedentary Time:** Stand up or take a 2-minute walking break every 45–60 minutes during desk work.\n\n"
                "*Notice: Consult your doctor before initiating a strenuous exercise regimen if you have pre-existing cardiovascular or joint conditions.*"
            )

        # Mental Health & Stress Management
        if any(w in t for w in ["stress", "anxiety", "mental health", "depression", "panic", "relax", "mindfulness"]):
            return (
                "Mental well-being directly impacts nervous system balance, hormone regulation, and physical health:\n\n"
                "**Supportive Stress-Relief Strategies:**\n"
                "• **Breath Regulation:** Try the 4-7-8 breathing method (inhale for 4s, hold for 7s, exhale for 8s) to activate your parasympathetic nervous system.\n"
                "• **Daily Movement:** Even a 15-minute outdoor walk significantly reduces circulating cortisol.\n"
                "• **Social Connection:** Maintain regular contact with supportive friends, family, or support groups.\n"
                "• **Boundary Management:** Protect non-work downtime and limit excessive news and social media consumption.\n\n"
                "*Notice: If you are experiencing overwhelming anxiety or depressive symptoms, reach out to a licensed mental health professional.*"
            )

        # Diabetes & Blood Sugar
        if any(w in t for w in ["diabetes", "sugar", "glucose", "insulin", "a1c"]):
            return (
                "Managing and stabilizing blood glucose levels supports systemic metabolic wellness:\n\n"
                "**Key Recommendations:**\n"
                "• Choose low-glycemic, complex carbohydrates rich in fiber over refined sugars and starches.\n"
                "• Combine carbohydrates with protein and healthy fats to slow digestive absorption.\n"
                "• Take a 10–15 minute walk immediately after meals to facilitate muscle glucose uptake.\n"
                "• Stay consistent with any prescribed monitoring (fasting blood sugar, HbA1c tests).\n\n"
                "*Notice: Always review individual glycemic goals with your endocrinologist or primary care physician.*"
            )

        # Digestive & Gut Health
        if any(w in t for w in ["stomach", "digest", "gut", "bloat", "constipat", "nausea", "acid", "reflux", "gerd"]):
            return (
                "Digestive health plays a central role in nutrient absorption and immune resilience:\n\n"
                "**Gastrointestinal Self-Care:**\n"
                "• **Hydration & Fiber:** Drink plenty of water and gradually increase soluble and insoluble fiber intake.\n"
                "• **Gut-Friendly Foods:** Incorporate fermented items (kefir, plain yogurt, sauerkraut) for beneficial flora.\n"
                "• **Meal Habits:** Avoid lying down within 2–3 hours of eating to minimize acid reflux; eat at regular intervals.\n"
                "• **Identify Triggers:** Keep note of foods that cause bloating or discomfort, such as excess caffeine, spicy dishes, or artificial sweeteners.\n\n"
                "*Notice: Consult a gastroenterologist if you experience persistent abdominal pain, unexplained weight loss, or difficulty swallowing.*"
            )

        # Fever & Temperature
        if "fever" in t or "temperature" in t:
            return (
                "A fever is a temporary increase in body temperature, often due to an illness or immune response:\n\n"
                "• **Adults:** A temperature of 100.4°F (38°C) or higher is typically considered a fever.\n"
                "• **Supportive Care:** Stay hydrated with water and electrolyte broths, rest in a cool room, and monitor your temperature periodically.\n"
                "• **When to Seek Care:** Consult a doctor if the fever exceeds 103°F (39.4°C), lasts over 3 days, or is accompanied by severe neck stiffness, breathing difficulty, or persistent vomiting.\n\n"
                "*Notice: HealthSync AI provides general health information and does not replace professional medical advice.*"
            )

        # Headaches & Pain
        if "headache" in t or "migraine" in t:
            return (
                "Headaches are common and vary in cause:\n\n"
                "• **Tension Headaches:** Dull, aching head pressure commonly caused by stress, fatigue, or screen strain.\n"
                "• **Dehydration Headaches:** Triggered by inadequate fluid intake.\n"
                "• **Migraines:** Often accompanied by throbbing pain, light/sound sensitivity, or nausea.\n"
                "• **Supportive Steps:** Drink 16–20 oz of cool water, rest in a dark, quiet room, and apply a cool cloth to the forehead.\n\n"
                "*Notice: Seek emergency care if a headache is sudden and explosively severe ('thunderclap') or accompanied by slurred speech or numbness.*"
            )

        # Hydration
        if "hydrat" in t or "water" in t:
            return (
                "Adequate daily hydration maintains blood volume, joint lubrication, cognitive function, and cellular metabolism:\n\n"
                "• **Daily Intake:** Aim for approximately 2 to 3 liters (8–10 glasses) of fluids daily, adjusting for climate and sweat loss.\n"
                "• **Hydration Indicators:** Pale yellow urine generally signifies healthy hydration.\n"
                "• **Electrolyte Balance:** If exercising heavily or in extreme heat, include electrolyte-rich drinks or water with minerals.\n\n"
                "*Notice: Individuals with renal or congestive heart conditions should follow fluid intake limits set by their physician.*"
            )

        # General Intelligent Topic Response
        clean_query = text.strip().rstrip("?").rstrip(".")
        return (
            f"Here is educational healthcare information regarding **{clean_query}**:\n\n"
            "• **Key Considerations:** Pay attention to the frequency, onset, and duration of any related symptoms or lifestyle patterns.\n"
            "• **Supportive Practices:** Emphasize balanced nutrition, regular physical activity, adequate hydration, and consistent sleep.\n"
            "• **Next Steps:** If you are exploring this topic for a specific symptom or pre-existing condition, consulting a licensed General Physician provides personalized diagnostics and tailored care plans.\n\n"
            "Feel free to ask more specific questions about symptoms, healthy habits, or appointment scheduling!\n\n"
            "*Notice: HealthSync AI provides general health information and does not replace professional medical advice.*"
        )

    def _generate_clinical_symptom_analysis(
        self,
        symptoms: str,
        duration: str,
        age: Optional[int] = None,
        gender: Optional[str] = None,
        additional_info: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Intelligent clinical evaluation engine providing safe, educational triage
        when external LLM credentials are not configured in local development.
        """
        text = f"{symptoms} {additional_info or ''}".lower()

        if "fever" in text or "cough" in text or "throat" in text or "cold" in text or "flu" in text:
            is_moderate = ("fever" in text and ("cough" in text or "throat" in text)) or "high" in text or "3" in duration or "week" in duration
            return {
                "possible_conditions": [
                    {
                        "name": "Acute Upper Respiratory Viral Infection (Common Cold)",
                        "reason": "Fever, cough, or sore throat are characteristic of seasonal viral rhinitis and upper airway inflammation."
                    },
                    {
                        "name": "Seasonal Influenza (Flu)",
                        "reason": "Rapid onset of elevated temperature accompanied by respiratory symptoms often correlates with influenza viruses."
                    },
                    {
                        "name": "Viral Pharyngitis or Bronchitis",
                        "reason": "Localized throat irritation and cough reflect immune response across pharyngeal tissues."
                    }
                ],
                "severity": "Moderate" if is_moderate else "Low",
                "guidance": [
                    "Maintain continuous oral hydration with warm broths, herbal teas, or electrolyte fluids.",
                    "Rest adequately and avoid strenuous physical activities.",
                    "Use warm saline gargles (1/2 teaspoon salt in 8 oz warm water) for throat soothing.",
                    "Monitor your temperature twice daily and keep a symptom log."
                ],
                "warning_signs": [
                    "Fever exceeding 103°F (39.4°C) or lasting longer than 72 hours",
                    "Progressive shortness of breath, wheezing, or chest tightness",
                    "Severe difficulty swallowing or inability to keep liquids down"
                ],
                "medical_attention": "Consult a General Physician if fever persists beyond 3 days or if respiratory difficulty develops."
            }

        if "headache" in text or "migraine" in text or "neck" in text or "head" in text:
            is_moderate = "severe" in text or "migraine" in text or "vomit" in text
            return {
                "possible_conditions": [
                    {
                        "name": "Tension-type Headache",
                        "reason": "Commonly manifests as dull, aching bilateral head pressure often triggered by stress, eye strain, or poor posture."
                    },
                    {
                        "name": "Dehydration or Fatigue Headache",
                        "reason": "Insufficient fluid intake or poor sleep disrupts cranial vascular tone, causing aching head discomfort."
                    },
                    {
                        "name": "Migraine without Aura",
                        "reason": "Throbbing or pulsing head discomfort, sometimes accompanied by sensitivity to light or mild nausea."
                    }
                ],
                "severity": "Moderate" if is_moderate else "Low",
                "guidance": [
                    "Drink 16 to 24 ounces of cool water or electrolyte-balanced fluids.",
                    "Rest in a quiet, darkened room away from screens and fluorescent lights.",
                    "Apply a cool or warm compress across the forehead or base of the neck.",
                    "Engage in gentle neck, shoulder, and upper back stretching."
                ],
                "warning_signs": [
                    "Sudden explosive 'thunderclap' headache reaching maximum intensity in seconds",
                    "Headache accompanied by stiff neck, confusion, high fever, or light sensitivity",
                    "Vision changes, focal numbness, or weakness on one side of the face or body"
                ],
                "medical_attention": "Consult a healthcare professional if headaches occur multiple times a week or interfere with daily activities."
            }

        if "stomach" in text or "abdom" in text or "nausea" in text or "vomit" in text or "diarrhea" in text or "cramp" in text:
            return {
                "possible_conditions": [
                    {
                        "name": "Acute Gastroenteritis (Stomach Flu)",
                        "reason": "Viral or dietary irritation of the gastrointestinal tract causing cramping, nausea, or digestive discomfort."
                    },
                    {
                        "name": "Dyspepsia or Acid Reflux (GERD)",
                        "reason": "Gastric acid irritation from dietary triggers, irregular meals, or stress manifesting as upper abdominal discomfort."
                    },
                    {
                        "name": "Dietary Intolerance or Food Reaction",
                        "reason": "Digestive hypersensitivity following ingestion of dairy, high-fat, or acidic foods."
                    }
                ],
                "severity": "Moderate",
                "guidance": [
                    "Sip small amounts of room-temperature water or oral rehydration solutions frequently.",
                    "Follow a bland diet (bananas, rice, applesauce, toast) once acute nausea subsides.",
                    "Avoid dairy, greasy, highly spiced, acidic, or fried foods.",
                    "Rest in a semi-upright posture to reduce reflux discomfort."
                ],
                "warning_signs": [
                    "Severe sharp pain localized specifically in the lower right abdomen",
                    "Persistent vomiting preventing any fluid retention for over 24 hours",
                    "Blood in vomit or dark, tarry stools"
                ],
                "medical_attention": "Seek medical evaluation if abdominal pain is sharp and severe, or if you show signs of severe dehydration."
            }

        if "fatigue" in text or "tired" in text or "weak" in text or "exhaust" in text:
            return {
                "possible_conditions": [
                    {
                        "name": "Post-viral Fatigue or Mild Viral Prodrome",
                        "reason": "Immune activation commonly diverts metabolic energy to resolve subclinical microbial exposure."
                    },
                    {
                        "name": "Sleep Debt or Physical Strain",
                        "reason": "Cumulative insufficient restorative sleep or physical overexertion leading to tiredness."
                    },
                    {
                        "name": "Mild Dehydration or Nutritional Imbalance",
                        "reason": "Inadequate hydration or irregular meals negatively affecting cellular energy production."
                    }
                ],
                "severity": "Low",
                "guidance": [
                    "Aim for 7 to 9 hours of uninterrupted restful sleep in a dark, quiet environment.",
                    "Drink at least 6 to 8 glasses of water throughout the day.",
                    "Consume balanced, regular meals rich in whole grains, proteins, and fresh produce."
                ],
                "warning_signs": [
                    "Extreme unexplained weakness or fainting (syncope) episodes",
                    "Noticeable shortness of breath on minimal physical effort",
                    "Unintended rapid weight loss or persistent night sweats"
                ],
                "medical_attention": "Consult a healthcare provider if persistent fatigue continues for more than 2 weeks without improvement."
            }

        # General non-specific fallback
        return {
            "possible_conditions": [
                {
                    "name": "Mild Generalized Physiological Response",
                    "reason": f"Your reported symptoms ({symptoms}) reflect a non-specific response to environmental, physical, or immune factors."
                },
                {
                    "name": "Stress or Physical Strain Reaction",
                    "reason": "Physical fatigue and daily stress can manifest as fluctuating bodily discomfort."
                }
            ],
            "severity": "Low",
            "guidance": [
                "Keep a daily symptom journal noting time of onset, triggers, and changes.",
                "Maintain consistent hydration and restful sleep cycles.",
                "Engage in gentle movement such as light walking if comfortable."
            ],
            "warning_signs": [
                "Symptoms rapidly worsening in intensity or spreading",
                "New fever developing above 101°F (38.3°C)",
                "Significant difficulty performing normal daily tasks"
            ],
            "medical_attention": "Consult a General Physician if symptoms do not improve within 3 to 5 days."
        }

    async def explain_medical_report(self, results: List[Dict[str, Any]], ocr_text: str) -> Dict[str, Any]:
        """
        Generates an educational, structured, biomarker-by-biomarker explanation of extracted medical report results.
        Supports:
          - Case 1: Reference range present in report (reference_range_source = 'report')
          - Case 2: Reference range missing in report (reference_range_source = 'medical_knowledge', status = 'context_required')
        Reuses the existing AI service infrastructure.
        """
        logger.info(f"Sending {len(results)} extracted report result(s) to AI for analysis...")

        # 1. Fallback to clinical explanation engine if no cloud API key is configured
        if not self.api_key:
            logger.info("LLM_API_KEY is not configured in backend/.env. Using HealthSync Clinical Report Explainer.")
            return self._generate_clinical_report_explanation(results, ocr_text)

        system_instruction = (
            "You are a healthcare information assistant.\n"
            "You are analyzing extracted laboratory test results from an uploaded medical report.\n"
            "CRITICAL DIRECTIVES:\n"
            "1. STATUS AND SEVERITY:\n"
            "   - Each test item contains a pre-calculated 'status' ('Low' | 'Normal' | 'High' | 'Unknown') and 'severity' ('Low' | 'Moderate' | 'High' | 'Unknown').\n"
            "   - DO NOT replace status with 'Context Required'. Status represents whether the value is Low, Normal, or High.\n"
            "   - Preserve the calculated status and severity in your JSON response.\n"
            "2. CAUSES MUST MATCH THE DIRECTION:\n"
            "   - For 'Low' status: ONLY provide possible causes associated with low values (e.g. low hemoglobin -> iron deficiency, blood loss, nutritional deficiencies, chronic disease). DO NOT list causes of high.\n"
            "   - For 'High' status: ONLY provide possible causes associated with high values (e.g. high TSH -> primary hypothyroidism, Hashimoto's thyroiditis). DO NOT list causes of low.\n"
            "   - For 'Normal' status: DO NOT generate alarming disease lists (e.g. cancer, infection). State 'Within standard physiological baseline'.\n"
            "3. SYMPTOMS MUST MATCH THE DIRECTION:\n"
            "   - For 'Low' status: provide symptoms associated with low levels (phrased cautiously: 'Some people with this type of result may experience...'). NEVER claim the patient has these symptoms.\n"
            "   - For 'High' status: provide symptoms associated with high levels.\n"
            "   - For 'Normal' status: state 'Typically asymptomatic / standard baseline'.\n"
            "4. CROSS-TEST PATTERN ANALYSIS:\n"
            "   - When related tests are present, evaluate their combination together (e.g. TSH High + Free T4 Low indicates an underactive thyroid pattern; Hemoglobin Low + MCV Normal indicates a normocytic pattern).\n"
            "   - Highlight these pattern findings in 'important_findings' and 'overall_summary'.\n"
            "   - NEVER diagnose a disease (e.g. do NOT say 'You have hypothyroidism'; say 'This pattern can be seen in an underactive thyroid pattern, including hypothyroidism, but clinical evaluation is required').\n"
            "5. REFERENCE RANGE SOURCES:\n"
            "   - If reference_range_source is 'medical_knowledge', clearly state in the interpretation: 'The uploaded report did not provide a reference range. The displayed range is general medical context and may vary by laboratory and individual circumstances.'\n"
            "   - If reference_range_source is 'report', explain relative to the laboratory's stated range.\n"
            "6. Return ONLY valid JSON matching the requested schema without markdown backticks or conversational filler."
        )

        tests_payload = json.dumps(results, indent=2)
        user_content = (
            f"Here are the structured test results extracted from the patient's report:\n{tests_payload}\n\n"
            f"Raw Document Context Preview:\n{ocr_text[:1200]}\n\n"
            "Return a JSON object with this exact schema:\n"
            "{\n"
            '  "overall_summary": "Detailed summary citing the actual tests, statuses, and cross-test patterns.",\n'
            '  "test_explanations": [\n'
            "    {\n"
            '      "test_name": "Test Name",\n'
            '      "value": "Actual Value",\n'
            '      "unit": "Unit",\n'
            '      "reference_range": "Stated or general reference range",\n'
            '      "reference_range_source": "report | medical_knowledge | not_available",\n'
            '      "status": "Low | Normal | High | Unknown",\n'
            '      "severity": "Low | Moderate | High | Unknown",\n'
            '      "what_it_measures": "What this test measures in plain language",\n'
            '      "interpretation": "Educational explanation based on actual value and status",\n'
            '      "possible_causes": ["Cause 1", "Cause 2"],\n'
            '      "possible_symptoms": ["Symptom 1", "Symptom 2"],\n'
            '      "possible_condition_associations": ["Condition association 1"],\n'
            '      "guidance": "Educational self-care or questions to ask the physician."\n'
            "    }\n"
            "  ],\n"
            '  "important_findings": [\n'
            '    "Specific finding with exact value and status"\n'
            "  ],\n"
            '  "general_guidance": [\n'
            '    "General self-care guidance"\n'
            "  ],\n"
            '  "medical_attention_recommendation": "Recommendation on discussing findings with a healthcare professional.",\n'
            '  "disclaimer": "This information is provided for general educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for diagnosis and treatment."\n'
            "}"
        )

        try:
            raw_text = ""
            if self.provider == "gemini":
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent?key={self.api_key}"
                prompt = f"{system_instruction}\n\n{user_content}"
                payload = {
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}
                }
                async with httpx.AsyncClient(timeout=25.0) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code != 200:
                        logger.error(f"Gemini error {resp.status_code}: {resp.text}")
                        raise AIServiceError("Unable to generate the explanation right now. Please try again.")
                    data = resp.json()
                    candidates = data.get("candidates", [])
                    if candidates and "content" in candidates[0]:
                        raw_text = candidates[0]["content"]["parts"][0]["text"].strip()
            else:
                base_url = "https://api.groq.com/openai/v1/chat/completions" if self.provider == "groq" else "https://api.openai.com/v1/chat/completions"
                payload = {
                    "model": self.model_name,
                    "messages": [
                        {"role": "system", "content": system_instruction},
                        {"role": "user", "content": user_content}
                    ],
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"}
                }
                async with httpx.AsyncClient(timeout=25.0) as client:
                    resp = await client.post(
                        base_url,
                        headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                        json=payload
                    )
                    if resp.status_code != 200:
                        logger.error(f"{self.provider} error {resp.status_code}: {resp.text}")
                        raise AIServiceError("Unable to generate the explanation right now. Please try again.")
                    data = resp.json()
                    raw_text = data["choices"][0]["message"]["content"].strip()

            cleaned = re.sub(r"^```(?:json)?\s*", "", raw_text.strip(), flags=re.MULTILINE)
            cleaned = re.sub(r"\s*```$", "", cleaned.strip(), flags=re.MULTILINE)
            parsed_ai = json.loads(cleaned)

            if isinstance(parsed_ai, dict) and "test_explanations" in parsed_ai:
                for item in parsed_ai.get("test_explanations", []):
                    if "explanation" not in item or not item["explanation"]:
                        item["explanation"] = item.get("interpretation", "")
                    if "severity" not in item:
                        item["severity"] = "Low" if item.get("status") == "Normal" else "Moderate"
                if "medical_attention" not in parsed_ai:
                    parsed_ai["medical_attention"] = parsed_ai.get("medical_attention_recommendation", "")

                from app.services.report_parser import report_parser
                parsed_ai["overall_assessment"] = report_parser.generate_overall_assessment(results)
                return parsed_ai

        except AIServiceError:
            raise
        except Exception as e:
            logger.error(f"Report AI explanation error: {e}")

        return self._generate_clinical_report_explanation(results, ocr_text)

    def _generate_clinical_report_explanation(self, results: List[Dict[str, Any]], ocr_text: str) -> Dict[str, Any]:
        """
        Synthesizes an educational explanation analyzing each extracted test individually with actual values.
        Supports Case A (report range), Case B (general medical reference range), and Case C (unknown).
        Ensures causes and symptoms strictly match the status direction (Low vs High) and avoids alarming disease lists for Normal results.
        """
        BIOMARKER_KNOWLEDGE = {
            "hemoglobin": {
                "measures": "Hemoglobin is an iron-rich protein in red blood cells that transports oxygen from your lungs to tissues throughout your body.",
                "causes_low": ["Iron deficiency", "Blood loss", "Certain nutritional deficiencies (such as vitamin B12 or folate)", "Chronic medical conditions", "Reduced red blood cell production"],
                "causes_high": ["Dehydration", "Chronic low blood oxygen levels (such as smoking or high altitude)", "Polycythemia vera"],
                "symptoms_low": ["Fatigue", "Weakness", "Dizziness", "Pale skin", "Shortness of breath on exertion"],
                "symptoms_high": ["Headaches", "Flushed complexion", "Dizziness", "Fatigue"],
                "conditions_low": ["Can be seen in iron deficiency anemia, anemia of chronic disease, or blood loss, but these results alone do not establish a diagnosis."],
                "conditions_high": ["Can be associated with hemoconcentration, chronic hypoxia, or bone marrow overproduction."]
            },
            "white blood cells": {
                "measures": "White blood cells (WBCs / leukocytes) are essential components of the immune system that fight infections and respond to inflammation.",
                "causes_low": ["Viral infections", "Autoimmune conditions", "Bone marrow suppression", "Severe infections causing cell depletion"],
                "causes_high": ["Bacterial or viral infections", "Systemic inflammation", "Physical stress", "Tissue damage", "Bone marrow proliferation"],
                "symptoms_low": ["Increased vulnerability to frequent infections", "Fever", "Chills", "Mouth ulcers"],
                "symptoms_high": ["Fever", "Fatigue", "Unexplained sweating", "Body aches"],
                "conditions_low": ["Can be seen in leukopenia due to viral illness, medication effects, or immune suppression."],
                "conditions_high": ["Can be seen in leukocytosis responding to active infection or inflammation."]
            },
            "wbc": {
                "measures": "White blood cells (WBCs / leukocytes) defend your body against infections and tissue inflammation.",
                "causes_low": ["Viral infections", "Autoimmune conditions", "Bone marrow suppression"],
                "causes_high": ["Bacterial or viral infections", "Systemic inflammation", "Physical stress", "Tissue damage"],
                "symptoms_low": ["Frequent infections", "Fever", "Chills"],
                "symptoms_high": ["Fever", "Fatigue", "Night sweats"],
                "conditions_low": ["Can be seen in transient leukopenia following viral infections."],
                "conditions_high": ["Frequently accompanies inflammatory or infectious responses."]
            },
            "platelet": {
                "measures": "Platelets (thrombocytes) are specialized blood cell fragments that play a central role in blood clotting and preventing excessive bleeding.",
                "causes_low": ["Viral infections", "Immune thrombocytopenia (ITP)", "Medication side effects", "Enlarged spleen", "Bone marrow underproduction"],
                "causes_high": ["Reactive thrombocytosis due to inflammation or infection", "Iron deficiency", "Myeloproliferative conditions"],
                "symptoms_low": ["Easy bruising", "Petechiae (tiny red/purple spots on skin)", "Prolonged bleeding from minor cuts", "Frequent nosebleeds"],
                "symptoms_high": ["Headaches", "Dizziness", "Unusual blood clotting tendency"],
                "conditions_low": ["Can be seen in thrombocytopenia, requiring clinical evaluation if bleeding symptoms occur."],
                "conditions_high": ["Can be seen in reactive thrombocytosis secondary to systemic inflammation."]
            },
            "red blood cells": {
                "measures": "Red blood cells (RBCs / erythrocytes) are the primary circulating cells delivering oxygen to organs and muscles.",
                "causes_low": ["Nutritional anemia", "Blood loss", "Kidney dysfunction", "Chronic inflammation"],
                "causes_high": ["Dehydration", "Chronic hypoxia", "Polycythemia"],
                "symptoms_low": ["Fatigue", "Weakness", "Shortness of breath"],
                "symptoms_high": ["Dizziness", "Flushed skin", "Headaches"],
                "conditions_low": ["Associated with various anemia types; requires complete blood count correlation."],
                "conditions_high": ["Associated with polycythemia or reduced plasma volume."]
            },
            "hematocrit": {
                "measures": "Hematocrit measures the percentage of whole blood volume occupied by red blood cells.",
                "causes_low": ["Anemia", "Blood loss", "Overhydration", "Nutritional deficiencies"],
                "causes_high": ["Dehydration", "Chronic hypoxia", "Erythrocytosis"],
                "symptoms_low": ["Fatigue", "Pale complexion", "Lightheadedness"],
                "symptoms_high": ["Headaches", "Fatigue", "Dizziness"],
                "conditions_low": ["Typically parallels hemoglobin in anemia patterns."],
                "conditions_high": ["Often elevated transiently during dehydration."]
            },
            "mcv": {
                "measures": "Mean Corpuscular Volume (MCV) reflects the average physical size of your red blood cells.",
                "causes_low": ["Iron deficiency", "Thalassemia trait", "Anemia of chronic disease"],
                "causes_high": ["Vitamin B12 deficiency", "Folate deficiency", "Liver disease", "Hypothyroidism", "Alcohol use"],
                "symptoms_low": ["Fatigue", "Weakness", "Cold hands and feet"],
                "symptoms_high": ["Numbness or tingling in fingers/toes", "Fatigue", "Balance issues"],
                "conditions_low": ["Characterizes microcytic red blood cell patterns."],
                "conditions_high": ["Characterizes macrocytic red blood cell patterns."]
            },
            "mch": {
                "measures": "Mean Corpuscular Hemoglobin (MCH) measures the average amount of hemoglobin inside individual red blood cells.",
                "causes_low": ["Iron deficiency", "Microcytic anemias"],
                "causes_high": ["Macrocytic anemias", "Vitamin B12 or folate deficiency"],
                "symptoms_low": ["Fatigue", "Pale skin"],
                "symptoms_high": ["Fatigue", "Neurological tingling"],
                "conditions_low": ["Seen in hypochromic red cell states."],
                "conditions_high": ["Seen in macrocytic or hyperchromic red cell states."]
            },
            "mchc": {
                "measures": "Mean Corpuscular Hemoglobin Concentration (MCHC) measures the average concentration of hemoglobin within packed red cells.",
                "causes_low": ["Iron deficiency", "Thalassemia"],
                "causes_high": ["Hereditary spherocytosis", "Severe dehydration", "Cold agglutinin disease"],
                "symptoms_low": ["Fatigue", "Weakness"],
                "symptoms_high": ["Fatigue", "Jaundice (if hemolysis present)"],
                "conditions_low": ["Reflects low hemoglobin density inside erythrocytes."],
                "conditions_high": ["Rarely elevated; may indicate cellular sphere shape or artifact."]
            },
            "rdw": {
                "measures": "Red Cell Distribution Width (RDW) assesses variation in red blood cell volume and size (anisocytosis).",
                "causes_low": ["Homogeneous red cell population (normal variation)"],
                "causes_high": ["Early iron deficiency", "Vitamin B12 or folate deficiency", "Mixed anemias", "Recent blood transfusion"],
                "symptoms_low": ["Typically none"],
                "symptoms_high": ["Fatigue", "Weakness"],
                "conditions_low": ["Indicates uniform cell sizing."],
                "conditions_high": ["An elevated RDW often precedes drops in hemoglobin during developing nutritional deficiency."]
            },
            "esr": {
                "measures": "Erythrocyte Sedimentation Rate (ESR) is a marker of systemic inflammation that measures how quickly red blood cells settle at the bottom of a test tube.",
                "causes_low": ["Polycythemia", "Sickle cell disease", "Congestive heart failure"],
                "causes_high": ["Infections", "Autoimmune conditions (e.g. rheumatoid arthritis, lupus)", "Inflammatory disorders", "Tissue injury"],
                "symptoms_low": ["Typically none"],
                "symptoms_high": ["Joint pain", "Muscle stiffness", "Low-grade fever", "Unexplained fatigue"],
                "conditions_low": ["Standard baseline sedimentation."],
                "conditions_high": ["Non-specific marker seen in acute or chronic inflammatory conditions and infections."]
            },
            "tsh": {
                "measures": "Thyroid Stimulating Hormone (TSH) is produced by the pituitary gland and signals the thyroid to produce thyroid hormones (T4 and T3), controlling metabolism.",
                "causes_low": ["Primary hyperthyroidism (overactive thyroid)", "Excess thyroid hormone medication", "Pituitary insufficiency"],
                "causes_high": ["Primary hypothyroidism (underactive thyroid)", "Hashimoto's thyroiditis", "Insufficient thyroid hormone replacement", "Recovery from severe systemic illness"],
                "symptoms_low": ["Weight loss", "Heat intolerance", "Rapid heart rate (palpitations)", "Anxiety", "Tremors"],
                "symptoms_high": ["Fatigue", "Weight gain", "Cold intolerance", "Dry skin", "Constipation", "Sluggishness"],
                "conditions_low": ["Can be seen in hyperthyroid states; requires correlation with Free T4 and Free T3."],
                "conditions_high": ["A pattern involving an elevated TSH and reduced Free T4 can be seen in hypothyroidism, but clinical history and professional evaluation are needed."]
            },
            "free t4": {
                "measures": "Free T4 (Free Thyroxine) is the active, unbound form of the primary hormone secreted by the thyroid gland, regulating systemic metabolism.",
                "causes_low": ["Hypothyroidism", "Severe illness", "Certain medications", "Pituitary disorders"],
                "causes_high": ["Hyperthyroidism", "Graves' disease", "Thyroiditis", "Over-replacement of thyroid medication"],
                "symptoms_low": ["Fatigue", "Cold intolerance", "Weight gain", "Muscle weakness"],
                "symptoms_high": ["Tremors", "Palpitations", "Weight loss", "Nervousness"],
                "conditions_low": ["A lower Free T4 combined with an elevated TSH can indicate underactive thyroid function (hypothyroidism)."],
                "conditions_high": ["An elevated Free T4 combined with a suppressed TSH can indicate overactive thyroid function (hyperthyroidism)."]
            },
            "free t3": {
                "measures": "Free T3 (Free Triiodothyronine) is the most metabolically active thyroid hormone, regulating heart rate, digestion, and temperature.",
                "causes_low": ["Non-thyroidal illness syndrome", "Severe malnutrition", "Hypothyroidism"],
                "causes_high": ["T3 thyrotoxicosis", "Hyperthyroidism"],
                "symptoms_low": ["Fatigue", "Slowed metabolism", "Cold sensitivity"],
                "symptoms_high": ["Rapid heartbeat", "Weight loss", "Sweating"],
                "conditions_low": ["May be lowered during acute non-thyroidal illness."],
                "conditions_high": ["Evaluates thyrotoxicosis when Free T4 is normal."]
            },
            "glucose": {
                "measures": "Fasting blood glucose measures the concentration of circulating sugar, reflecting metabolic energy utilization and insulin regulation.",
                "causes_low": ["Prolonged fasting", "Excess insulin or diabetic medication", "Strenuous exertion"],
                "causes_high": ["Insulin resistance", "Impaired fasting glucose", "Diabetes mellitus", "Acute physical stress"],
                "symptoms_low": ["Shakiness", "Sweating", "Dizziness", "Confusion"],
                "symptoms_high": ["Increased thirst (polydipsia)", "Frequent urination (polyuria)", "Fatigue", "Blurred vision"],
                "conditions_low": ["Seen in hypoglycemia states."],
                "conditions_high": ["Can be seen in prediabetes or diabetes; requires fasting confirmation and HbA1c review."]
            },
            "creatinine": {
                "measures": "Serum creatinine is a waste product generated by muscle activity, filtered out of the blood entirely by healthy kidneys.",
                "causes_low": ["Low muscle mass", "Severe malnutrition", "Certain liver diseases"],
                "causes_high": ["Dehydration", "Reduced kidney filtration", "Certain medications", "High dietary protein or intense exercise"],
                "symptoms_low": ["Usually none"],
                "symptoms_high": ["Decreased urination", "Fluid retention (swelling in legs/ankles)", "Fatigue", "Nausea"],
                "conditions_low": ["Typically indicates low muscle bulk."],
                "conditions_high": ["Used to estimate Glomerular Filtration Rate (eGFR) and evaluate renal function."]
            }
        }

        test_explanations = []
        abnormal = []
        normal = []

        for r in results:
            t_name = r.get("test_name", "Test")
            val = str(r.get("value", ""))
            unit = r.get("unit", "")
            ref_range = r.get("reference_range")
            ref_source = r.get("reference_range_source", "report")
            status = str(r.get("status", "Unknown")).capitalize()
            severity = str(r.get("severity", "Unknown")).capitalize()

            # Ensure valid severity
            if status == "Normal":
                severity = "Low"
            elif severity not in ["Low", "Moderate", "High"]:
                severity = "Moderate" if status in ["Low", "High"] else "Unknown"

            # Match biomarker knowledge
            t_lower = t_name.lower()
            matched_k = None
            for k, info in BIOMARKER_KNOWLEDGE.items():
                if k in t_lower:
                    matched_k = info
                    break

            what_it_measures = matched_k["measures"] if matched_k else f"{t_name} is a key biomarker measured in clinical laboratory evaluation."

            # Case A vs Case B explanation wording
            ref_context_note = ""
            if ref_source == "medical_knowledge":
                ref_context_note = " The uploaded report did not provide a laboratory reference range. The displayed range is general medical context and may vary by laboratory and individual circumstances."

            if status == "Low":
                abnormal.append(r)
                causes = matched_k.get("causes_low", ["Nutritional deficiency", "Underlying medical causes"]) if matched_k else ["Nutritional factors", "Underlying medical causes"]
                symptoms = matched_k.get("symptoms_low", ["Some people may experience fatigue or weakness."]) if matched_k else ["Some people with this result may experience fatigue or general malaise."]
                conditions = matched_k.get("conditions_low", ["Further clinical evaluation is needed to determine the cause."]) if matched_k else ["Further clinical evaluation is needed."]
                interp = (
                    f"Your {t_name} level is {val} {unit}, which is below the reference interval of {ref_range} {unit}.{ref_context_note} "
                    f"{what_it_measures} A lower observed value can have several possible causes and should be evaluated by a healthcare professional."
                )
                guidance = "Discuss this result with your healthcare professional, particularly if you have symptoms such as fatigue or weakness. Do not alter any prescribed medications."

            elif status == "High":
                abnormal.append(r)
                causes = matched_k.get("causes_high", ["Acute inflammation", "Metabolic variation", "Physiological stress"]) if matched_k else ["Inflammatory or metabolic variations"]
                symptoms = matched_k.get("symptoms_high", ["Some people may notice physical stress symptoms or fatigue."]) if matched_k else ["Some people may notice physical stress symptoms."]
                conditions = matched_k.get("conditions_high", ["Further clinical evaluation is needed to determine the cause."]) if matched_k else ["Further clinical evaluation is needed."]
                interp = (
                    f"Your {t_name} level is {val} {unit}, which is above the reference range of {ref_range} {unit}.{ref_context_note} "
                    f"{what_it_measures} An elevated reading can occur in response to multiple clinical factors and warrants evaluation by your physician."
                )
                guidance = "Share this elevated reading with your doctor for clinical correlation. Maintain good hydration and monitor for any accompanying symptoms."

            elif status == "Normal":
                normal.append(r)
                causes = ["Within standard physiological baseline"]
                symptoms = ["Typically asymptomatic / standard baseline"]
                conditions = ["Consistent with healthy baseline organ function"]
                interp = (
                    f"Your {t_name} level is {val} {unit}, which falls within the reference range of {ref_range} {unit}.{ref_context_note} "
                    f"{what_it_measures} On its own, this result indicates an expected physiological concentration for this parameter."
                )
                guidance = "Continue maintaining healthy daily habits, balanced nutrition, and regular preventive checkups."

            else:
                status = "Unknown"
                severity = "Unknown"
                causes = ["Unclear reference boundary"]
                symptoms = ["Consult physician"]
                conditions = ["Clinical evaluation needed"]
                interp = (
                    f"Your {t_name} level is recorded at {val} {unit}. Neither the report nor general medical sources provided a definitive reference range. "
                    f"{what_it_measures} Discuss this result with your doctor to interpret it within the testing laboratory's methodology."
                )
                guidance = "Discuss this result with your physician."

            test_explanations.append({
                "test_name": t_name,
                "value": val,
                "unit": unit,
                "reference_range": ref_range,
                "reference_range_source": ref_source,
                "status": status,
                "severity": severity,
                "what_it_measures": what_it_measures,
                "interpretation": interp,
                "explanation": interp,  # Backward compatibility
                "possible_causes": causes[:4],
                "possible_symptoms": symptoms[:4],
                "possible_condition_associations": conditions[:2],
                "guidance": guidance
            })

        # -------------------------------------------------------------
        # CROSS-TEST PATTERN ANALYSIS (Section 9)
        # -------------------------------------------------------------
        tsh_test = next((t for t in test_explanations if "tsh" in t["test_name"].lower()), None)
        ft4_test = next((t for t in test_explanations if "free t4" in t["test_name"].lower()), None)
        hb_test = next((t for t in test_explanations if "hemoglobin" in t["test_name"].lower()), None)
        mcv_test = next((t for t in test_explanations if "mcv" in t["test_name"].lower()), None)

        cross_test_findings = []
        # Pattern 1: Elevated TSH + Low Free T4 (Underactive thyroid pattern)
        if tsh_test and ft4_test and tsh_test["status"] == "High" and ft4_test["status"] == "Low":
            pattern_msg = (
                f"Cross-Test Pattern: An elevated TSH ({tsh_test['value']} {tsh_test['unit']}) combined with a lower Free T4 "
                f"({ft4_test['value']} {ft4_test['unit']}) can be seen in an underactive thyroid pattern, including hypothyroidism, "
                "but laboratory results alone do not establish a diagnosis. Clinical evaluation is required."
            )
            cross_test_findings.append(pattern_msg)

        # Pattern 2: Low Hemoglobin + Normal MCV (Normocytic anemia pattern)
        if hb_test and mcv_test and hb_test["status"] == "Low" and mcv_test["status"] == "Normal":
            pattern_msg = (
                f"Cross-Test Pattern: A lower hemoglobin ({hb_test['value']} {hb_test['unit']}) accompanied by a normal MCV "
                f"({mcv_test['value']} {mcv_test['unit']}) represents a normocytic pattern, which can sometimes be seen in acute blood loss, "
                "early nutritional variation, or anemia of chronic disease. Further clinical correlation is appropriate."
            )
            cross_test_findings.append(pattern_msg)

        # Construct overall summary
        if abnormal:
            abnormal_parts = [f"{a.get('test_name')} ({a.get('value')} {a.get('unit')} — {a.get('status')})" for a in abnormal]
            abnormal_str = ", ".join(abnormal_parts)
            summary = (
                f"The report contains {len(results)} laboratory test results. "
                f"{len(abnormal)} parameter(s) ({abnormal_str}) were found outside expected reference intervals, "
                f"while {len(normal)} parameter(s) fall within standard ranges. "
            )
            if cross_test_findings:
                summary += " " + " ".join(cross_test_findings) + " "
            summary += "The out-of-range results may warrant discussion with a healthcare professional, especially if symptoms are present."
        else:
            summary = (
                f"The report contains {len(results)} laboratory test results. All identified parameters fall within their reference intervals, "
                "suggesting baseline physiological stability for the tested markers."
            )

        # Important findings
        important_findings = []
        for cf in cross_test_findings:
            important_findings.append(cf)

        for a in abnormal:
            st = a.get("status", "Abnormal")
            src_tag = " (General medical reference)" if a.get("reference_range_source") == "medical_knowledge" else ""
            important_findings.append(
                f"{a.get('test_name')} is recorded at {a.get('value')} {a.get('unit')} (Status: {st}, Range: {a.get('reference_range')} {a.get('unit')}{src_tag})."
            )

        if not important_findings:
            important_findings.append("All identified laboratory biomarkers appear within their stated reference intervals.")

        # General guidance
        general_guidance = [
            "Keep a copy of this report to share with your healthcare provider at your next consultation.",
            "Maintain consistent daily hydration and balanced nutrition.",
            "If experiencing symptoms such as fatigue, weakness, or unexplained changes, share them with your physician.",
            "Do not start, stop, or adjust prescription medications or supplements without consulting your doctor."
        ]

        # Medical attention recommendation
        if abnormal:
            medical_attention = (
                f"Schedule a consultation with your general physician or specialist to review the {len(abnormal)} flagged finding(s) "
                f"({', '.join([a.get('test_name') for a in abnormal[:3]])}). Seek prompt medical evaluation if you experience severe weakness, shortness of breath, unexplained bleeding, or chest discomfort."
            )
        else:
            medical_attention = (
                "Review these results with your healthcare provider during your next routine wellness checkup."
            )

        disclaimer = (
            "This information is provided for general educational purposes only and is not a medical diagnosis. "
            "Please consult a qualified healthcare professional for diagnosis and treatment."
        )

        from app.services.report_parser import report_parser
        overall_assessment = report_parser.generate_overall_assessment(results)

        return {
            "overall_assessment": overall_assessment,
            "overall_summary": summary,
            "test_explanations": test_explanations,
            "important_findings": important_findings,
            "general_guidance": general_guidance,
            "medical_attention_recommendation": medical_attention,
            "medical_attention": medical_attention,  # Backward compatibility
            "disclaimer": disclaimer
        }

ai_service = AIService()

