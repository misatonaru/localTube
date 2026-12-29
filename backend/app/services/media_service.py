
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.media_repository import MediaRepository
from app.services.media_probe import MediaProbeService
from app.services.thumbnail_service import ThumbnailService


class MediaService:

    @staticmethod
    async def get_media(
        session: AsyncSession,
        media_type: str | None = None,
    ):
        return await MediaRepository.get_all(
            session=session,
            media_type=media_type,
        )

    @staticmethod
    async def get_thumbnail(
        session: AsyncSession,
        media_id: int,
    ) -> Path | None:

        media = await MediaRepository.get_by_id(
            session=session,
            media_id=media_id,
        )

        if media is None or not media.is_available:
            return None

        source = Path(media.path)

        if not source.is_file():
            return None

        thumbnail = await ThumbnailService.generate(
            source=source,
            media_type=media.media_type,
        )

        media.thumbnail_path = str(thumbnail)
        await session.commit()

        return thumbnail

    @staticmethod
    async def get_metadata(
        session: AsyncSession,
        media_id: int,
    ) -> dict | None:

        media = await MediaRepository.get_by_id(
            session=session,
            media_id=media_id,
        )

        if media is None or not media.is_available:
            return None

        if media.media_type != "video":
            return None

        source = Path(media.path)

        if not source.is_file():
            return None

        # Если метаданные уже есть, повторно FFprobe не запускаем.
        if (
            media.duration is not None
            and media.width is not None
            and media.height is not None
        ):
            return {
                "id": media.id,
                "duration": media.duration,
                "width": media.width,
                "height": media.height,
                "fps": None,
                "video_codec": None,
            }

        metadata = await MediaProbeService.probe(source)

        media.duration = metadata["duration"]
        media.width = metadata["width"]
        media.height = metadata["height"]

        await session.commit()

        return {
            "id": media.id,
            **metadata,
        }

    @staticmethod
    async def get_audio(
        session: AsyncSession,
        media_id: int,
    ) -> Path | None:
        media = await MediaRepository.get_by_id(
            session=session,
            media_id=media_id,
        )

        if (
            media is None
            or not media.is_available
            or media.media_type != "audio"
        ):
            return None

        source = Path(media.path)

        if not source.is_file():
            return None

        return source