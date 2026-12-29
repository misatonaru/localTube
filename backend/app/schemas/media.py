from datetime import datetime

from pydantic import BaseModel, ConfigDict


class MediaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    path: str
    source_root: str
    relative_path: str
    filename: str
    extension: str
    media_type: str
    mime_type: str
    file_size: int
    duration: float | None
    width: int | None
    height: int | None
    thumbnail_path: str | None
    is_available: bool
    file_modified_at: datetime
    created_at: datetime
