
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.media import MediaFile


class MediaRepository:

    @staticmethod
    async def sync_one(
        session: AsyncSession,
        file_data: dict,
    ) -> MediaFile:
        result = await session.execute(
            select(MediaFile).where(
                MediaFile.path == file_data["path"]
            )
        )
        media = result.scalar_one_or_none()

        if media is None:
            media = MediaFile(**file_data)
            session.add(media)
        else:
            file_changed = (
                media.file_size != file_data["file_size"]
                or media.file_modified_at != file_data["file_modified_at"]
            )

            for key, value in file_data.items():
                setattr(media, key, value)

            if file_changed:
                media.thumbnail_path = None
                media.duration = None
                media.width = None
                media.height = None

            media.is_available = True

        await session.commit()
        await session.refresh(media)

        return media

    @staticmethod
    async def sync_all(
        session: AsyncSession,
        files: list[dict],
    ) -> dict[str, int]:

        result = await session.execute(select(MediaFile))
        existing_files = {
            media.path: media
            for media in result.scalars().all()
        }

        discovered_paths = {
            item["path"]
            for item in files
        }

        added = 0
        updated = 0
        unavailable = 0

        for item in files:
            path = item["path"]
            media = existing_files.get(path)

            if media is None:
                session.add(MediaFile(**item))
                added += 1
                continue

            file_changed = (
                media.file_size != item["file_size"]
                or media.file_modified_at != item["file_modified_at"]
            )

            metadata_changed = any(
                getattr(media, key) != value
                for key, value in item.items()
            )

            if metadata_changed:
                for key, value in item.items():
                    setattr(media, key, value)

                updated += 1

            if file_changed:
                media.thumbnail_path = None
                media.duration = None
                media.width = None
                media.height = None

            media.is_available = True

        for path, media in existing_files.items():
            if path not in discovered_paths and media.is_available:
                media.is_available = False
                unavailable += 1

        await session.commit()

        return {
            "added": added,
            "updated": updated,
            "unavailable": unavailable,
        }

    @staticmethod
    async def get_all(
        session: AsyncSession,
        media_type: str | None = None,
    ) -> list[MediaFile]:

        query = select(MediaFile).where(
            MediaFile.is_available.is_(True)
        )

        if media_type:
            query = query.where(
                MediaFile.media_type == media_type
            )

        query = query.order_by(MediaFile.filename)

        result = await session.execute(query)

        return list(result.scalars().all())

    @staticmethod
    async def get_by_id(
        session: AsyncSession,
        media_id: int,
    ) -> MediaFile | None:
        return await session.get(MediaFile, media_id)
