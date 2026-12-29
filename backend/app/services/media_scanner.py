import asyncio
import mimetypes
from datetime import datetime
from os import walk
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import MEDIA_SOURCES
from app.repositories.media_repository import MediaRepository

VIDEO_EXTENSIONS = {
    ".mp4",
    ".mkv",
    ".avi",
    ".mov",
    ".webm",
    ".m4v",
    ".wmv",
    ".flv",
    ".mpg",
    ".mpeg",
    ".ts",
}

IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".bmp",
    ".tiff",
    ".tif",
}

GIF_EXTENSIONS = {".gif"}


class MediaScanner:
    @staticmethod
    def get_media_type(extension: str) -> str | None:
        extension = extension.lower()

        if extension in VIDEO_EXTENSIONS:
            return "video"

        if extension in IMAGE_EXTENSIONS:
            return "image"

        if extension in GIF_EXTENSIONS:
            return "gif"

        return None

    @staticmethod
    def scan_directory(
        source: Path,
    ) -> tuple[list[dict], int, list[str]]:

        files = []
        skipped = 0
        errors = []

        def on_error(error: OSError) -> None:
            errors.append(str(error))

        for root, _, filenames in walk(
            source,
            followlinks=False,
            onerror=on_error,
        ):
            root_path = Path(root)

            for filename in filenames:
                path = root_path / filename

                try:
                    if path.is_symlink():
                        skipped += 1
                        continue

                    extension = path.suffix.lower()
                    media_type = MediaScanner.get_media_type(extension)

                    if media_type is None:
                        skipped += 1
                        continue

                    stat = path.stat()

                    mime_type, _ = mimetypes.guess_type(str(path))

                    files.append(
                        {
                            "path": str(path.resolve()),
                            "source_root": str(source),
                            "relative_path": path.relative_to(source).as_posix(),
                            "filename": path.name,
                            "extension": extension,
                            "media_type": media_type,
                            "mime_type": mime_type or "application/octet-stream",
                            "file_size": stat.st_size,
                            "file_modified_at": datetime.fromtimestamp(stat.st_mtime),
                        }
                    )

                except (OSError, ValueError) as error:
                    errors.append(f"{path}: {error}")
                    skipped += 1

        return files, skipped, errors

    @staticmethod
    async def scan(session: AsyncSession) -> dict:

        # path -> metadata
        discovered_files: dict[str, dict] = {}

        skipped = 0
        errors = []

        sources = []

        for source in MEDIA_SOURCES:
            try:
                source = source.expanduser().resolve()

                if not source.exists():
                    errors.append(f"Папка не существует: {source}")
                    continue

                if not source.is_dir():
                    errors.append(f"Это не директория: {source}")
                    continue

                sources.append(source)

            except OSError as error:
                errors.append(f"Ошибка пути {source}: {error}")

        # Сначала сканируем все источники.
        for source in sources:
            try:
                files, source_skipped, source_errors = await asyncio.to_thread(
                    MediaScanner.scan_directory,
                    source,
                )

                skipped += source_skipped
                errors.extend(source_errors)

                for item in files:
                    path = item["path"]

                    existing = discovered_files.get(path)

                    # При пересечении источников выбираем наиболее
                    # вложенную папку как source_root.
                    if existing is None or len(item["source_root"]) > len(
                        existing["source_root"]
                    ):
                        discovered_files[path] = item

            except OSError as error:
                errors.append(f"Ошибка сканирования {source}: {error}")

        all_files = list(discovered_files.values())

        # Синхронизируем библиотеку только один раз.
        sync_result = await MediaRepository.sync_all(
            session=session,
            files=all_files,
        )

        return {
            "status": "completed",
            "scanned": len(all_files),
            "added": sync_result["added"],
            "updated": sync_result["updated"],
            "unavailable": sync_result["unavailable"],
            "skipped": skipped,
            "errors": errors,
        }
