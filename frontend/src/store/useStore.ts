import { create } from 'zustand'
import type {
  ToolMode, ImageItem, Annotation, AugmentJob,
  AugmentationType, InpaintBackend, SAMClickPoint,
} from '../types'

interface AppState {
  // 当前工具
  toolMode: ToolMode
  setToolMode: (mode: ToolMode) => void

  // 图像列表
  images: ImageItem[]
  currentImageId: string | null
  addImage: (image: ImageItem) => void
  setCurrentImage: (id: string) => void
  getCurrentImage: () => ImageItem | null

  // 标注
  selectedAnnotationId: string | null
  setSelectedAnnotation: (id: string | null) => void
  addAnnotation: (imageId: string, ann: Annotation) => void
  removeAnnotation: (imageId: string, annId: string) => void
  updateAnnotationMask: (imageId: string, annId: string, maskDataUrl: string) => void

  // SAM 交互点
  samPoints: SAMClickPoint[]
  addSAMPoint: (pt: SAMClickPoint) => void
  clearSAMPoints: () => void

  // 增强配置
  augType: AugmentationType
  setAugType: (t: AugmentationType) => void
  inpaintBackend: InpaintBackend
  setInpaintBackend: (b: InpaintBackend) => void
  sdPrompt: string
  setSDPrompt: (p: string) => void

  // 任务列表
  addJob: (imageId: string, job: AugmentJob) => void
  updateJob: (imageId: string, jobId: string, patch: Partial<AugmentJob>) => void

  // 画布状态
  canvasScale: number
  setCanvasScale: (s: number) => void

  // 后端模型状态
  samAvailable: boolean | null   // null = 尚未查询
  setSamAvailable: (v: boolean) => void
}

export const useStore = create<AppState>((set, get) => ({
  toolMode: 'sam_click',
  setToolMode: (mode) => set({ toolMode: mode }),

  images: [],
  currentImageId: null,
  addImage: (image) =>
    set((s) => ({ images: [...s.images, image], currentImageId: image.id })),
  setCurrentImage: (id) => set({ currentImageId: id, selectedAnnotationId: null, samPoints: [] }),
  getCurrentImage: () => {
    const s = get()
    return s.images.find((img) => img.id === s.currentImageId) ?? null
  },

  selectedAnnotationId: null,
  setSelectedAnnotation: (id) => set({ selectedAnnotationId: id }),
  addAnnotation: (imageId, ann) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === imageId ? { ...img, annotations: [...img.annotations, ann] } : img,
      ),
      selectedAnnotationId: ann.id,
    })),
  removeAnnotation: (imageId, annId) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === imageId
          ? { ...img, annotations: img.annotations.filter((a) => a.id !== annId) }
          : img,
      ),
      selectedAnnotationId: null,
    })),
  updateAnnotationMask: (imageId, annId, maskDataUrl) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === imageId
          ? {
              ...img,
              annotations: img.annotations.map((a) =>
                a.id === annId ? { ...a, maskDataUrl, type: 'mask' as const } : a,
              ),
            }
          : img,
      ),
    })),

  samPoints: [],
  addSAMPoint: (pt) => set((s) => ({ samPoints: [...s.samPoints, pt] })),
  clearSAMPoints: () => set({ samPoints: [] }),

  augType: 'remove',
  setAugType: (t) => set({ augType: t }),
  inpaintBackend: 'lama',
  setInpaintBackend: (b) => set({ inpaintBackend: b }),
  sdPrompt: 'PCB board background, green solder mask, copper traces, no component',
  setSDPrompt: (p) => set({ sdPrompt: p }),

  addJob: (imageId, job) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === imageId ? { ...img, jobs: [...img.jobs, job] } : img,
      ),
    })),
  updateJob: (imageId, jobId, patch) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === imageId
          ? { ...img, jobs: img.jobs.map((j) => (j.id === jobId ? { ...j, ...patch } : j)) }
          : img,
      ),
    })),

  canvasScale: 1,
  setCanvasScale: (s) => set({ canvasScale: s }),

  samAvailable: null,
  setSamAvailable: (v) => set({ samAvailable: v }),
}))
