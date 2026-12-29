from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class MediaFile(Base):
    __tablename__ = "media_files"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    # Информация о расположении файла
    path: Mapped[str] = mapped_column(
        String(2048),
        unique=True,
        index=True,
        nullable=False,
    )

    source_root: Mapped[str] = mapped_column(
        String(2048),
        nullable=False,
    )

    relative_path: Mapped[str] = mapped_column(
        String(2048),
        nullable=False,
    )

    filename: Mapped[str] = mapped_column(
        String(512),
        nullable=False,
    )

    extension: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
    )

    # Тип медиа: video, image, gif
    media_type: Mapped[str] = mapped_column(
        String(16),
        index=True,
        nullable=False,
    )

    mime_type: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
    )

    # Размер файла в байтах
    file_size: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    # Метаданные видео и изображений
    duration: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    width: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    height: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    # Путь к превью
    thumbnail_path: Mapped[str | None] = mapped_column(
        String(2048),
        nullable=True,
    )

    # Существует ли оригинальный файл
    is_available: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    # Даты
    file_modified_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
