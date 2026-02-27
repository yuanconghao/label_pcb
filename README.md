# PCB 样本增强工作台

> 专为 SMT/PCB 检测模型训练设计的交互式数据增强工具

![demo](demo.png)

## 核心差异（vs 普通方案）

| 能力 | 本工具 | 普通 SD 方案 |
|------|--------|-------------|
| 元器件选取 | **SAM 一键点击自动分割** | 手画框/多边形 |
| 推理引擎 | 分级：OpenCV → LaMa → SD | 全量 SD，需要重型 GPU |
| PCB 背景修复 | **LaMa**（专为结构化背景优化）| SD（易产生伪影） |
| 增强类型 | 6 种（移除/烧毁/缺失/锡桥/偏移/替换）| 通用 inpainting |
| 导出格式 | **YOLO / COCO / VOC 自动标注** | 仅图片 |
| CPU 可用 | ✅ OpenCV + LaMa 均可 | ❌ 必须 GPU |

---

## 快速开始

### 1. 启动后端

```bash
cd backend

# 安装依赖
pip install -r requirements.txt

# 下载 SAM 模型（开发用 vit_b，375MB，速度最快）
python scripts/download_models.py --model vit_b

# 启动服务
uvicorn app.main:app --reload --port 8000
```

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
# 访问 http://localhost:5173
```

### 3. Docker 一键启动

```bash
# 需要先把 SAM 模型放入 backend/models/
docker compose up
```

---

## 推理引擎选择指南

```
场景                        推荐引擎
──────────────────────────────────────────────────
快速迭代/CPU 环境           OpenCV  (即时，无需模型)
元器件干净移除/背景修复      LaMa    (最佳选择，CPU 可用)
生成逼真缺陷（烧毁/锡桥）    SD + ControlNet (需要 GPU)
```

---

## 使用流程

1. **上传图片** — 左侧工具栏上传按钮
2. **选中元器件** — 默认"SAM 点击"模式，左键点前景、右键点背景，点击"确认分割"
   - 也可用矩形框/多边形手动选取
3. **选择增强类型** — 右侧面板选择（移除、烧毁、缺失等）
4. **选择引擎** — OpenCV(快)/LaMa(推荐)/SD(高质量)
5. **执行增强** — 点击"执行增强"按钮
6. **查看对比** — 原图 vs 增强图对比预览
7. **导出数据集** — 导出 YOLO/COCO 格式，自动携带标注

---

## 目录结构

```
pcb-augmentation-system/
├── frontend/            React + Vite + TypeScript + Konva.js
│   └── src/
│       ├── canvas/      画布核心（PCBCanvas.tsx）
│       ├── components/  工具栏、增强面板、预览
│       ├── store/       Zustand 状态管理
│       ├── api/         后端接口封装
│       └── utils/       Mask 生成工具
│
├── backend/             FastAPI + Python
│   └── app/
│       ├── api/routes/  images / sam / augment / export
│       ├── services/    SAM / LaMa / SD 推理服务
│       └── core/        配置
│
└── docker-compose.yml
```

---

## SAM 模型说明

| 版本 | 大小 | 速度 | 精度 | 推荐场景 |
|------|------|------|------|---------|
| vit_b | 375MB | 最快 | 良好 | 开发/CPU |
| vit_l | 1.2GB | 中等 | 较好 | GPU 服务器 |
| vit_h | 2.4GB | 较慢 | 最佳 | 生产精度优先 |

> LaMa 模型由 `simple-lama-inpainting` 自动下载，无需手动操作。

