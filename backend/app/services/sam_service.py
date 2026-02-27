"""
SAM (Segment Anything Model) 服务
- 支持点击式自动分割，用户只需点击元器件，自动获得精确 mask
- 比手动画框/多边形效率高 10 倍
"""
import numpy as np
from PIL import Image
import base64
import io
import logging
from typing import Optional
from app.core.config import settings

logger = logging.getLogger(__name__)

# 延迟加载，避免启动时报错
_sam_predictor = None


def _load_sam():
    global _sam_predictor
    if _sam_predictor is not None:
        return _sam_predictor

    checkpoint = settings.SAM_CHECKPOINT
    if not checkpoint.exists():
        logger.warning(
            f"SAM checkpoint not found at {checkpoint}. "
            "Download from: https://dl.fbaipublicfiles.com/segment_anything/sam_vit_h_4b8939.pth"
        )
        return None

    try:
        from segment_anything import sam_model_registry, SamPredictor
        sam = sam_model_registry[settings.SAM_MODEL_TYPE](checkpoint=str(checkpoint))
        sam.eval()
        # 如果有 CUDA，使用 GPU 加速
        try:
            import torch
            device = "cuda" if torch.cuda.is_available() else "cpu"
            sam.to(device)
            logger.info(f"SAM loaded on {device}")
        except ImportError:
            logger.info("torch not available, SAM running on CPU")
        _sam_predictor = SamPredictor(sam)
        return _sam_predictor
    except ImportError:
        logger.warning("segment-anything not installed. Run: pip install git+https://github.com/facebookresearch/segment-anything.git")
        return None


def is_available() -> bool:
    return _load_sam() is not None


def segment(
    image: Image.Image,
    points: list[dict],  # [{"x": int, "y": int, "label": 0|1}]
) -> tuple[str, list[int]]:
    """
    使用 SAM 对图片进行点击式分割

    Args:
        image: PIL Image (RGB)
        points: 前景/背景点列表，label=1 为前景（元器件），label=0 为背景

    Returns:
        (mask_b64, bbox) — mask 为 base64 PNG，bbox 为 [x1,y1,x2,y2]
    """
    predictor = _load_sam()
    if predictor is None:
        raise RuntimeError("SAM model not available")

    img_array = np.array(image)
    predictor.set_image(img_array)

    input_points = np.array([[p["x"], p["y"]] for p in points])
    input_labels = np.array([p["label"] for p in points])

    masks, scores, _ = predictor.predict(
        point_coords=input_points,
        point_labels=input_labels,
        multimask_output=True,
    )

    # 取置信度最高的 mask
    best_mask = masks[np.argmax(scores)]  # shape: (H, W), bool

    # 转换为黑白图 (白=目标区域)
    mask_img = Image.fromarray((best_mask * 255).astype(np.uint8), mode="L")

    # 计算 bbox
    rows = np.any(best_mask, axis=1)
    cols = np.any(best_mask, axis=0)
    y1, y2 = np.where(rows)[0][[0, -1]]
    x1, x2 = np.where(cols)[0][[0, -1]]

    # 编码为 base64
    buf = io.BytesIO()
    mask_img.save(buf, format="PNG")
    mask_b64 = base64.b64encode(buf.getvalue()).decode()

    return mask_b64, [int(x1), int(y1), int(x2), int(y2)]
