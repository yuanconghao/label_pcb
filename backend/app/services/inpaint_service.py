"""
分级推理架构 — 三种修复引擎：
  Tier 1: OpenCV 纹理合成 (即时，无需 GPU，适合快速迭代)
  Tier 2: LaMa          (深度修复，CPU 可用，最适合背景重建)
  Tier 3: SD Inpainting  (最高质量，需要 GPU，适合缺陷生成)
"""
import numpy as np
from PIL import Image, ImageFilter
import base64
import io
import logging
import cv2
from typing import Optional

logger = logging.getLogger(__name__)

# 延迟加载大模型
_lama_model = None
_sd_pipeline = None


# ─────────────────────────────────────────────────────────────────────────────
# Tier 1: OpenCV — 即时，无需任何模型
# ─────────────────────────────────────────────────────────────────────────────

def _inpaint_opencv(image: Image.Image, mask: Image.Image, aug_type: str) -> Image.Image:
    """
    使用 OpenCV Telea/NS 算法进行纹理修复
    对 PCB 背景（均匀绿色+规则铜线）效果尚可
    """
    img_np = np.array(image)
    mask_np = np.array(mask.convert("L"))

    # 对 mask 稍作膨胀，避免边缘残留
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask_dilated = cv2.dilate(mask_np, kernel, iterations=2)
    mask_bin = (mask_dilated > 128).astype(np.uint8) * 255

    if aug_type in ("defect_burn", "defect_missing"):
        # 烧毁/缺失：先修复背景，再叠加效果纹理
        result = cv2.inpaint(img_np, mask_bin, inpaintRadius=5, flags=cv2.INPAINT_TELEA)
        if aug_type == "defect_burn":
            result = _apply_burn_effect(result, mask_bin)
    else:
        result = cv2.inpaint(img_np, mask_bin, inpaintRadius=5, flags=cv2.INPAINT_TELEA)

    return Image.fromarray(result)


def _apply_burn_effect(img_np: np.ndarray, mask_bin: np.ndarray) -> np.ndarray:
    """叠加烧毁效果：深棕/黑色焦痕 + 随机噪点"""
    result = img_np.copy()
    burn_area = mask_bin > 128

    # 焦痕底色（深棕偏黑）
    burn_color = np.array([15, 8, 3], dtype=np.float32)
    noise = np.random.normal(0, 12, img_np.shape).astype(np.float32)

    for c in range(3):
        result[:, :, c] = np.where(
            burn_area,
            np.clip(burn_color[c] + noise[:, :, c], 0, 255),
            result[:, :, c],
        )

    # 边缘做轻微模糊，增加真实感
    result_pil = Image.fromarray(result.astype(np.uint8))
    blurred = result_pil.filter(ImageFilter.GaussianBlur(radius=1))
    blurred_np = np.array(blurred)

    for c in range(3):
        result[:, :, c] = np.where(burn_area, blurred_np[:, :, c], result[:, :, c])

    return result.astype(np.uint8)


# ─────────────────────────────────────────────────────────────────────────────
# Tier 2: LaMa — 深度修复，对结构化背景效果最佳
# ─────────────────────────────────────────────────────────────────────────────

def _load_lama():
    global _lama_model
    if _lama_model is not None:
        return _lama_model
    try:
        from simple_lama_inpainting import SimpleLama
        _lama_model = SimpleLama()
        logger.info("LaMa model loaded")
        return _lama_model
    except ImportError:
        logger.warning("simple-lama-inpainting not installed. Run: pip install simple-lama-inpainting")
        return None
    except Exception as e:
        logger.error(f"Failed to load LaMa: {e}")
        return None


def _inpaint_lama(image: Image.Image, mask: Image.Image, aug_type: str) -> Image.Image:
    model = _load_lama()
    if model is None:
        logger.warning("LaMa unavailable, falling back to OpenCV")
        return _inpaint_opencv(image, mask, aug_type)

    mask_bin = mask.convert("L").point(lambda x: 255 if x > 128 else 0)
    result = model(image, mask_bin)

    # 对缺陷类型做后处理
    if aug_type == "defect_burn":
        result_np = _apply_burn_effect(np.array(result), np.array(mask_bin))
        result = Image.fromarray(result_np)
    elif aug_type == "defect_bridge":
        result = _apply_bridge_effect(image, result, mask_bin)

    return result


