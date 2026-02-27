"""
数据集导出服务
支持 YOLO / COCO / VOC 格式，增强图像自动携带标注信息
"""
import json
import zipfile
import io
from pathlib import Path
from PIL import Image
from app.core.config import settings
from app.services.image_store import load_image, get_image_path
import uuid


def export_dataset(
    image_ids: list[str],
    fmt: str,
    include_original: bool,
    jobs_by_image: dict,  # image_id -> list of jobs
) -> bytes:
    """
    将增强结果打包成 zip，返回 zip 文件内容

    Args:
        image_ids: 要导出的图片 id 列表
        fmt: 'yolo' | 'coco' | 'voc'
        include_original: 是否包含原图
        jobs_by_image: 每张图的增强任务列表（包含 result 路径）
    """
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        if fmt == "yolo":
            _export_yolo(zf, image_ids, include_original, jobs_by_image)
        elif fmt == "coco":
            _export_coco(zf, image_ids, include_original, jobs_by_image)

    buf.seek(0)
    return buf.read()


def _export_yolo(zf, image_ids, include_original, jobs_by_image):
    zf.writestr("data.yaml", _yolo_yaml())
    img_idx = 0

    for image_id in image_ids:
        try:
            orig_img, orig_path = load_image(image_id)
        except FileNotFoundError:
            continue

        if include_original:
            zf.write(orig_path, f"images/{img_idx:06d}.jpg")
            # 原图暂无标注，写空 txt
            zf.writestr(f"labels/{img_idx:06d}.txt", "")
            img_idx += 1

        # 增强后的图
        for job in jobs_by_image.get(image_id, []):
            if job.get("status") != "done" or not job.get("result_path"):
                continue
            result_path = Path(job["result_path"])
            if result_path.exists():
                zf.write(result_path, f"images/{img_idx:06d}.png")
                # 如果有 bbox 标注信息，写 YOLO 格式
                label_content = _make_yolo_label(job, orig_img.size)
                zf.writestr(f"labels/{img_idx:06d}.txt", label_content)
                img_idx += 1


def _yolo_yaml():
    return """# PCB Augmented Dataset
path: .
train: images
val: images

nc: 6
names:
  0: component_normal
  1: defect_burn
  2: defect_missing
  3: defect_bridge
  4: defect_shift
  5: component_replaced
"""


def _make_yolo_label(job: dict, img_size: tuple[int, int]) -> str:
    ann = job.get("annotation")
    if not ann or not ann.get("bbox"):
        return ""

    aug_type_to_class = {
        "remove": 0, "defect_burn": 1, "defect_missing": 2,
        "defect_bridge": 3, "defect_shift": 4, "replace": 5,
    }
    cls = aug_type_to_class.get(job.get("aug_type", "remove"), 0)

    bbox = ann["bbox"]
    w, h = img_size
    cx = (bbox["x"] + bbox["width"] / 2) / w
    cy = (bbox["y"] + bbox["height"] / 2) / h
    bw = bbox["width"] / w
    bh = bbox["height"] / h

    return f"{cls} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}\n"


def _export_coco(zf, image_ids, include_original, jobs_by_image):
    coco = {"images": [], "annotations": [], "categories": [
        {"id": i, "name": n} for i, n in enumerate([
            "component_normal", "defect_burn", "defect_missing",
            "defect_bridge", "defect_shift", "component_replaced",
        ])
    ]}

    img_id = 0
    ann_id = 0

    for image_id in image_ids:
        try:
            orig_img, orig_path = load_image(image_id)
        except FileNotFoundError:
            continue

        if include_original:
            w, h = orig_img.size
            coco["images"].append({"id": img_id, "file_name": f"{img_id:06d}.jpg",
                                   "width": w, "height": h})
            zf.write(orig_path, f"images/{img_id:06d}.jpg")
            img_id += 1

        for job in jobs_by_image.get(image_id, []):
            if job.get("status") != "done" or not job.get("result_path"):
                continue
            result_path = Path(job["result_path"])
            if not result_path.exists():
                continue
            res_img = Image.open(result_path)
            w, h = res_img.size
            coco["images"].append({"id": img_id, "file_name": f"{img_id:06d}.png",
                                   "width": w, "height": h})
            zf.write(result_path, f"images/{img_id:06d}.png")

            ann = job.get("annotation", {})
            if ann.get("bbox"):
                bbox = ann["bbox"]
                coco["annotations"].append({
                    "id": ann_id, "image_id": img_id,
                    "category_id": ["remove","defect_burn","defect_missing",
                                    "defect_bridge","defect_shift","replace"].index(
                        job.get("aug_type", "remove")),
                    "bbox": [bbox["x"], bbox["y"], bbox["width"], bbox["height"]],
                    "area": bbox["width"] * bbox["height"],
                    "iscrowd": 0,
                })
                ann_id += 1
            img_id += 1

    zf.writestr("annotations/instances.json", json.dumps(coco, indent=2))
