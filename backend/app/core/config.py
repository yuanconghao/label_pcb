from pydantic_settings import BaseSettings
from pathlib import Path


class Settings(BaseSettings):
    # 服务配置
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    # 文件存储
    UPLOAD_DIR: Path = Path("data/uploads")
    RESULT_DIR: Path = Path("data/results")
    EXPORT_DIR: Path = Path("data/exports")

    # SAM 模型配置
    SAM_CHECKPOINT: Path = Path("models/sam_vit_b_01ec64.pth")
    SAM_MODEL_TYPE: str = "vit_b"  # vit_h / vit_l / vit_b (b 最小最快)

    # LaMa 配置 (simple-lama-inpainting 自动下载模型)
    LAMA_ENABLED: bool = True

    # Stable Diffusion 配置 (可选)
    SD_ENABLED: bool = False
    SD_MODEL_ID: str = "runwayml/stable-diffusion-inpainting"
    SD_DEVICE: str = "cuda"  # cuda / cpu / mps

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()

# 确保目录存在
for d in [settings.UPLOAD_DIR, settings.RESULT_DIR, settings.EXPORT_DIR]:
    d.mkdir(parents=True, exist_ok=True)
