from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from app.services.image_store import save_upload

router = APIRouter(prefix="/images", tags=["images"])


@router.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are accepted")

    content = await file.read()
    if len(content) > 100 * 1024 * 1024:  # 100MB 限制
        raise HTTPException(status_code=413, detail="File too large (max 100MB)")

    image_id, path = save_upload(content, file.filename or "upload.jpg")
    return {"image_id": image_id, "filename": file.filename, "size": len(content)}
