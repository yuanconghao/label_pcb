from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.services.image_store import load_image
from app.services import sam_service

router = APIRouter(prefix="/sam", tags=["sam"])


class SAMPoint(BaseModel):
    x: float
    y: float
    label: int  # 1=前景, 0=背景


class SegmentRequest(BaseModel):
    image_id: str
    points: list[SAMPoint]


@router.post("/segment")
async def segment(req: SegmentRequest):
    if not req.points:
        raise HTTPException(status_code=400, detail="At least one point required")

    try:
        image, _ = load_image(req.image_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Image {req.image_id} not found")

    if not sam_service.is_available():
        raise HTTPException(
            status_code=503,
            detail="SAM model not loaded. Download checkpoint and place at models/sam_vit_h_4b8939.pth",
        )

    points = [{"x": p.x, "y": p.y, "label": p.label} for p in req.points]
    mask_b64, bbox = sam_service.segment(image, points)

    return {"mask_b64": mask_b64, "bbox": bbox}
