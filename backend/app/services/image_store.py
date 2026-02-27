"""
简单的图片存储服务 — 生产环境可替换为 S3/OSS
"""
import uuid
from pathlib import Path
from PIL import Image
import numpy as np
from app.core.config import settings


def save_upload(file_bytes: bytes, filename: str) -> tuple[str, Path]:
    """保存上传图片，返回 (image_id, path)"""
    image_id = str(uuid.uuid4())
    suffix = Path(filename).suffix or ".jpg"
    dest = settings.UPLOAD_DIR / f"{image_id}{suffix}"
    dest.write_bytes(file_bytes)
    return image_id, dest


def load_image(image_id: str) -> tuple[Image.Image, Path]:
    """根据 image_id 加载图片"""
    matches = list(settings.UPLOAD_DIR.glob(f"{image_id}.*"))
    if not matches:
        raise FileNotFoundError(f"Image not found: {image_id}")
    path = matches[0]
    return Image.open(path).convert("RGB"), path


def save_result(image_id: str, result: Image.Image, suffix: str = "") -> str:
    """保存增强结果，返回 result_id"""
    result_id = str(uuid.uuid4())
    dest = settings.RESULT_DIR / f"{image_id}_{result_id}{suffix}.png"
    result.save(dest, "PNG")
    return result_id


def get_image_path(image_id: str) -> Path:
    matches = list(settings.UPLOAD_DIR.glob(f"{image_id}.*"))
    if not matches:
        raise FileNotFoundError(f"Image not found: {image_id}")
    return matches[0]
