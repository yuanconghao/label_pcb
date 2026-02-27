from fastapi import APIRouter
from app.services import sam_service
from app.core.config import settings

router = APIRouter(prefix="/models", tags=["models"])


@router.get("/status")
async def model_status():
    lama_ok = False
    try:
        from simple_lama_inpainting import SimpleLama
        lama_ok = True
    except ImportError:
        pass

    sd_ok = False
    try:
        if settings.SD_ENABLED:
            import diffusers
            sd_ok = True
    except ImportError:
        pass

    return {
        "sam": sam_service.is_available(),
        "lama": lama_ok,
        "sd": sd_ok,
        "sam_checkpoint_exists": settings.SAM_CHECKPOINT.exists(),
        "sam_checkpoint_path": str(settings.SAM_CHECKPOINT),
    }
