import { MousePointer2, Square, Pentagon, Crosshair, Upload, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { ToolMode } from '../types'
import { fileToDataUrl, getImageSize } from '../utils/mask'
import { uploadImage } from '../api'
import toast from 'react-hot-toast'
import type { ImageItem } from '../types'
import { uuid } from '../utils/uuid'
import clsx from 'clsx'

const TOOLS: { mode: ToolMode; icon: React.ReactNode; label: string; tip: string }[] = [
  { mode: 'sam_click', icon: <Crosshair size={16} />,     label: 'SAM',   tip: '智能点击分割（推荐）' },
  { mode: 'rect',      icon: <Square size={16} />,        label: '矩形',  tip: '矩形选框' },
  { mode: 'polygon',   icon: <Pentagon size={16} />,      label: '多边形',tip: '多边形选框（双击完成）' },
  { mode: 'select',    icon: <MousePointer2 size={16} />, label: '移动',  tip: '拖拽/平移画布' },
]

const ZOOM_BTNS = [
  { tip: '放大', icon: <ZoomIn size={15} /> },
  { tip: '缩小', icon: <ZoomOut size={15} /> },
  { tip: '重置', icon: <RotateCcw size={14} /> },
]

export function Toolbar() {
  const { toolMode, setToolMode, addImage, setCanvasScale, canvasScale, clearSAMPoints, samAvailable } = useStore()

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const toastId = toast.loading('上传图片中...')
    try {
      const dataUrl = await fileToDataUrl(file)
      const { width, height } = await getImageSize(dataUrl)
      let serverId: string
      try { const res = await uploadImage(file); serverId = res.image_id }
      catch { serverId = uuid() }
      const item: ImageItem = { id: serverId, filename: file.name, dataUrl, width, height, annotations: [], jobs: [] }
      addImage(item)
      toast.success(`已加载: ${file.name}`, { id: toastId })
    } catch { toast.error('上传失败', { id: toastId }) }
    e.target.value = ''
  }

  const zoomFns = [
    () => setCanvasScale(Math.min(canvasScale * 1.2, 8)),
    () => setCanvasScale(Math.max(canvasScale / 1.2, 0.1)),
    () => setCanvasScale(1),
  ]

  return (
    <div className="w-14 bg-surface-panel border-r border-border flex flex-col items-center pt-3 pb-3 gap-1"
      style={{ boxShadow: '1px 0 0 #dde0eb' }}>

      {/* 上传 — 强调色实底 */}
      <label title="上传 PCB 图片" className="tb-btn tb-btn-upload cursor-pointer mb-1">
        <Upload size={16} />
        <span className="tb-label">上传</span>
        <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
      </label>

      <div className="w-8 h-px bg-border my-1" />

      {/* 工具 — 非激活有明确的卡片外观 */}
      {TOOLS.map((t) => {
        const active = toolMode === t.mode
        const isSAM = t.mode === 'sam_click'
        const samMissing = isSAM && samAvailable === false
        const tip = samMissing
          ? 'SAM 未安装（需下载模型）— 请改用矩形或多边形工具'
          : t.tip
        return (
          <button key={t.mode} title={tip}
            onClick={() => { setToolMode(t.mode); if (!isSAM) clearSAMPoints() }}
            className={clsx('tb-btn relative', active ? 'tb-btn-active' : 'tb-btn-idle')}
          >
            {t.icon}
            <span className="tb-label">{t.label}</span>
            {/* 红点警告：SAM 模型未安装 */}
            {samMissing && (
              <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-warn border border-white" />
            )}
          </button>
        )
      })}

      <div className="flex-1" />
      <div className="w-8 h-px bg-border mb-1" />

      {/* 缩放 */}
      {ZOOM_BTNS.map((b, i) => (
        <button key={b.tip} title={b.tip} onClick={zoomFns[i]} className="tb-btn tb-btn-ghost">
          {b.icon}
        </button>
      ))}
    </div>
  )
}
