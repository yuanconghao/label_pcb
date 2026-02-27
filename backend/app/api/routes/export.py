from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
import io
from app.services.export_service import export_dataset

router = APIRouter(prefix="/export", tags=["export"])


class ExportRequest(BaseModel):
    image_ids: list[str]
    format: str = "yolo"
    include_original: bool = True
    jobs_by_image: dict = {}  # image_id -> list[job_dict]


@router.post("/dataset")
async def export(req: ExportRequest):
    if req.format not in {"yolo", "coco", "voc"}:
        raise HTTPException(status_code=400, detail="format must be yolo/coco/voc")

    zip_bytes = export_dataset(
        image_ids=req.image_ids,
        fmt=req.format,
        include_original=req.include_original,
        jobs_by_image=req.jobs_by_image,
    )

    return StreamingResponse(
        io.BytesIO(zip_bytes),
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=pcb_augmented_{req.format}.zip"},
    )
