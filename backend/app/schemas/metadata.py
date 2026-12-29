
from pydantic import BaseModel


class MediaMetadataResponse(BaseModel):
    id: int
    duration: float | None
    width: int | None
    height: int | None
    fps: str | None
    video_codec: str | None
