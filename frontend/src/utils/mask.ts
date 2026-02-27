import type { Annotation, Point, BBox } from '../types'

/**
 * 将标注区域转换为后端所需的黑白 Mask (base64 PNG)
 * 白色(#fff) = 需要重绘的区域，黑色(#000) = 保留区域
 */
export function annotationToMaskBase64(
  ann: Annotation,
  imageWidth: number,
  imageHeight: number,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = imageWidth
  canvas.height = imageHeight
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, imageWidth, imageHeight)
  ctx.fillStyle = '#ffffff'

  if (ann.type === 'rect' && ann.bbox) {
    const { x, y, width, height } = ann.bbox
    ctx.fillRect(x, y, width, height)
  } else if (ann.type === 'polygon' && ann.points && ann.points.length > 2) {
    ctx.beginPath()
    ctx.moveTo(ann.points[0].x, ann.points[0].y)
    ann.points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.closePath()
    ctx.fill()
  } else if (ann.type === 'mask' && ann.maskDataUrl) {
    // SAM 返回的 mask 已经是正确格式，直接用
    const img = new Image()
    img.src = ann.maskDataUrl
    ctx.drawImage(img, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]
  }

  return canvas.toDataURL('image/png').split(',')[1]
}

/** 从 BBox 生成一个带 padding 的扩展框（避免 mask 边缘太贴合导致生成伪影） */
export function expandBBox(bbox: BBox, padding: number, imgW: number, imgH: number): BBox {
  return {
    x: Math.max(0, bbox.x - padding),
    y: Math.max(0, bbox.y - padding),
    width: Math.min(imgW - bbox.x + padding, bbox.width + padding * 2),
    height: Math.min(imgH - bbox.y + padding, bbox.height + padding * 2),
  }
}

/** 生成随机颜色（用于标注高亮） */
export function randomColor(): string {
  const colors = [
    '#ef4444', '#f97316', '#eab308', '#22c55e',
    '#06b6d4', '#8b5cf6', '#ec4899', '#f43f5e',
  ]
  return colors[Math.floor(Math.random() * colors.length)]
}

/** 将 Points 数组转换成 Konva 需要的扁平坐标数组 */
export function pointsToFlat(points: Point[]): number[] {
  return points.flatMap((p) => [p.x, p.y])
}

/** base64 → Blob，用于文件下载 */
export function base64ToBlob(base64: string, mimeType = 'image/png'): Blob {
  const byteString = atob(base64)
  const ab = new ArrayBuffer(byteString.length)
  const ia = new Uint8Array(ab)
  for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i)
  return new Blob([ab], { type: mimeType })
}

/** 将 File 对象转换为 dataURL */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/** 获取图片原始尺寸 */
export function getImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.src = dataUrl
  })
}
