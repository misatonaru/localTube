
import yt_dlp

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.schemas.download import (
    DownloadAnalysis,
    DownloadCreate,
    DownloadResponse,
)
from app.services.download_service import DownloadService

router = APIRouter(
    prefix="/downloads",
    tags=["downloads"],
)


@router.post(
    "/analyze",
    response_model=DownloadAnalysis,
)
async def analyze_download(
    data: DownloadCreate,
) -> DownloadAnalysis:
    try:
        return await DownloadService.analyze(data.url)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    except yt_dlp.utils.DownloadError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Не удалось получить информацию по ссылке",
        ) from error


@router.post(
    "",
    response_model=DownloadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_download(
    data: DownloadCreate,
    session: AsyncSession = Depends(get_session),
) -> DownloadResponse:
    try:
        return await DownloadService.create(session, data)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    except RuntimeError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Очередь загрузок сейчас недоступна",
        ) from error


@router.get("", response_model=list[DownloadResponse])
async def get_downloads(
    session: AsyncSession = Depends(get_session),
) -> list[DownloadResponse]:
    return await DownloadService.get_all(session)


@router.get(
    "/{download_id}",
    response_model=DownloadResponse,
)
async def get_download(
    download_id: int,
    session: AsyncSession = Depends(get_session),
) -> DownloadResponse:
    download = await DownloadService.get_by_id(
        session,
        download_id,
    )

    if download is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Загрузка не найдена",
        )

    return download


@router.delete("/{download_id}")
async def cancel_download(
    download_id: int,
    session: AsyncSession = Depends(get_session),
) -> dict[str, str | int]:
    download = await DownloadService.get_by_id(
        session,
        download_id,
    )

    if download is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Загрузка не найдена",
        )

    cancelled = await DownloadService.cancel(download_id)

    if not cancelled:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Эту загрузку нельзя отменить",
        )

    return {
        "message": "Запрос на отмену принят",
        "download_id": download_id,
    }
