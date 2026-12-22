import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.config import get_settings
from app.database import db_manager

# Import route controllers
from app.routes.auth import router as auth_router
from app.routes.chat import router as chat_router
from app.routes.symptoms import router as symptoms_router
from app.routes.reports import router as reports_router
from app.routes.doctors import router as doctors_router
from app.routes.hospitals import router as hospitals_router
from app.routes.appointments import router as appointments_router
from app.routes.surgery import router as surgery_router
from app.routes.dashboard import router as dashboard_router
from app.routes.doctor_portal import router as doctor_portal_router
from app.routes.surgery_care import router as surgery_care_router
from app.routes.chat_care import router as chat_care_router
from app.routes.notifications import router as notifications_router
from app.routes.analytics import router as analytics_router
from app.routes.db_viewer import router as db_viewer_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("healthsync")
settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing HealthSync Backend Services & Seed Catalogs...")
    await db_manager.connect()
    try:
        from app.services.chat_service import chat_service
        await chat_service.init_indexes()
        from app.services.symptom_service import symptom_service
        await symptom_service.init_indexes()
        from app.services.report_service import report_service
        await report_service.init_indexes()
    except Exception as e:
        logger.warning(f"Notice during index initialization: {e}")
    yield
    logger.info("Shutting down HealthSync Backend Services...")
    await db_manager.close()

app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "HealthSync – AI That Cares API.\n\n"
        "DISCLAIMER: This system is an academic functional prototype. "
        "AI-generated health guidance is strictly educational and does not provide definitive medical diagnosis, "
        "prescriptions, or replace consultation with qualified healthcare professionals."
    ),
    version="1.0.0",
    lifespan=lifespan
)

# CORS Middleware Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all modular route controllers
app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(symptoms_router)
app.include_router(reports_router)
app.include_router(doctors_router)
app.include_router(hospitals_router)
app.include_router(appointments_router)
app.include_router(surgery_router)
app.include_router(dashboard_router)
app.include_router(doctor_portal_router)
app.include_router(surgery_care_router)
app.include_router(chat_care_router)
app.include_router(notifications_router)
app.include_router(analytics_router)
if settings.ENVIRONMENT.lower() != "production":
    app.include_router(db_viewer_router)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Unable to process the request due to an internal server error. Please try again later."}
    )

@app.get("/", tags=["Health"])
async def root():
    return {
        "app": settings.APP_NAME,
        "status": "online",
        "environment": settings.ENVIRONMENT,
        "storage": "in-memory-mock" if db_manager.is_mock else "mongodb",
        "medical_disclaimer": "HealthSync provides informational guidance only and does NOT replace professional medical advice."
    }

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "database": "mock_store" if db_manager.is_mock else "connected"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
