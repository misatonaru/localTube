from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class DownloadCreate(BaseModel):
    url: str = Field(min_length=8, max_length=4096)
    download_type: Literal["video", "audio"] = "video"
    quality: Literal["360", "480", "720", "1080", "1440", "2160"] | None = None


class DownloadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    url: str
    title: str | None
    download_type: str
    quality: str | None
    status: str
    progress: float
    downloaded_bytes: int
    total_bytes: int | None
    speed: float | None
    eta: int | None
    file_path: str | None
    error: str | None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


class DownloadAnalysis(BaseModel):
    title: str
    thumbnail: str | None = None
    duration: float | None = None
    qualities: list[int] = Field(default_factory=list)