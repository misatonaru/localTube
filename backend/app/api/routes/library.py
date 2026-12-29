from typing import Annotated, Literal

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.schemas.library import ScanResponse
from app.schemas.media import MediaResponse
from app.schemas.metadata import MediaMetadataResponse
from app.services.media_scanner import MediaScanner
from app.services.media_service import MediaService
from app.services.media_stream_service import MediaStreamService


router = APIRouter(prefix="/library", tags=["Library"])


@router.post("/scan", response_model=ScanResponse)
async def scan_library(
    session: Annotated[AsyncSession, Depends(get_session)],
):
    return await MediaScanner.scan(session)


@router.get("/media", response_model=list[MediaResponse])
async def get_media(
    session: Annotated[AsyncSession, Depends(get_session)],
    media_type: Annotated[
        Literal["video", "audio", "image", "gif"] | None,
        Query(),
    ] = None,
):
    return await MediaService.get_media(
        session=session,
        media_type=media_type,
    )


@router.get("/media/{media_id}/thumbnail")
async def get_thumbnail(
    media_id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    try:
        thumbnail = await MediaService.get_thumbnail(
            session=session,
            media_id=media_id,
        )

        if thumbnail is None:
            raise HTTPException(
                status_code=404,
                detail="Media or thumbnail not found",
            )

        return FileResponse(
            path=thumbnail,
            media_type="image/jpeg",
            content_disposition_type="inline",
        )

    except HTTPException:
        raise

    except (OSError, RuntimeError, ValueError) as error:
        raise HTTPException(
            status_code=500,
            detail="Failed to generate thumbnail",
        ) from error


@router.get(
    "/media/{media_id}/metadata",
    response_model=MediaMetadataResponse,
)
async def get_media_metadata(
    media_id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    metadata = await MediaService.get_metadata(
        session=session,
        media_id=media_id,
    )

    if metadata is None:
        raise HTTPException(
            status_code=404,
            detail="Media not found or metadata unavailable",
        )

    return metadata



@router.get("/media/{media_id}/stream")
async def stream_video(
    media_id: int,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    media = await MediaStreamService.get_video(
        session=session,
        media_id=media_id,
    )

    if media is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found",
        )

    path = Path(media.path)
    file_size = path.stat().st_size

    range_header = request.headers.get("range")

    if range_header:
        try:
            start, end = MediaStreamService.parse_range(
                range_header=range_header,
                file_size=file_size,
            )
        except (ValueError, OverflowError):
            return Response(
                status_code=416,
                headers={
                    "Content-Range": f"bytes */{file_size}",
                    "Accept-Ranges": "bytes",
                },
            )

        return StreamingResponse(
            MediaStreamService.stream_file(path, start, end),
            status_code=206,
            media_type=media.mime_type,
            headers={
                "Accept-Ranges": "bytes",
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Content-Length": str(end - start + 1),
            },
        )

    return StreamingResponse(
        MediaStreamService.stream_file(path, 0, file_size - 1),
        media_type=media.mime_type,
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
        },
    )

@router.get("/media/{media_id}/file")
async def get_original_file(
    media_id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    media = await MediaStreamService.get_image(
        session=session,
        media_id=media_id,
    )

    if media is None:
        raise HTTPException(
            status_code=404,
            detail="Image not found",
        )

    return FileResponse(
        path=media.path,
        media_type=media.mime_type,
        content_disposition_type="inline",
    )

@router.get("/media/{media_id}/audio")
async def stream_audio(
    media_id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    audio = await MediaService.get_audio(
        session=session,
        media_id=media_id,
    )

    if audio is None:
        raise HTTPException(
            status_code=404,
            detail="Audio not found",
        )

    import mimetypes

    mime_type, _ = mimetypes.guess_type(str(audio))

    return FileResponse(
        path=audio,
        media_type=mime_type or "audio/mpeg",
        content_disposition_type="inline",
    )