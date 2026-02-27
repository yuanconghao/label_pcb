#!/usr/bin/env python3
"""
一键下载所需模型权重
运行: python scripts/download_models.py [--model vit_b|vit_l|vit_h]
"""
import argparse
import urllib.request
import sys
from pathlib import Path

SAM_MODELS = {
    "vit_b": {
        "url": "https://dl.fbaipublicfiles.com/segment_anything/sam_vit_b_01ec64.pth",
        "size": "375 MB",
        "note": "最小最快，开发/CPU 用",
    },
    "vit_l": {
        "url": "https://dl.fbaipublicfiles.com/segment_anything/sam_vit_l_0b3195.pth",
        "size": "1.2 GB",
        "note": "中等，平衡速度与精度",
    },
    "vit_h": {
        "url": "https://dl.fbaipublicfiles.com/segment_anything/sam_vit_h_4b8939.pth",
        "size": "2.4 GB",
        "note": "最大最准，生产 GPU 用",
    },
}


def download_with_progress(url: str, dest: Path):
    def reporthook(block_num, block_size, total_size):
        if total_size > 0:
            pct = min(block_num * block_size / total_size * 100, 100)
            bar = "█" * int(pct / 2) + "░" * (50 - int(pct / 2))
            print(f"\r  [{bar}] {pct:.1f}%", end="", flush=True)

    urllib.request.urlretrieve(url, str(dest), reporthook)
    print()  # newline after progress bar


def main():
    parser = argparse.ArgumentParser(description="Download PCB Augmentation Workbench models")
    parser.add_argument("--model", choices=["vit_b", "vit_l", "vit_h"], default="vit_b",
                        help="SAM model size (default: vit_b for development)")
    args = parser.parse_args()

    models_dir = Path(__file__).parent.parent / "models"
    models_dir.mkdir(exist_ok=True)

    info = SAM_MODELS[args.model]
    filename = info["url"].split("/")[-1]
    dest = models_dir / filename

    print(f"\n📦 SAM {args.model.upper()} ({info['size']}) — {info['note']}")

    if dest.exists():
        print(f"  ✓ Already downloaded: {dest}")
    else:
        print(f"  Downloading from Meta AI...")
        try:
            download_with_progress(info["url"], dest)
            print(f"  ✓ Saved to: {dest}")
        except Exception as e:
            print(f"  ✗ Download failed: {e}", file=sys.stderr)
            sys.exit(1)

    # 提示更新 .env
    env_file = Path(__file__).parent.parent / ".env"
    env_content = f"SAM_MODEL_TYPE={args.model}\nSAM_CHECKPOINT=models/{filename}\n"
    env_file.write_text(env_content)
    print(f"\n  .env updated: SAM_CHECKPOINT=models/{filename}")
    print("\n  Now start the backend:")
    print("  cd backend && uvicorn app.main:app --reload\n")


if __name__ == "__main__":
    main()
