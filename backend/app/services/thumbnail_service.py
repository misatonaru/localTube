import asyncio
import hashlib
import os
import tempfile
from pathlib import Path

from PIL import Image, ImageOps, ImageDraw

from app.core.config import settings


class ThumbnailService:
    WIDTH = 480
    HEIGHT = 270
    QUALITY = 82

    @staticmethod
    def get_thumbnail_path(source: Path) -> Path:
        """
        Создаёт уникальное имя превью на основе пути
        и метаданных оригинального файла.
        """

        stat = source.stat()

        cache_key = f"{source.resolve()}:{stat.st_size}:{stat.st_mtime_ns}"

        filename = hashlib.sha256(cache_key.encode()).hexdigest()

        return settings.CACHE_DIR / "thumbnails" / f"{filename}.jpg"

    @staticmethod
    async def generate(
        source: Path,
        media_type: str,
    ) -> Path:
        """
        Генерирует превью для видео, изображения или GIF.
        Если превью уже существует, повторно не создаёт его.
        """

        thumbnail_path = ThumbnailService.get_thumbnail_path(source)

        if thumbnail_path.exists():
            return thumbnail_path

        thumbnail_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        if media_type == "video":
            await ThumbnailService._generate_video(
                source,
                thumbnail_path,
            )

        elif media_type in {"image", "gif"}:
            await asyncio.to_thread(
                ThumbnailService._generate_image,
                source,
                thumbnail_path,
            )

        elif media_type == "audio":
            await asyncio.to_thread(
                ThumbnailService._generate_audio,
                thumbnail_path,
            )

        else:
            raise ValueError(f"Unsupported media type: {media_type}")

        return thumbnail_path

    @staticmethod
    async def _generate_video(
        source: Path,
        destination: Path,
    ) -> None:
        """
        Извлекает кадр из видео через FFmpeg.
        """

        for timestamp in ("1", "0"):
            file_descriptor, temporary_name = tempfile.mkstemp(
                suffix=".jpg",
                dir=destination.parent,
            )
            os.close(file_descriptor)

            temporary_path = Path(temporary_name)

            try:
                process = await asyncio.create_subprocess_exec(
                    "ffmpeg",
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-ss",
                    timestamp,
                    "-i",
                    str(source),
                    "-frames:v",
                    "1",
                    "-vf",
                    f"scale={ThumbnailService.WIDTH}:-2",
                    "-q:v",
                    "3",
                    str(temporary_path),
                    stdout=asyncio.subprocess.DEVNULL,
                    stderr=asyncio.subprocess.PIPE,
                )

                _, stderr = await process.communicate()

                if process.returncode == 0 and temporary_path.stat().st_size > 0:
                    temporary_path.replace(destination)
                    return

                error = stderr.decode(errors="replace").strip()

            finally:
                temporary_path.unlink(missing_ok=True)

        raise RuntimeError(f"FFmpeg failed to generate thumbnail for {source}: {error}")

    @staticmethod
    def _generate_image(
        source: Path,
        destination: Path,
    ) -> None:
        """
        Создаёт превью изображения или первого кадра GIF.
        """

        with Image.open(source) as image:
            # Для GIF берём первый кадр.
            image.seek(0)

            image = ImageOps.exif_transpose(image)

            image.thumbnail(
                (
                    ThumbnailService.WIDTH,
                    ThumbnailService.HEIGHT,
                ),
                Image.Resampling.LANCZOS,
            )

            # JPEG не поддерживает прозрачность.
            if image.mode in ("RGBA", "LA") or (
                image.mode == "P" and "transparency" in image.info
            ):
                image = image.convert("RGBA")

                background = Image.new(
                    "RGB",
                    image.size,
                    (255, 255, 255),
                )

                background.paste(
                    image,
                    mask=image.getchannel("A"),
                )

                image = background

            else:
                image = image.convert("RGB")

            image.save(
                destination,
                format="JPEG",
                quality=ThumbnailService.QUALITY,
                optimize=True,
            )
            
    @staticmethod
    def _generate_audio(destination: Path) -> None:
        image = Image.new(
            "RGB",
            (ThumbnailService.WIDTH, ThumbnailService.HEIGHT),
            (24, 24, 35),
        )

        draw = ImageDraw.Draw(image)

        text = "AUDIO"
        bounds = draw.textbbox((0, 0), text)
        text_width = bounds[2] - bounds[0]
        text_height = bounds[3] - bounds[1]

        position = (
            (ThumbnailService.WIDTH - text_width) // 2,
            (ThumbnailService.HEIGHT - text_height) // 2,
        )

        draw.text(
            position,
            text,
            fill=(167, 139, 250),
        )

        image.save(
            destination,
            format="JPEG",
            quality=ThumbnailService.QUALITY,
        )
