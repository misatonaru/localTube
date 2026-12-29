import asyncio
import logging
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import yt_dlp
from sqlalchemy import select

from app.core.config import settings
from app.core.database import async_session_factory
from app.models.download import Download
from app.services.media_scanner import MediaScanner


logger = logging.getLogger(__name__)


class DownloadWorker:

    def __init__(self) -> None:
        self.queue: asyncio.Queue[int | None] = asyncio.Queue()
        self.workers: list[asyncio.Task] = []
        self.active: dict[int, threading.Event] = {}
        self.running = False
        self.stopping = False

    async def start(self) -> None:
        if self.running:
            return

        self.running = True
        self.stopping = False

        async with async_session_factory() as session:
            result = await session.execute(
                select(Download)
                .where(
                    Download.status.in_(
                        ["pending", "downloading", "analyzing"]
                    )
                )
                .order_by(Download.created_at.asc())
            )

            downloads = result.scalars().all()

            for download in downloads:
                download.status = "pending"
                download.progress = 0
                download.speed = None
                download.eta = None

            await session.commit()

            for download in downloads:
                self.queue.put_nowait(download.id)

        for index in range(settings.MAX_CONCURRENT_DOWNLOADS):
            task = asyncio.create_task(
                self._worker(),
                name=f"download-worker-{index + 1}",
            )
            self.workers.append(task)

        logger.info("Download workers started")

    async def stop(self) -> None:
        if not self.running:
            return

        self.running = False
        self.stopping = True

        for event in self.active.values():
            event.set()

        for _ in self.workers:
            await self.queue.put(None)

        await asyncio.gather(
            *self.workers,
            return_exceptions=True,
        )

        self.workers.clear()
        logger.info("Download workers stopped")

    async def add(self, download_id: int) -> None:
        if not self.running:
            raise RuntimeError("Download workers are not running")

        await self.queue.put(download_id)

    async def cancel(self, download_id: int) -> bool:
        event = self.active.get(download_id)

        if event is not None:
            event.set()
            return True

        async with async_session_factory() as session:
            download = await session.get(Download, download_id)

            if download is None or download.status != "pending":
                return False

            download.status = "cancelled"
            await session.commit()

        return True

    async def _worker(self) -> None:
        while True:
            download_id = await self.queue.get()

            try:
                if download_id is None:
                    return

                await self._process(download_id)

            except asyncio.CancelledError:
                raise

            except Exception:
                logger.exception(
                    "Failed to process download %s",
                    download_id,
                )

            finally:
                self.queue.task_done()

    async def _process(self, download_id: int) -> None:
        cancel_event = threading.Event()
        self.active[download_id] = cancel_event

        try:
            async with async_session_factory() as session:
                download = await session.get(Download, download_id)

                if download is None or download.status != "pending":
                    return

                download.status = "downloading"
                download.started_at = datetime.now()
                download.error = None

                url = download.url
                download_type = download.download_type
                quality = download.quality

                await session.commit()

            loop = asyncio.get_running_loop()

            file_path = await asyncio.to_thread(
                self._download_sync,
                download_id,
                url,
                download_type,
                quality,
                cancel_event,
                loop,
            )

            async with async_session_factory() as session:
                download = await session.get(Download, download_id)

                if download is None:
                    return

                download.status = "completed"
                download.progress = 100
                download.file_path = str(file_path)
                download.completed_at = datetime.now()
                download.speed = None
                download.eta = 0

                if file_path.exists():
                    download.downloaded_bytes = file_path.stat().st_size
                    download.total_bytes = file_path.stat().st_size

                await session.commit()

            try:
                async with async_session_factory() as session:
                    indexed = await MediaScanner.index_file(
                        session=session,
                        path=file_path,
                    )

                if indexed:
                    logger.info(
                        "Download %s added to media library",
                        download_id,
                    )

            except Exception:
                logger.exception(
                    "Could not index downloaded file %s",
                    file_path,
                )

            logger.info("Download %s completed", download_id)

        except yt_dlp.utils.DownloadCancelled:
            async with async_session_factory() as session:
                download = await session.get(Download, download_id)

                if download is not None:
                    download.status = (
                        "pending" if self.stopping else "cancelled"
                    )
                    download.speed = None
                    download.eta = None
                    await session.commit()

        except Exception as error:
            logger.exception("Download %s failed", download_id)

            async with async_session_factory() as session:
                download = await session.get(Download, download_id)

                if download is not None:
                    download.status = "failed"
                    download.error = str(error)[:4000]
                    download.speed = None
                    download.eta = None
                    await session.commit()

        finally:
            self.active.pop(download_id, None)

    @staticmethod
    def _download_sync(
        download_id: int,
        url: str,
        download_type: str,
        quality: str | None,
        cancel_event: threading.Event,
        loop: asyncio.AbstractEventLoop,
    ) -> Path:

        last_update = 0.0

        def progress_hook(data: dict[str, Any]) -> None:
            nonlocal last_update

            if cancel_event.is_set():
                raise yt_dlp.utils.DownloadCancelled(
                    "Download cancelled"
                )

            if data.get("status") != "downloading":
                return

            current_time = time.monotonic()

            if current_time - last_update < 1:
                return

            last_update = current_time

            info = data.get("info_dict", {})

            progress_data = {
                "title": info.get("title"),
                "downloaded_bytes": data.get("downloaded_bytes", 0),
                "total_bytes": (
                    data.get("total_bytes")
                    or data.get("total_bytes_estimate")
                ),
                "speed": data.get("speed"),
                "eta": data.get("eta"),
            }

            future = asyncio.run_coroutine_threadsafe(
                DownloadWorker._save_progress(
                    download_id,
                    progress_data,
                ),
                loop,
            )

            try:
                future.result(timeout=10)
            except Exception:
                logger.exception(
                    "Could not update progress for download %s",
                    download_id,
                )

        if download_type == "audio":
            format_selector = "bestaudio/best"

            postprocessors = [
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "192",
                }
            ]

        else:
            if quality:
                format_selector = (
                    f"bestvideo*[height<={quality}]+bestaudio/"
                    f"best[height<={quality}]"
                )
            else:
                format_selector = "bestvideo*+bestaudio/best"

            postprocessors = []

        options = {
            "outtmpl": str(
                settings.DOWNLOADS_DIR
                / "%(title).180B [%(id)s].%(ext)s"
            ),
            "format": format_selector,
            "merge_output_format": "mp4",
            "noplaylist": True,
            "quiet": True,
            "no_warnings": True,
            "progress_hooks": [progress_hook],
            "continuedl": True,
            "overwrites": False,
            "postprocessors": postprocessors,
            "remote_components": ["ejs:github"],
        }

        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=True)

            if cancel_event.is_set():
                raise yt_dlp.utils.DownloadCancelled(
                    "Download cancelled"
                )

            file_id = info.get("id", "")

            extension = "mp3" if download_type == "audio" else "mp4"

            candidates = list(
                settings.DOWNLOADS_DIR.glob(
                    f"* [{file_id}].{extension}"
                )
            )

            if not candidates:
                prepared_path = Path(ydl.prepare_filename(info))
                candidates = [
                    prepared_path,
                    prepared_path.with_suffix(f".{extension}"),
                ]

            file_path = next(
                (path for path in candidates if path.exists()),
                None,
            )

            if file_path is None:
                raise FileNotFoundError(
                    "Downloaded file was not found"
                )

        return file_path

    @staticmethod
    async def _save_progress(
        download_id: int,
        data: dict[str, Any],
    ) -> None:
        async with async_session_factory() as session:
            download = await session.get(Download, download_id)

            if download is None:
                return

            downloaded = data["downloaded_bytes"]
            total = data["total_bytes"]

            download.downloaded_bytes = downloaded
            download.total_bytes = total
            download.speed = data["speed"]
            download.eta = data["eta"]

            if total:
                download.progress = min(
                    downloaded / total * 100,
                    100,
                )

            if data["title"]:
                download.title = data["title"]

            await session.commit()


download_worker = DownloadWorker()