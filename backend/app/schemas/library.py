from pydantic import BaseModel


class ScanResponse(BaseModel):
    status: str

    scanned: int
    added: int
    updated: int
    unavailable: int

    skipped: int
    errors: list[str]
