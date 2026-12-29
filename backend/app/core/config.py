from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]

# Источники медиатеки.
# Добавляй сюда любые локальные папки с видео, фотографиями и GIF.
# Поддерживается несколько независимых директорий.
# Вложенные папки будут обнаруживаться автоматически.

MEDIA_SOURCES: list[Path] = [
    Path.home() / "Videos",
    Path.home() / "Pictures",
]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "LocalTube"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True

    DATABASE_URL: str = f"sqlite+aiosqlite:///{PROJECT_ROOT / 'data' / 'localtube.db'}"

    DATA_DIR: Path = PROJECT_ROOT / "data"
    CACHE_DIR: Path = PROJECT_ROOT / "cache"

    DOWNLOADS_DIR: Path = Path.home() / "Videos" / "LocalTube"
    MAX_CONCURRENT_DOWNLOADS: int = 2


settings = Settings()

# Создаём необходимые директории, если их ещё нет.
settings.DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.CACHE_DIR.mkdir(parents=True, exist_ok=True)
(settings.CACHE_DIR / "thumbnails").mkdir(parents=True, exist_ok=True)