def _apply_bridge_effect(
    original: Image.Image, inpainted: Image.Image, mask: Image.Image
) -> Image.Image:
    """锡桥效果：在 mask 区域绘制金属光泽的锡连线"""
    result = np.array(inpainted)
    mask_np = np.array(mask)
    orig_np = np.array(original)

    # 取 mask 区域中心，绘制锡色（银灰）条纹
    ys, xs = np.where(mask_np > 128)
    if len(xs) == 0:
        return inpainted

    # 锡桥：用椭圆近似
    cx, cy = int(xs.mean()), int(ys.mean())
    rx = max(int((xs.max() - xs.min()) // 2), 3)
    ry = max(int((ys.max() - ys.min()) // 4), 2)

    solder_color = (200, 195, 185)  # 锡色
    cv2_result = result.copy()
    cv2.ellipse(cv2_result, (cx, cy), (rx, ry), 0, 0, 360, solder_color, -1)

    # 只在 mask 内应用
    for c in range(3):
        result[:, :, c] = np.where(mask_np > 128, cv2_result[:, :, c], result[:, :, c])

    return Image.fromarray(result)


# ─────────────────────────────────────────────────────────────────────────────
# Tier 3: Stable Diffusion + ControlNet
# ─────────────────────────────────────────────────────────────────────────────

def _load_sd():
    global _sd_pipeline
    if _sd_pipeline is not None:
        return _sd_pipeline

    from app.core.config import settings
    if not settings.SD_ENABLED:
        return None

    try:
        import torch
        from diffusers import StableDiffusionInpaintPipeline, ControlNetModel
        from diffusers import StableDiffusionControlNetInpaintPipeline

        # ControlNet (Canny) — 约束模型按原有铜线走线生成
        controlnet = ControlNetModel.from_pretrained(
            "lllyasviel/sd-controlnet-canny",
            torch_dtype=torch.float16,
        )
        pipe = StableDiffusionControlNetInpaintPipeline.from_pretrained(
            settings.SD_MODEL_ID,
            controlnet=controlnet,
            torch_dtype=torch.float16,
        )
        pipe.to(settings.SD_DEVICE)
        pipe.enable_xformers_memory_efficient_attention()
        _sd_pipeline = pipe
        logger.info(f"SD+ControlNet pipeline loaded on {settings.SD_DEVICE}")
        return _sd_pipeline
    except Exception as e:
        logger.error(f"Failed to load SD pipeline: {e}")
        return None


def _inpaint_sd(
    image: Image.Image, mask: Image.Image, prompt: str, aug_type: str
) -> Image.Image:
    import cv2 as cv2_inner
    pipe = _load_sd()
    if pipe is None:
        logger.warning("SD pipeline unavailable, falling back to LaMa")
        return _inpaint_lama(image, mask, aug_type)

    import torch
    import numpy as np_inner

    # 用 Canny 提取边缘（ControlNet 输入）
    img_np = np_inner.array(image)
    edges = cv2_inner.Canny(img_np, 100, 200)
    control_image = Image.fromarray(edges).convert("RGB")

    mask_bin = mask.convert("L").point(lambda x: 255 if x > 128 else 0)

    # 调整至 512x512（SD 标准尺寸），生成后 resize 回来
    orig_size = image.size
    img_512 = image.resize((512, 512))
    mask_512 = mask_bin.resize((512, 512))
    ctrl_512 = control_image.resize((512, 512))

    with torch.autocast("cuda"):
        result = pipe(
            prompt=prompt,
            negative_prompt="blurry, artifacts, distorted, unrealistic",
            image=img_512,
            mask_image=mask_512,
            control_image=ctrl_512,
            num_inference_steps=30,
            guidance_scale=7.5,
            controlnet_conditioning_scale=0.8,
        ).images[0]

    return result.resize(orig_size, Image.LANCZOS)


# ─────────────────────────────────────────────────────────────────────────────
# 统一入口
# ─────────────────────────────────────────────────────────────────────────────

def run_inpaint(
    image: Image.Image,
    mask_b64: str,
    aug_type: str,
    backend: str,
    prompt: str = "",
) -> str:
    """
    执行图像增强，返回 base64 编码的结果图

    Args:
        image: 原始 PIL Image
        mask_b64: base64 编码的黑白 mask（白=重绘区域）
        aug_type: 增强类型
        backend: 'opencv' | 'lama' | 'sd'
        prompt: SD 模式的文本提示
    """
    # 解码 mask
    mask_bytes = base64.b64decode(mask_b64)
    mask = Image.open(io.BytesIO(mask_bytes)).convert("L")

    # 确保尺寸匹配
    if mask.size != image.size:
        mask = mask.resize(image.size, Image.NEAREST)

    # 分级推理
    if backend == "opencv":
        result = _inpaint_opencv(image, mask, aug_type)
    elif backend == "lama":
        result = _inpaint_lama(image, mask, aug_type)
    elif backend == "sd":
        default_prompt = prompt or "PCB board, green solder mask, copper traces, no component, professional electronics"
        result = _inpaint_sd(image, mask, default_prompt, aug_type)
    else:
        raise ValueError(f"Unknown backend: {backend}")

    # 编码结果
    buf = io.BytesIO()
    result.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()
