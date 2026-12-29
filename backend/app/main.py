
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import api_router
from app.core.config import settings
from app.core.database import dispose_database
from app.services.download_worker import download_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    await download_worker.start()

    yield

    await download_worker.stop()
    await dispose_database()


app = FastAPI(
    title=settings.APP_NAME,
    description="Local media streaming server",
    version="0.1.0",
    debug=settings.DEBUG,
    lifespan=lifespan,
)

app.include_router(
    api_router,
    prefix="/api",
)


@app.get("/")
async def root() -> dict[str, str]:
    return {
        "application": settings.APP_NAME,
        "status": "running",
    }
