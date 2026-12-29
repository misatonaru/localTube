from fastapi import APIRouter

from app.api.routes import downloads, health, library

api_router = APIRouter()

api_router.include_router(health.router)
api_router.include_router(library.router)
api_router.include_router(downloads.router)
