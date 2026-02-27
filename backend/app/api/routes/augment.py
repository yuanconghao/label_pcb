import uuid
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from app.services.image_store import load_image, save_result
from app.services.inpaint_service import run_inpaint

router = APIRouter(prefix="/augment", tags=["augment"])


class AugmentRequest(BaseModel):
    image_id: str
    mask_b64: str
    aug_type: str
    backend: str = "lama"     # opencv | lama | sd
    prompt: Optional[str] = None


@router.post("/run")
async def run_augment(req: AugmentRequest):
    valid_aug_types = {"remove", "defect_burn", "defect_missing", "defect_bridge", "defect_shift", "replace"}
    if req.aug_type not in valid_aug_types:
        raise HTTPException(status_code=400, detail=f"Invalid aug_type. Must be one of: {valid_aug_types}")

    valid_backends = {"opencv", "lama", "sd"}
    if req.backend not in valid_backends:
        raise HTTPException(status_code=400, detail=f"Invalid backend. Must be one of: {valid_backends}")

    try:
        image, _ = load_image(req.image_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Image {req.image_id} not found")

    try:
        result_b64 = run_inpaint(
            image=image,
            mask_b64=req.mask_b64,
            aug_type=req.aug_type,
            backend=req.backend,
            prompt=req.prompt or "",
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inpainting failed: {str(e)}")

    job_id = str(uuid.uuid4())
    return {"result_b64": result_b64, "job_id": job_id}
