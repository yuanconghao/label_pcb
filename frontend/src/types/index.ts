export type ToolMode = 'select' | 'rect' | 'polygon' | 'brush' | 'sam_click'

export type AugmentationType =
  | 'remove'        // 移除元器件，填充 PCB 背景
  | 'defect_burn'   // 模拟烧毁缺陷
  | 'defect_missing'// 模拟焊盘缺失
  | 'defect_bridge' // 模拟锡桥（短路）
  | 'defect_shift'  // 模拟元器件偏移
  | 'replace'       // 替换为其他元器件

export type InpaintBackend = 'opencv' | 'lama' | 'sd'

export interface Point {
  x: number
  y: number
}

export interface BBox {
  x: number
  y: number
  width: number
  height: number
}

export interface Annotation {
  id: string
  type: 'rect' | 'polygon' | 'mask'
  bbox?: BBox
  points?: Point[]
  maskDataUrl?: string  // SAM 输出的精确 mask
  label?: string
  color: string
}

export interface AugmentJob {
  id: string
  sourceImageId: string
  annotation: Annotation
  augType: AugmentationType
  backend: InpaintBackend
  prompt?: string       // SD Inpainting 的文本提示
  status: 'pending' | 'processing' | 'done' | 'failed'
  resultImageUrl?: string
  resultMaskUrl?: string
  accepted?: boolean
}

export interface ImageItem {
  id: string
  filename: string
  dataUrl: string
  width: number
  height: number
  annotations: Annotation[]
  jobs: AugmentJob[]
}

export interface SAMClickPoint {
  x: number
  y: number
  label: 1 | 0  // 1=前景点, 0=背景点
}

export interface ExportConfig {
  format: 'yolo' | 'coco' | 'voc'
  includeOriginal: boolean
  includeAugmented: boolean
  outputDir: string
}
