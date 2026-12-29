import asyncio
from urllib.parse import urlparse

import yt_dlp
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.download import Download
from app.schemas.download import DownloadAnalysis, DownloadCreate
from app.services.download_worker import download_worker


class DownloadService:

    @staticmethod
    def validate_url(url: str) -> str:
        url = url.strip()
        parsed = urlparse(url)

        if parsed.scheme not in ("http", "https"):
            raise ValueError("Разрешены только HTTP и HTTPS ссылки")

        if not parsed.hostname:
            raise ValueError("Некорректная ссылка")

        return url

    @staticmethod
    def _extract_info(url: str) -> dict:
        options = {
            "quiet": True,
            "no_warnings": True,
            "skip_download": True,
            "noplaylist": True,
            "remote_components": ["ejs:github"],
        }

        with yt_dlp.YoutubeDL(options) as ydl:
            return ydl.extract_info(url, download=False)

    @classmethod
    async def analyze(cls, url: str) -> DownloadAnalysis:
        url = cls.validate_url(url)

        info = await asyncio.to_thread(
            cls._extract_info,
            url,
        )

        qualities = sorted(
            {
                int(item["height"])
                for item in info.get("formats", [])
                if item.get("height")
                and item.get("vcodec") != "none"
            }
        )

        return DownloadAnalysis(
            title=info.get("title") or "Без названия",
            thumbnail=info.get("thumbnail"),
            duration=info.get("duration"),
            qualities=qualities,
        )

    @classmethod
    async def create(
        cls,
        session: AsyncSession,
        data: DownloadCreate,
    ) -> Download:
        url = cls.validate_url(data.url)

        download = Download(
            url=url,
            download_type=data.download_type,
            quality=data.quality,
        )

        session.add(download)
        await session.commit()
        await session.refresh(download)

        await download_worker.add(download.id)

        return download

    @staticmethod
    async def get_by_id(
        session: AsyncSession,
        download_id: int,
    ) -> Download | None:
        from app.repositories.download_repository import DownloadRepository

        return await DownloadRepository.get_by_id(
            session,
            download_id,
        )

    @staticmethod
    async def get_all(
        session: AsyncSession,
    ) -> list[Download]:
        from app.repositories.download_repository import DownloadRepository

        return await DownloadRepository.get_all(session)

    @staticmethod
    async def cancel(download_id: int) -> bool:
        return await download_worker.cancel(download_id)