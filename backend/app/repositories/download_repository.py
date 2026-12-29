
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.download import Download


class DownloadRepository:

    @staticmethod
    async def create(
        session: AsyncSession,
        url: str,
    ) -> Download:
        download = Download(url=url)

        session.add(download)
        await session.commit()
        await session.refresh(download)

        return download

    @staticmethod
    async def get_by_id(
        session: AsyncSession,
        download_id: int,
    ) -> Download | None:
        result = await session.execute(
            select(Download).where(Download.id == download_id)
        )
        return result.scalar_one_or_none()

    @staticmethod
    async def get_all(
        session: AsyncSession,
    ) -> list[Download]:
        result = await session.execute(
            select(Download).order_by(Download.created_at.desc())
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_pending(
        session: AsyncSession,
    ) -> list[Download]:
        result = await session.execute(
            select(Download)
            .where(Download.status == "pending")
            .order_by(Download.created_at.asc())
        )
        return list(result.scalars().all())

