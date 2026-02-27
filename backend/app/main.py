from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.routes import images, sam, augment, export, models

app = FastAPI(
    title="PCB 样本增强工作台 API",
    description="PCB Data Augmentation Workbench — SAM + LaMa + SD Inpainting",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(images.router, prefix="/api")
app.include_router(sam.router, prefix="/api")
app.include_router(augment.router, prefix="/api")
app.include_router(export.router, prefix="/api")
app.include_router(models.router, prefix="/api")


@app.get("/")
async def root():
    return {
        "service": "PCB Augmentation Workbench",
        "docs": "/docs",
        "status": "ok",
    }
