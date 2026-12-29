
import asyncio
from collections.abc import AsyncIterator
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.media import MediaFile
from app.repositories.media_repository import MediaRepository


class MediaStreamService:

    CHUNK_SIZE = 1024 * 1024

    @staticmethod
    async def get_video(
        session: AsyncSession,
        media_id: int,
    ) -> MediaFile | None:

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

        return media

    @staticmethod
    async def get_image(
        session: AsyncSession,
        media_id: int,
    ) -> MediaFile | None:
        media = await MediaRepository.get_by_id(
            session=session,
            media_id=media_id,
        )

        if media is None or not media.is_available:
            return None

        if media.media_type not in ("image", "gif"):
            return None

        source = Path(media.path)

        if not source.is_file():
            return None

        return media

    @staticmethod
    def parse_range(
        range_header: str,
        file_size: int,
    ) -> tuple[int, int]:

        if not range_header.startswith("bytes="):
            raise ValueError("Unsupported range unit")

        range_value = range_header.removeprefix("bytes=")

        # Пока поддерживаем только один диапазон.
        if "," in range_value:
            raise ValueError("Multiple ranges are not supported")

        try:
            start_str, end_str = range_value.split("-", 1)
        except ValueError as error:
            raise ValueError("Invalid range header") from error

        if file_size <= 0:
            raise ValueError("Empty file")

        # Например: bytes=-500
        if not start_str:
            if not end_str:
                raise ValueError("Invalid range header")

            suffix_length = int(end_str)

            if suffix_length <= 0:
                raise ValueError("Invalid suffix range")

            start = max(file_size - suffix_length, 0)
            end = file_size - 1

        else:
            start = int(start_str)

            if start < 0 or start >= file_size:
                raise ValueError("Range starts outside the file")

            if end_str:
                end = int(end_str)

                if end < start:
                    raise ValueError("Invalid range end")

                end = min(end, file_size - 1)
            else:
                end = file_size - 1

        return start, end

    @staticmethod
    async def stream_file(
        path: Path,
        start: int,
        end: int,
    ) -> AsyncIterator[bytes]:

        remaining = end - start + 1

        with path.open("rb") as file:
            file.seek(start)

            while remaining > 0:
                chunk_size = min(
                    MediaStreamService.CHUNK_SIZE,
                    remaining,
                )

                chunk = await asyncio.to_thread(
                    file.read,
                    chunk_size,
                )

                if not chunk:
                    break

                remaining -= len(chunk)

                yield chunk
