import logging
from typing import Any, Dict, Optional, List
import uuid
from datetime import datetime, timezone
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import get_settings

logger = logging.getLogger("healthsync.database")
settings = get_settings()

class MockAsyncCursor:
    """Mock async cursor to replicate Motor's to_list() and iteration."""
    def __init__(self, items: List[Dict[str, Any]]):
        self.items = items

    async def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        if length is not None:
            return self.items[:length]
        return self.items

    def sort(self, key_or_list, direction=None):
        if isinstance(key_or_list, str):
            reverse = direction == -1
            self.items.sort(key=lambda x: x.get(key_or_list, ""), reverse=reverse)
        return self

    def limit(self, limit_num: int):
        self.items = self.items[:limit_num]
        return self

    def __aiter__(self):
        self._iter = iter(self.items)
        return self

    async def __anext__(self):
        try:
            return next(self._iter)
        except StopIteration:
            raise StopAsyncIteration

class MockAsyncCollection:
    """In-memory mock collection for development when MongoDB is not running."""
    def __init__(self, name: str):
        self.name = name
        self.documents: Dict[str, Dict[str, Any]] = {}

    async def insert_one(self, document: Dict[str, Any]):
        doc = dict(document)
        if "_id" not in doc:
            doc["_id"] = str(uuid.uuid4())
        doc_id = str(doc["_id"])
        self.documents[doc_id] = doc
        
        class InsertResult:
            inserted_id = doc["_id"]
        return InsertResult()

    def _matches_filter(self, doc: Dict[str, Any], filter_dict: Dict[str, Any]) -> bool:
        if "$or" in filter_dict:
            sub_filters = filter_dict["$or"]
            if not any(self._matches_filter(doc, sf) for sf in sub_filters):
                return False

        if "$and" in filter_dict:
            sub_filters = filter_dict["$and"]
            if not all(self._matches_filter(doc, sf) for sf in sub_filters):
                return False

        for k, v in filter_dict.items():
            if k in ["$or", "$and"]:
                continue
            if k == "_id":
                if isinstance(v, dict) and "$ne" in v:
                    if str(doc.get("_id")) == str(v["$ne"]):
                        return False
                elif str(doc.get("_id")) != str(v):
                    return False
            elif isinstance(v, dict):
                if "$in" in v:
                    if doc.get(k) not in v["$in"]:
                        return False
                elif "$regex" in v:
                    val = str(doc.get(k, "")).lower()
                    reg = str(v["$regex"]).lower()
                    if reg not in val:
                        return False
                elif "$ne" in v:
                    if doc.get(k) == v["$ne"]:
                        return False
            elif doc.get(k) != v:
                return False
        return True

    async def find_one(self, filter_dict: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for doc in self.documents.values():
            if self._matches_filter(doc, filter_dict):
                return dict(doc)
        return None

    def find(self, filter_dict: Optional[Dict[str, Any]] = None) -> MockAsyncCursor:
        filter_dict = filter_dict or {}
        matches = [dict(doc) for doc in self.documents.values() if self._matches_filter(doc, filter_dict)]
        return MockAsyncCursor(matches)

    async def update_one(self, filter_dict: Dict[str, Any], update_dict: Dict[str, Any]):
        target = await self.find_one(filter_dict)
        if not target:
            class UpdateResult:
                matched_count = 0
                modified_count = 0
            return UpdateResult()

        target_id = str(target["_id"])
        if "$set" in update_dict:
            for k, v in update_dict["$set"].items():
                self.documents[target_id][k] = v
        class UpdateResult:
            matched_count = 1
            modified_count = 1
        return UpdateResult()

    async def update_many(self, filter_dict: Dict[str, Any], update_dict: Dict[str, Any]):
        matches = [doc for doc in self.documents.values() if self._matches_filter(doc, filter_dict)]
        count = 0
        if "$set" in update_dict:
            for doc in matches:
                doc_id = str(doc.get("_id"))
                if doc_id in self.documents:
                    for k, v in update_dict["$set"].items():
                        self.documents[doc_id][k] = v
                    count += 1
        class UpdateManyResult:
            matched_count = len(matches)
            modified_count = count
        return UpdateManyResult()

    async def delete_one(self, filter_dict: Dict[str, Any]):
        target = await self.find_one(filter_dict)
        if target:
            target_id = str(target["_id"])
            if target_id in self.documents:
                del self.documents[target_id]
                class DeleteResult:
                    deleted_count = 1
                return DeleteResult()
        class DeleteResult:
            deleted_count = 0
        return DeleteResult()

    async def delete_many(self, filter_dict: Dict[str, Any]):
        matches = [doc for doc in self.documents.values() if self._matches_filter(doc, filter_dict)]
        count = 0
        for doc in matches:
            doc_id = str(doc.get("_id"))
            if doc_id in self.documents:
                del self.documents[doc_id]
                count += 1
        class DeleteManyResult:
            deleted_count = count
        return DeleteManyResult()

    async def create_index(self, keys, **kwargs):
        """Mock create_index for compatibility with Motor collections."""
        return str(keys)

    async def count_documents(self, filter_dict: Optional[Dict[str, Any]] = None) -> int:
        cursor = self.find(filter_dict)
        docs = await cursor.to_list()
        return len(docs)

class MockDatabase:
    """Mock database instance holding in-memory collections."""
    def __init__(self):
        self.collections: Dict[str, MockAsyncCollection] = {}

    def __getitem__(self, name: str) -> MockAsyncCollection:
        if name not in self.collections:
            self.collections[name] = MockAsyncCollection(name)
        return self.collections[name]

    def get_collection(self, name: str) -> MockAsyncCollection:
        return self[name]

SAMPLE_DOCTORS = [
    # Bengaluru Doctors
    {
        "_id": "doc-blr-01",
        "name": "Dr. Vikram Rao, MD, DM",
        "specialization": "Cardiologist",
        "hospital": "Apollo Hospitals Bannerghatta",
        "hospital_id": "hosp-blr-02",
        "location": "Bengaluru",
        "address": "154/11 Opp IIMB, Bannerghatta Road, Bengaluru",
        "experience": 16,
        "consultation_fee": 800,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "09:00 AM - 01:00 PM",
        "contact": "+91 80 2630 4051",
        "rating": 4.9,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.8943,
        "longitude": 77.5985,
        "about": "Senior Interventional Cardiologist specializing in preventive cardiology, coronary angioplasty, and heart failure management.",
        "education": "MBBS, MD (Medicine), DM (Cardiology) - AIIMS"
    },
    {
        "_id": "doc-blr-02",
        "name": "Dr. Priya Sharma, MBBS, MD",
        "specialization": "General Physician",
        "hospital": "Manipal Hospital Old Airport Road",
        "hospital_id": "hosp-blr-01",
        "location": "Bengaluru",
        "address": "98 HAL Old Airport Road, Kodihalli, Bengaluru",
        "experience": 12,
        "consultation_fee": 600,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "available_time": "10:00 AM - 03:00 PM",
        "contact": "+91 80 2502 4445",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.9582,
        "longitude": 77.6485,
        "about": "Experienced internal medicine specialist focusing on metabolic disorders, hypertension, diabetes care, and seasonal infections.",
        "education": "MBBS, MD (Internal Medicine) - BMCRI"
    },
    {
        "_id": "doc-blr-03",
        "name": "Dr. Rajesh Kulkarni, MD",
        "specialization": "Dermatologist",
        "hospital": "Fortis Hospital Cunningham Road",
        "hospital_id": "hosp-blr-03",
        "location": "Bengaluru",
        "address": "14 Cunningham Road, Vasanth Nagar, Bengaluru",
        "experience": 9,
        "consultation_fee": 750,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "11:00 AM - 04:00 PM",
        "contact": "+91 80 4199 4446",
        "rating": 4.7,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.9880,
        "longitude": 77.5970,
        "about": "Clinical and aesthetic dermatologist offering personalized treatments for eczema, psoriasis, acne, and hair disorders.",
        "education": "MBBS, MD (Dermatology, Venereology & Leprosy)"
    },
    {
        "_id": "doc-blr-04",
        "name": "Dr. Sneha Hegde, MCh",
        "specialization": "Neurologist",
        "hospital": "Narayana Institute of Cardiac Sciences",
        "hospital_id": "hosp-blr-04",
        "location": "Bengaluru",
        "address": "258/A Bommasandra Industrial Area, Anekal Taluk, Bengaluru",
        "experience": 18,
        "consultation_fee": 1000,
        "available_days": ["Monday", "Thursday"],
        "available_time": "02:00 PM - 06:00 PM",
        "contact": "+91 80 7122 2223",
        "rating": 4.9,
        "consultation_type": "In-person",
        "latitude": 12.8123,
        "longitude": 77.6946,
        "about": "Expert in neurological disorders, stroke rehabilitation, epilepsy management, and neuromuscular care.",
        "education": "MBBS, MD, DM (Neurology) - NIMHANS"
    },
    {
        "_id": "doc-blr-05",
        "name": "Dr. Anish Menon, MS, DNB",
        "specialization": "Orthopedic",
        "hospital": "Manipal Hospital Old Airport Road",
        "hospital_id": "hosp-blr-01",
        "location": "Bengaluru",
        "address": "98 HAL Old Airport Road, Kodihalli, Bengaluru",
        "experience": 14,
        "consultation_fee": 850,
        "available_days": ["Monday", "Wednesday", "Saturday"],
        "available_time": "09:00 AM - 01:00 PM",
        "contact": "+91 80 2502 4447",
        "rating": 4.9,
        "consultation_type": "In-person",
        "latitude": 12.9582,
        "longitude": 77.6485,
        "about": "Orthopedic and joint replacement surgeon specializing in arthroscopy, sports injuries, and robotic knee replacement.",
        "education": "MBBS, MS (Orthopedics), Fellowship in Joint Replacement (UK)"
    },
    {
        "_id": "doc-blr-06",
        "name": "Dr. Kavitha Reddy, MD, DCH",
        "specialization": "Pediatrician",
        "hospital": "Fortis Hospital Cunningham Road",
        "hospital_id": "hosp-blr-03",
        "location": "Bengaluru",
        "address": "14 Cunningham Road, Vasanth Nagar, Bengaluru",
        "experience": 11,
        "consultation_fee": 650,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Friday"],
        "available_time": "09:30 AM - 02:00 PM",
        "contact": "+91 80 4199 4448",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.9880,
        "longitude": 77.5970,
        "about": "Compassionate pediatrician with expertise in child development, immunizations, and pediatric acute care.",
        "education": "MBBS, MD (Pediatrics) - Manipal Academy"
    },
    {
        "_id": "doc-blr-07",
        "name": "Dr. Meera Nambiar, MS, DGO",
        "specialization": "Gynecologist",
        "hospital": "Apollo Hospitals Bannerghatta",
        "hospital_id": "hosp-blr-02",
        "location": "Bengaluru",
        "address": "154/11 Opp IIMB, Bannerghatta Road, Bengaluru",
        "experience": 15,
        "consultation_fee": 900,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "10:00 AM - 02:30 PM",
        "contact": "+91 80 2630 4052",
        "rating": 4.9,
        "consultation_type": "In-person",
        "latitude": 12.8943,
        "longitude": 77.5985,
        "about": "Obstetrician and gynecologist specializing in high-risk pregnancies, laparoscopic surgery, and reproductive health.",
        "education": "MBBS, MS (OBG), Fellowship in Minimal Access Surgery"
    },
    {
        "_id": "doc-blr-08",
        "name": "Dr. Arjun Deshmukh, MS",
        "specialization": "ENT Specialist",
        "hospital": "Manipal Hospital Old Airport Road",
        "hospital_id": "hosp-blr-01",
        "location": "Bengaluru",
        "address": "98 HAL Old Airport Road, Kodihalli, Bengaluru",
        "experience": 10,
        "consultation_fee": 700,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "03:00 PM - 07:00 PM",
        "contact": "+91 80 2502 4449",
        "rating": 4.7,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.9582,
        "longitude": 77.6485,
        "about": "Ear, Nose, and Throat surgeon with special focus on endoscopic sinus surgery, vertigo, and snoring solutions.",
        "education": "MBBS, MS (ENT) - KMC Manipal"
    },
    {
        "_id": "doc-blr-09",
        "name": "Dr. Deepa Sundaram, MS",
        "specialization": "Ophthalmologist",
        "hospital": "Fortis Hospital Cunningham Road",
        "hospital_id": "hosp-blr-03",
        "location": "Bengaluru",
        "address": "14 Cunningham Road, Vasanth Nagar, Bengaluru",
        "experience": 13,
        "consultation_fee": 650,
        "available_days": ["Tuesday", "Thursday", "Friday"],
        "available_time": "10:00 AM - 02:00 PM",
        "contact": "+91 80 4199 4450",
        "rating": 4.8,
        "consultation_type": "In-person",
        "latitude": 12.9880,
        "longitude": 77.5970,
        "about": "Comprehensive eye specialist and refractive surgeon with experience in laser vision correction, cataract, and glaucoma.",
        "education": "MBBS, MS (Ophthalmology)"
    },
    {
        "_id": "doc-blr-10",
        "name": "Dr. Harish Prasad, MD",
        "specialization": "Pulmonologist",
        "hospital": "Apollo Hospitals Bannerghatta",
        "hospital_id": "hosp-blr-02",
        "location": "Bengaluru",
        "address": "154/11 Opp IIMB, Bannerghatta Road, Bengaluru",
        "experience": 14,
        "consultation_fee": 800,
        "available_days": ["Monday", "Thursday", "Saturday"],
        "available_time": "11:00 AM - 03:30 PM",
        "contact": "+91 80 2630 4053",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.8943,
        "longitude": 77.5985,
        "about": "Consultant pulmonologist providing care for asthma, COPD, interstitial lung diseases, and sleep apnea.",
        "education": "MBBS, MD (Pulmonary Medicine)"
    },

    # Shivamogga Doctors
    {
        "_id": "doc-smg-01",
        "name": "Dr. Manjunath Swamy, MD",
        "specialization": "General Physician",
        "hospital": "McGANN Teaching District Hospital",
        "hospital_id": "hosp-smg-01",
        "location": "Shivamogga",
        "address": "Sagar Road, Jail Circle, Shivamogga",
        "experience": 15,
        "consultation_fee": 400,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        "available_time": "09:00 AM - 02:00 PM",
        "contact": "+91 8182 229934",
        "rating": 4.7,
        "consultation_type": "In-person",
        "latitude": 13.9318,
        "longitude": 75.5672,
        "about": "Senior physician serving Shivamogga with expertise in tropical medicine, lifestyle diseases, and family health.",
        "education": "MBBS, MD (General Medicine) - SIMS"
    },
    {
        "_id": "doc-smg-02",
        "name": "Dr. Sandeep Naik, DM",
        "specialization": "Cardiologist",
        "hospital": "Sahyadri Narayana Multispeciality Hospital",
        "hospital_id": "hosp-smg-02",
        "location": "Shivamogga",
        "address": "Harakeri, NT Road, Shivamogga",
        "experience": 13,
        "consultation_fee": 700,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "10:00 AM - 03:00 PM",
        "contact": "+91 8182 674001",
        "rating": 4.9,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 13.9168,
        "longitude": 75.5925,
        "about": "Renowned interventional cardiologist with extensive expertise in cardiac imaging, angioplasty, and pacemaker implantations.",
        "education": "MBBS, MD, DM (Cardiology) - Sri Jayadeva Institute"
    },
    {
        "_id": "doc-smg-03",
        "name": "Dr. Shilpa Gowda, DDVL",
        "specialization": "Dermatologist",
        "hospital": "Maxcure Specialty Clinic & Hospital",
        "hospital_id": "hosp-smg-04",
        "location": "Shivamogga",
        "address": "Durgigudi Main Road, Shivamogga",
        "experience": 8,
        "consultation_fee": 500,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "10:30 AM - 02:30 PM",
        "contact": "+91 8182 278101",
        "rating": 4.7,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 13.9340,
        "longitude": 75.5710,
        "about": "Specialist in skin care, chronic dermatoses, fungal infections, and pediatric dermatology.",
        "education": "MBBS, DDVL (Dermatology)"
    },
    {
        "_id": "doc-smg-04",
        "name": "Dr. Ashok Shettar, MS",
        "specialization": "Orthopedic",
        "hospital": "Nanjappa Hospital & Research Center",
        "hospital_id": "hosp-smg-03",
        "location": "Shivamogga",
        "address": "Kuvempu Road, Shivamogga",
        "experience": 17,
        "consultation_fee": 600,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "available_time": "09:00 AM - 01:00 PM",
        "contact": "+91 8182 222395",
        "rating": 4.8,
        "consultation_type": "In-person",
        "latitude": 13.9355,
        "longitude": 75.5788,
        "about": "Trauma and spine orthopedic consultant with high patient satisfaction in fracture fixation and arthritis therapy.",
        "education": "MBBS, MS (Orthopedics) - JJMMC"
    },
    {
        "_id": "doc-smg-05",
        "name": "Dr. Sunitha Murthy, DNB",
        "specialization": "Pediatrician",
        "hospital": "McGANN Teaching District Hospital",
        "hospital_id": "hosp-smg-01",
        "location": "Shivamogga",
        "address": "Sagar Road, Jail Circle, Shivamogga",
        "experience": 10,
        "consultation_fee": 450,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        "available_time": "09:30 AM - 01:30 PM",
        "contact": "+91 8182 229935",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 13.9318,
        "longitude": 75.5672,
        "about": "Caring child specialist dedicated to neonatal care, infant nutrition, and childhood infectious illnesses.",
        "education": "MBBS, DNB (Pediatrics)"
    },
    {
        "_id": "doc-smg-06",
        "name": "Dr. Poornima Bhat, MS",
        "specialization": "Gynecologist",
        "hospital": "Maxcure Specialty Clinic & Hospital",
        "hospital_id": "hosp-smg-04",
        "location": "Shivamogga",
        "address": "Durgigudi Main Road, Shivamogga",
        "experience": 12,
        "consultation_fee": 550,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "11:00 AM - 04:00 PM",
        "contact": "+91 8182 278102",
        "rating": 4.8,
        "consultation_type": "In-person",
        "latitude": 13.9340,
        "longitude": 75.5710,
        "about": "Obstetrics & gynecology consultant specializing in painless deliveries, PCOS, and women's preventive wellness.",
        "education": "MBBS, MS (OBG) - KIMS"
    },
    {
        "_id": "doc-smg-07",
        "name": "Dr. Vinay Kumar, MS",
        "specialization": "ENT Specialist",
        "hospital": "Nanjappa Hospital & Research Center",
        "hospital_id": "hosp-smg-03",
        "location": "Shivamogga",
        "address": "Kuvempu Road, Shivamogga",
        "experience": 11,
        "consultation_fee": 500,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "02:00 PM - 06:00 PM",
        "contact": "+91 8182 222396",
        "rating": 4.6,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 13.9355,
        "longitude": 75.5788,
        "about": "Otorhinolaryngology specialist skilled in hearing loss diagnostics, micro-ear surgeries, and sinus treatment.",
        "education": "MBBS, MS (ENT)"
    },
    {
        "_id": "doc-smg-08",
        "name": "Dr. Raghavendra Kamath, DM",
        "specialization": "Neurologist",
        "hospital": "Sahyadri Narayana Multispeciality Hospital",
        "hospital_id": "hosp-smg-02",
        "location": "Shivamogga",
        "address": "Harakeri, NT Road, Shivamogga",
        "experience": 14,
        "consultation_fee": 750,
        "available_days": ["Monday", "Thursday"],
        "available_time": "10:00 AM - 02:00 PM",
        "contact": "+91 8182 674002",
        "rating": 4.9,
        "consultation_type": "In-person",
        "latitude": 13.9168,
        "longitude": 75.5925,
        "about": "Clinical neurologist specializing in Parkinson's, headaches, neurological emergencies, and peripheral neuropathies.",
        "education": "MBBS, MD, DM (Neurology)"
    },

    # Mysuru Doctors
    {
        "_id": "doc-mys-01",
        "name": "Dr. Chethan Urs, DM",
        "specialization": "Cardiologist",
        "hospital": "Apollo BGS Hospitals Mysuru",
        "hospital_id": "hosp-mys-01",
        "location": "Mysuru",
        "address": "Adichunchanagiri Road, Kuvempunagar, Mysuru",
        "experience": 16,
        "consultation_fee": 750,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "09:30 AM - 01:30 PM",
        "contact": "+91 821 256 8889",
        "rating": 4.9,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.2922,
        "longitude": 76.6273,
        "about": "Senior consultant cardiologist with high success rate in primary angioplasty, heart failure, and preventive cardiology.",
        "education": "MBBS, MD, DM (Cardiology) - MMCRI"
    },
    {
        "_id": "doc-mys-02",
        "name": "Dr. Ananya Shastri, MBBS, MD",
        "specialization": "General Physician",
        "hospital": "Manipal Hospital Mysuru",
        "hospital_id": "hosp-mys-02",
        "location": "Mysuru",
        "address": "Bangalore-Mysore Ring Road Junction, Bannimantap, Mysuru",
        "experience": 11,
        "consultation_fee": 500,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "available_time": "10:00 AM - 03:00 PM",
        "contact": "+91 821 398 2223",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.3550,
        "longitude": 76.6450,
        "about": "Consultant internal medicine physician focusing on comprehensive adult healthcare, metabolic syndrome, and geriatric care.",
        "education": "MBBS, MD (Medicine) - JSS Medical College"
    },
    {
        "_id": "doc-mys-03",
        "name": "Dr. Divya Jagadish, MD",
        "specialization": "Dermatologist",
        "hospital": "JSS Multi-Speciality Hospital",
        "hospital_id": "hosp-mys-03",
        "location": "Mysuru",
        "address": "MG Road, Agrahara, Mysuru",
        "experience": 9,
        "consultation_fee": 550,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "11:00 AM - 03:00 PM",
        "contact": "+91 821 233 5556",
        "rating": 4.7,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.2974,
        "longitude": 76.6558,
        "about": "Specialist in dermatopathology, vitiligo, hair fall treatments, and clinical dermatology.",
        "education": "MBBS, MD (Dermatology) - JSS AHER"
    },
    {
        "_id": "doc-mys-04",
        "name": "Dr. Pradeep Channappa, MS",
        "specialization": "Orthopedic",
        "hospital": "Apollo BGS Hospitals Mysuru",
        "hospital_id": "hosp-mys-01",
        "location": "Mysuru",
        "address": "Adichunchanagiri Road, Kuvempunagar, Mysuru",
        "experience": 15,
        "consultation_fee": 700,
        "available_days": ["Monday", "Wednesday", "Saturday"],
        "available_time": "09:00 AM - 01:00 PM",
        "contact": "+91 821 256 8890",
        "rating": 4.9,
        "consultation_type": "In-person",
        "latitude": 12.2922,
        "longitude": 76.6273,
        "about": "Expert in joint replacement surgery, complex trauma reconstructions, and arthroscopic ligament repairs.",
        "education": "MBBS, MS (Orthopedics), MCh (Ortho)"
    },
    {
        "_id": "doc-mys-05",
        "name": "Dr. Shwetha Iyengar, MD",
        "specialization": "Pediatrician",
        "hospital": "Manipal Hospital Mysuru",
        "hospital_id": "hosp-mys-02",
        "location": "Mysuru",
        "address": "Bangalore-Mysore Ring Road Junction, Bannimantap, Mysuru",
        "experience": 10,
        "consultation_fee": 500,
        "available_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        "available_time": "09:00 AM - 01:30 PM",
        "contact": "+91 821 398 2224",
        "rating": 4.8,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.3550,
        "longitude": 76.6450,
        "about": "Dedicated pediatrician providing growth monitoring, developmental assessments, and childhood illness management.",
        "education": "MBBS, MD (Pediatrics) - Rajiv Gandhi University"
    },
    {
        "_id": "doc-mys-06",
        "name": "Dr. Nandini Ramegowda, MS",
        "specialization": "Gynecologist",
        "hospital": "JSS Multi-Speciality Hospital",
        "hospital_id": "hosp-mys-03",
        "location": "Mysuru",
        "address": "MG Road, Agrahara, Mysuru",
        "experience": 14,
        "consultation_fee": 600,
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time": "10:30 AM - 03:00 PM",
        "contact": "+91 821 233 5557",
        "rating": 4.8,
        "consultation_type": "In-person",
        "latitude": 12.2974,
        "longitude": 76.6558,
        "about": "Specialist in normal and high-risk deliveries, fibroid treatments, and menopausal health counseling.",
        "education": "MBBS, MS (OBG)"
    },
    {
        "_id": "doc-mys-07",
        "name": "Dr. Girish Babu, MS",
        "specialization": "ENT Specialist",
        "hospital": "Cauvery Heart & Multi-Care Hospital",
        "hospital_id": "hosp-mys-04",
        "location": "Mysuru",
        "address": "Siddhartha Layout, Alanahalli Ring Road, Mysuru",
        "experience": 12,
        "consultation_fee": 550,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time": "02:00 PM - 06:00 PM",
        "contact": "+91 821 247 7778",
        "rating": 4.7,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.3020,
        "longitude": 76.6850,
        "about": "Experienced ENT surgeon offering microscopic ear surgery, allergy management, and tonsillectomy.",
        "education": "MBBS, MS (ENT)"
    },
    {
        "_id": "doc-mys-08",
        "name": "Dr. Maheshwarappa H.K., DM",
        "specialization": "Neurologist",
        "hospital": "Apollo BGS Hospitals Mysuru",
        "hospital_id": "hosp-mys-01",
        "location": "Mysuru",
        "address": "Adichunchanagiri Road, Kuvempunagar, Mysuru",
        "experience": 18,
        "consultation_fee": 850,
        "available_days": ["Monday", "Thursday"],
        "available_time": "10:00 AM - 02:00 PM",
        "contact": "+91 821 256 8891",
        "rating": 4.9,
        "consultation_type": "Both (In-person & Virtual)",
        "latitude": 12.2922,
        "longitude": 76.6273,
        "about": "Senior neurologist with decades of clinical experience in dementia, neuromuscular diseases, stroke, and dizziness disorders.",
        "education": "MBBS, MD, DM (Neurology)"
    }
]

SAMPLE_HOSPITALS = [
    # Bengaluru Hospitals
    {
        "_id": "hosp-blr-01",
        "name": "Manipal Hospital Old Airport Road",
        "address": "98 HAL Old Airport Road, Kodihalli, Bengaluru",
        "location": "Bengaluru",
        "contact": "+91 80 2502 4444",
        "emergency_services": True,
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "Pediatrics", "General Medicine", "Emergency Care", "ENT Specialist"],
        "distance": "3.5 km",
        "rating": 4.8,
        "operating_hours": "24/7 Emergency & Multi-Specialty Care",
        "latitude": 12.9582,
        "longitude": 77.6485,
        "total_beds": 600,
        "website": "https://www.manipalhospitals.com"
    },
    {
        "_id": "hosp-blr-02",
        "name": "Apollo Hospitals Bannerghatta",
        "address": "154/11 Opp IIMB, Bannerghatta Road, Bengaluru",
        "location": "Bengaluru",
        "contact": "+91 80 2630 4050",
        "emergency_services": True,
        "specialties": ["Cardiology", "Oncology", "Orthopedics", "Neurology", "Gynecology", "Pulmonology"],
        "distance": "6.2 km",
        "rating": 4.9,
        "operating_hours": "24/7 Emergency & Level-1 Trauma",
        "latitude": 12.8943,
        "longitude": 77.5985,
        "total_beds": 500,
        "website": "https://bengaluru.apollohospitals.com"
    },
    {
        "_id": "hosp-blr-03",
        "name": "Fortis Hospital Cunningham Road",
        "address": "14 Cunningham Road, Vasanth Nagar, Bengaluru",
        "location": "Bengaluru",
        "contact": "+91 80 4199 4444",
        "emergency_services": True,
        "specialties": ["Cardiology", "General Physician", "Dermatology", "ENT Specialist", "Ophthalmology"],
        "distance": "1.8 km",
        "rating": 4.7,
        "operating_hours": "24/7 Emergency & Diagnostic Wing",
        "latitude": 12.9880,
        "longitude": 77.5970,
        "total_beds": 150,
        "website": "https://www.fortishealthcare.com"
    },
    {
        "_id": "hosp-blr-04",
        "name": "Narayana Institute of Cardiac Sciences",
        "address": "258/A Bommasandra Industrial Area, Anekal Taluk, Bengaluru",
        "location": "Bengaluru",
        "contact": "+91 80 7122 2222",
        "emergency_services": True,
        "specialties": ["Cardiology", "Neurology", "Pediatric Cardiology", "Vascular Surgery", "Critical Care"],
        "distance": "18.0 km",
        "rating": 4.9,
        "operating_hours": "24/7 Heart & Emergency Services",
        "latitude": 12.8123,
        "longitude": 77.6946,
        "total_beds": 1000,
        "website": "https://www.narayanahealth.org"
    },

    # Shivamogga Hospitals
    {
        "_id": "hosp-smg-01",
        "name": "McGANN Teaching District Hospital",
        "address": "Sagar Road, Jail Circle, Shivamogga",
        "location": "Shivamogga",
        "contact": "+91 8182 229933",
        "emergency_services": True,
        "specialties": ["General Medicine", "Pediatrics", "Orthopedics", "Gynecology", "Emergency Care"],
        "distance": "1.2 km",
        "rating": 4.5,
        "operating_hours": "24/7 Government Tertiary Care Hospital",
        "latitude": 13.9318,
        "longitude": 75.5672,
        "total_beds": 800,
        "website": "https://sims.karnataka.gov.in"
    },
    {
        "_id": "hosp-smg-02",
        "name": "Sahyadri Narayana Multispeciality Hospital",
        "address": "Harakeri, NT Road, Shivamogga",
        "location": "Shivamogga",
        "contact": "+91 8182 674000",
        "emergency_services": True,
        "specialties": ["Cardiology", "Neurology", "Nephrology", "General Surgery", "Orthopedics"],
        "distance": "4.5 km",
        "rating": 4.8,
        "operating_hours": "24/7 Emergency & Advanced ICU",
        "latitude": 13.9168,
        "longitude": 75.5925,
        "total_beds": 250,
        "website": "https://www.narayanahealth.org"
    },
    {
        "_id": "hosp-smg-03",
        "name": "Nanjappa Hospital & Research Center",
        "address": "Kuvempu Road, Shivamogga",
        "location": "Shivamogga",
        "contact": "+91 8182 222394",
        "emergency_services": True,
        "specialties": ["Cardiology", "Orthopedics", "Ophthalmology", "ENT Specialist", "Pediatrics"],
        "distance": "2.1 km",
        "rating": 4.7,
        "operating_hours": "24/7 Emergency & Critical Care",
        "latitude": 13.9355,
        "longitude": 75.5788,
        "total_beds": 200,
        "website": "https://nanjappahospital.com"
    },
    {
        "_id": "hosp-smg-04",
        "name": "Maxcure Specialty Clinic & Hospital",
        "address": "Durgigudi Main Road, Shivamogga",
        "location": "Shivamogga",
        "contact": "+91 8182 278100",
        "emergency_services": False,
        "specialties": ["Dermatology", "ENT Specialist", "General Physician", "Gynecology"],
        "distance": "0.8 km",
        "rating": 4.6,
        "operating_hours": "08:00 AM - 08:30 PM Mon-Sat",
        "latitude": 13.9340,
        "longitude": 75.5710,
        "total_beds": 50,
        "website": "https://maxcureclinic.in"
    },

    # Mysuru Hospitals
    {
        "_id": "hosp-mys-01",
        "name": "Apollo BGS Hospitals Mysuru",
        "address": "Adichunchanagiri Road, Kuvempunagar, Mysuru",
        "location": "Mysuru",
        "contact": "+91 821 256 8888",
        "emergency_services": True,
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "Oncology", "Emergency Care"],
        "distance": "3.8 km",
        "rating": 4.9,
        "operating_hours": "24/7 Emergency & Multi-Specialty Services",
        "latitude": 12.2922,
        "longitude": 76.6273,
        "total_beds": 300,
        "website": "https://mysore.apollohospitals.com"
    },
    {
        "_id": "hosp-mys-02",
        "name": "Manipal Hospital Mysuru",
        "address": "Bangalore-Mysore Ring Road Junction, Bannimantap, Mysuru",
        "location": "Mysuru",
        "contact": "+91 821 398 2222",
        "emergency_services": True,
        "specialties": ["General Medicine", "Pediatrics", "Gynecology", "Dermatology", "Pulmonology"],
        "distance": "5.0 km",
        "rating": 4.7,
        "operating_hours": "24/7 Emergency Services",
        "latitude": 12.3550,
        "longitude": 76.6450,
        "total_beds": 220,
        "website": "https://www.manipalhospitals.com/mysuru"
    },
    {
        "_id": "hosp-mys-03",
        "name": "JSS Multi-Speciality Hospital",
        "address": "MG Road, Agrahara, Mysuru",
        "location": "Mysuru",
        "contact": "+91 821 233 5555",
        "emergency_services": True,
        "specialties": ["General Medicine", "Cardiology", "ENT Specialist", "Dermatology", "Gynecology"],
        "distance": "2.2 km",
        "rating": 4.6,
        "operating_hours": "24/7 Tertiary Care Services",
        "latitude": 12.2974,
        "longitude": 76.6558,
        "total_beds": 1200,
        "website": "https://jsshospital.in"
    },
    {
        "_id": "hosp-mys-04",
        "name": "Cauvery Heart & Multi-Care Hospital",
        "address": "Siddhartha Layout, Alanahalli Ring Road, Mysuru",
        "location": "Mysuru",
        "contact": "+91 821 247 7777",
        "emergency_services": True,
        "specialties": ["Cardiology", "Critical Care", "Neurology", "ENT Specialist"],
        "distance": "4.2 km",
        "rating": 4.8,
        "operating_hours": "24/7 Heart & Emergency Care",
        "latitude": 12.3020,
        "longitude": 76.6850,
        "total_beds": 250,
        "website": "https://cauveryhospital.com"
    }
]

class DatabaseManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Any = None
    is_mock: bool = False

    async def connect(self):
        if settings.MONGODB_URI and settings.MONGODB_URI.strip():
            try:
                logger.info(f"Connecting to MongoDB at {settings.MONGODB_URI.split('@')[-1]}...")
                self.client = AsyncIOMotorClient(
                    settings.MONGODB_URI,
                    serverSelectionTimeoutMS=8000
                )
                await self.client.admin.command('ping')
                self.db = self.client[settings.DATABASE_NAME]
                self.is_mock = False
                logger.info(f"✅ Connected to MongoDB: {settings.DATABASE_NAME}")
                await self.seed_initial_data()
                return
            except Exception as e:
                logger.warning(f"⚠️ MongoDB connection failed: {e}. Falling back to in-memory store.")
        
        # Fallback to in-memory mock store
        self.is_mock = True
        self.db = MockDatabase()
        logger.info("ℹ️ [HealthSync] Running with In-Memory Mock Store.")
        await self.seed_initial_data()

    async def seed_initial_data(self):
        """Seeds or updates doctors and hospitals if data is missing or outdated."""
        try:
            # Ensure sample doctors have role, status, email, and password_hash
            from app.utils.security import get_password_hash
            default_doc_hash = get_password_hash("DoctorSync2026!")

            for doc in SAMPLE_DOCTORS:
                if "role" not in doc:
                    doc["role"] = "doctor"
                if "status" not in doc:
                    doc["status"] = "active"
                if "invitation_status" not in doc:
                    doc["invitation_status"] = "accepted"
                if "email" not in doc:
                    email_prefix = doc["_id"].replace("-", ".")
                    doc["email"] = f"{email_prefix}@healthsync.io"
                if "password_hash" not in doc:
                    doc["password_hash"] = default_doc_hash

            # Specifically ensure dr.vikram@healthsync.io demo doctor account
            SAMPLE_DOCTORS[0]["email"] = "dr.vikram@healthsync.io"

            doctors_col = self.get_collection("doctors")
            existing_doc = await doctors_col.find_one({})
            doc_count = await doctors_col.count_documents({})
            # Refresh if collection is empty, has older small dataset, or missing auth fields
            if doc_count < len(SAMPLE_DOCTORS) or (existing_doc and ("latitude" not in existing_doc or "password_hash" not in existing_doc)):
                await doctors_col.delete_many({})
                for doc in SAMPLE_DOCTORS:
                    await doctors_col.insert_one(dict(doc))
                logger.info(f"Seeded {len(SAMPLE_DOCTORS)} sample doctors across Bengaluru, Shivamogga, and Mysuru.")
            else:
                # Ensure existing docs have role and password_hash
                for doc in SAMPLE_DOCTORS:
                    await doctors_col.update_one(
                        {"_id": doc["_id"]},
                        {"$set": {
                            "email": doc["email"],
                            "role": "doctor",
                            "status": "active",
                            "invitation_status": "accepted",
                            "password_hash": default_doc_hash
                        }}
                    )

            hospitals_col = self.get_collection("hospitals")
            existing_hosp = await hospitals_col.find_one({})
            hosp_count = await hospitals_col.count_documents({})
            if hosp_count < len(SAMPLE_HOSPITALS) or (existing_hosp and "latitude" not in existing_hosp):
                await hospitals_col.delete_many({})
                for hosp in SAMPLE_HOSPITALS:
                    await hospitals_col.insert_one(dict(hosp))
                logger.info(f"Seeded {len(SAMPLE_HOSPITALS)} sample hospitals across Bengaluru, Shivamogga, and Mysuru.")

            # Seed Demo Patients for immediate login and testing
            users_col = self.get_collection("users")
            priya_user = await users_col.find_one({"email": "priyamegalamane@gmail.com"})
            if not priya_user:
                priya_id = "user-priya-01"
                await users_col.insert_one({
                    "_id": priya_id,
                    "name": "Priya T",
                    "email": "priyamegalamane@gmail.com",
                    "password_hash": get_password_hash("Password123!"),
                    "role": "patient",
                    "age": 29,
                    "gender": "Female",
                    "phone": "+918296366497",
                    "created_at": datetime.now(timezone.utc)
                })
                logger.info("Seeded Priya T user account")
            else:
                priya_id = str(priya_user.get("_id", "user-priya-01"))

            demo_pat = await users_col.find_one({"email": "patient@healthsync.io"})
            if not demo_pat:
                await users_col.insert_one({
                    "_id": "user-demo-pat-01",
                    "name": "Demo Patient",
                    "email": "patient@healthsync.io",
                    "password_hash": get_password_hash("HealthSync2026!"),
                    "role": "patient",
                    "age": 32,
                    "gender": "Male",
                    "phone": "+919876543210",
                    "created_at": datetime.now(timezone.utc)
                })
                logger.info("Seeded demo patient account (patient@healthsync.io)")

            # Seed an accepted appointment and Surgery Care plan for Dr. Vikram Rao and Priya T
            surgery_care_col = self.get_collection("surgery_care")
            existing_care = await surgery_care_col.find_one({"patientId": priya_id})
            if not existing_care:
                care_id = "care-cardiac-01"
                appts_col = self.get_collection("appointments")
                appt_id = "appt-surg-01"
                await appts_col.insert_one({
                    "_id": appt_id,
                    "patientId": priya_id,
                    "doctorId": "doc-blr-01",
                    "patientName": "Priya T",
                    "patientEmail": "priyamegalamane@gmail.com",
                    "doctorName": "Dr. Vikram Rao, MD, DM",
                    "specialization": "Cardiologist",
                    "hospitalName": "Apollo Hospitals Bannerghatta",
                    "appointmentDate": "2026-10-22",
                    "appointmentTime": "02:30 PM",
                    "reason": "Coronary Angioplasty & Stent Placement Evaluation",
                    "status": "ACCEPTED",
                    "createdAt": datetime.now(timezone.utc),
                    "updatedAt": datetime.now(timezone.utc)
                })

                await surgery_care_col.insert_one({
                    "_id": care_id,
                    "patientId": priya_id,
                    "doctorId": "doc-blr-01",
                    "appointmentId": appt_id,
                    "surgeryName": "Coronary Angioplasty Procedure",
                    "surgeryDate": "2026-10-22",
                    "phase": "PRE_SURGERY",
                    "readinessStatus": "PENDING_REVIEW",
                    "conditions": [
                        {
                            "conditionId": "cond-1",
                            "title": "Complete Blood Count & Coagulation Profile",
                            "description": "Platelet count, PT/INR, and blood cross-match must be confirmed.",
                            "is_required": True,
                            "status": "PENDING",
                            "doctorNote": None,
                            "patientSubmission": None,
                            "updatedAt": datetime.now(timezone.utc)
                        },
                        {
                            "conditionId": "cond-2",
                            "title": "12-Lead ECG & 2D Echocardiogram",
                            "description": "Upload resting baseline ECG and echo ejection fraction reports.",
                            "is_required": True,
                            "status": "PENDING",
                            "doctorNote": None,
                            "patientSubmission": None,
                            "updatedAt": datetime.now(timezone.utc)
                        },
                        {
                            "conditionId": "cond-3",
                            "title": "Pre-Procedure Fasting (NPO 8 Hours)",
                            "description": "No solid food 8 hours prior to the scheduled cath lab time.",
                            "is_required": True,
                            "status": "PENDING",
                            "doctorNote": None,
                            "patientSubmission": None,
                            "updatedAt": datetime.now(timezone.utc)
                        }
                    ],
                    "recoveryUpdates": [],
                    "createdAt": datetime.now(timezone.utc),
                    "updatedAt": datetime.now(timezone.utc)
                })
                logger.info("Seeded initial Surgery Care plan for Priya T and Dr. Vikram Rao")
        except Exception as e:
            logger.warning(f"Seeding notice: {e}")


    async def close(self):
        if self.client:
            self.client.close()
            logger.info("MongoDB connection closed.")

    def get_collection(self, collection_name: str):
        if self.db is None:
            self.is_mock = True
            self.db = MockDatabase()
        return self.db[collection_name]

db_manager = DatabaseManager()

def get_database():
    return db_manager.db

def get_user_collection():
    return db_manager.get_collection("users")

def get_doctor_collection():
    return db_manager.get_collection("doctors")

def get_hospital_collection():
    return db_manager.get_collection("hospitals")

def get_appointment_collection():
    return db_manager.get_collection("appointments")

def get_report_collection():
    return db_manager.get_collection("medical_reports")

def get_chat_session_collection():
    return db_manager.get_collection("chat_sessions")

def get_chat_message_collection():
    return db_manager.get_collection("chat_messages")

def get_symptom_collection():
    return db_manager.get_collection("symptom_records")

def get_surgery_collection():
    return db_manager.get_collection("surgery_records")

def get_health_log_collection():
    return db_manager.get_collection("health_logs")

def get_invitation_collection():
    return db_manager.get_collection("doctor_invitations")

def get_surgery_care_collection():
    return db_manager.get_collection("surgery_care")

def get_conversation_collection():
    return db_manager.get_collection("conversations")

def get_message_collection():
    return db_manager.get_collection("messages")

def get_notification_collection():
    return db_manager.get_collection("notifications")

