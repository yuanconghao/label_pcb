import { useState } from 'react'
import { Wand2, Trash2, Download, ChevronDown, Package } from 'lucide-react'
import { useStore } from '../store/useStore'
import { augmentRegion, exportDataset } from '../api'
import { annotationToMaskBase64, base64ToBlob } from '../utils/mask'
import { uuid } from '../utils/uuid'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import type { AugmentationType, InpaintBackend } from '../types'

const AUG_TYPES: { value: AugmentationType; label: string; desc: string; dot: string; activeBg: string }[] = [
  { value: 'remove',         label: '移除元件', desc: '重建背景',   dot: 'bg-sky-500',    activeBg: 'bg-sky-50 border-sky-300 text-sky-700' },
  { value: 'defect_burn',    label: '烧毁缺陷', desc: '焦痕外观',  dot: 'bg-orange-500', activeBg: 'bg-orange-50 border-orange-300 text-orange-700' },
  { value: 'defect_missing', label: '缺失缺陷', desc: '元件漏装',  dot: 'bg-red-500',    activeBg: 'bg-red-50 border-red-300 text-red-700' },
  { value: 'defect_bridge',  label: '锡桥缺陷', desc: '引脚短路',  dot: 'bg-yellow-500', activeBg: 'bg-yellow-50 border-yellow-300 text-yellow-700' },
  { value: 'defect_shift',   label: '偏移缺陷', desc: '贴装偏移',  dot: 'bg-violet-500', activeBg: 'bg-violet-50 border-violet-300 text-violet-700' },
  { value: 'replace',        label: '替换元件', desc: '同类替换',  dot: 'bg-emerald-500',activeBg: 'bg-emerald-50 border-emerald-300 text-emerald-700' },
]

const BACKENDS: { value: InpaintBackend; label: string; desc: string; badge: string; badgeCls: string }[] = [
  { value: 'opencv', label: 'OpenCV',        desc: '即时，无需 GPU',     badge: '极快', badgeCls: 'bg-sky-100 text-sky-700 border-sky-200' },
  { value: 'lama',   label: 'LaMa',          desc: '深度修复，CPU 可用', badge: '推荐', badgeCls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  { value: 'sd',     label: 'SD+ControlNet', desc: '最高质量，需 GPU',   badge: 'GPU',  badgeCls: 'bg-violet-100 text-violet-700 border-violet-200' },
]

export function AugmentPanel() {
  const {
    getCurrentImage, selectedAnnotationId, removeAnnotation,
    augType, setAugType, inpaintBackend, setInpaintBackend,
    sdPrompt, setSDPrompt, addJob, updateJob,
  } = useStore()

  const image = getCurrentImage()
  const selectedAnn = image?.annotations.find((a) => a.id === selectedAnnotationId)
  const [showSDPrompt, setShowSDPrompt] = useState(false)
  const [running, setRunning] = useState(false)

  const handleRun = async () => {
    if (!image || !selectedAnn) { toast.error('请先选中一个标注区域'); return }
    setRunning(true)
    const jobId = uuid()
    const maskB64 = annotationToMaskBase64(selectedAnn, image.width, image.height)
    addJob(image.id, { id: jobId, sourceImageId: image.id, annotation: selectedAnn, augType, backend: inpaintBackend, prompt: inpaintBackend === 'sd' ? sdPrompt : undefined, status: 'processing' })
    const toastId = toast.loading(`${AUG_TYPES.find(t => t.value === augType)?.label} 处理中...`)
    try {
      const { result_b64 } = await augmentRegion({ image_id: image.id, mask_b64: maskB64, aug_type: augType, backend: inpaintBackend, prompt: sdPrompt })
      updateJob(image.id, jobId, { status: 'done', resultImageUrl: `data:image/png;base64,${result_b64}` })
      toast.success('增强完成', { id: toastId })
    } catch {
      updateJob(image.id, jobId, { status: 'failed' })
      toast.error('增强失败，请检查后端服务', { id: toastId })
    } finally { setRunning(false) }
  }

  const handleExport = async () => {
    if (!image) return
    const toastId = toast.loading('准备导出数据集...')
    try {
      const { download_url } = await exportDataset({ image_ids: [image.id], format: 'yolo', include_original: true })
      toast.success('数据集已准备就绪', { id: toastId })
      window.open(download_url, '_blank')
    } catch { toast.error('导出失败', { id: toastId }) }
  }

  const doneJobs = image?.jobs.filter(j => j.status === 'done') ?? []
  const latestDoneJob = doneJobs.length > 0 ? doneJobs[doneJobs.length - 1] : null

  const handleDownloadResult = () => {
    if (!latestDoneJob?.resultImageUrl) return
    const blob = base64ToBlob(latestDoneJob.resultImageUrl.split(',')[1])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `augmented_${Date.now()}.png`
    a.click()
  }

  return (
    <div className="w-[272px] bg-surface-panel border-l border-border flex flex-col overflow-hidden"
      style={{ boxShadow: '-1px 0 0 #dde0eb' }}>

      {/* 面板标题 */}
      <div className="px-4 pt-3.5 pb-3 border-b border-border bg-surface-raised">
        <h2 className="font-bold text-sm text-ink">增强控制台</h2>
        <p className="text-ink-muted text-[11px] mt-0.5">选中区域 → 选类型 → 执行增强</p>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">

        {/* ── 选中区域 ── */}
        <section>
          <p className="panel-label">选中区域</p>
          {selectedAnn ? (
            <div className="flex items-center justify-between bg-accent-light border border-accent-border rounded-xl px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 border-2 border-white shadow-sm"
                  style={{ background: selectedAnn.color }} />
                <span className="text-accent font-semibold text-sm">
                  {selectedAnn.type === 'mask' ? 'SAM 分割' : selectedAnn.type === 'rect' ? '矩形框' : '多边形'}
                </span>
                {selectedAnn.bbox && (
                  <span className="text-accent/70 text-xs font-mono bg-accent/10 px-1.5 py-0.5 rounded">
                    {Math.round(selectedAnn.bbox.width)}×{Math.round(selectedAnn.bbox.height)}
                  </span>
                )}
              </div>
              <button onClick={() => image && removeAnnotation(image.id, selectedAnn.id)}
                className="p-1.5 rounded-lg text-bad hover:bg-bad-light transition-colors">
                <Trash2 size={13} />
              </button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-border-strong rounded-xl px-3 py-3.5 text-center bg-surface-raised">
              <p className="text-ink-muted text-xs font-medium">未选中区域</p>
              <p className="text-ink-muted/70 text-[10px] mt-0.5">在画布中点击元器件或框选</p>
            </div>
          )}
        </section>

        {/* ── 增强类型 ── */}
        <section>
          <p className="panel-label">增强类型</p>
          <div className="grid grid-cols-2 gap-1.5">
            {AUG_TYPES.map((t) => {
              const active = augType === t.value
              return (
                <button key={t.value} onClick={() => setAugType(t.value)}
                  className={clsx(
                    'flex items-start gap-2 px-2.5 py-2.5 rounded-xl text-left border-2 transition-all',
                    active
                      ? t.activeBg
                      : 'bg-surface-raised border-border text-ink-secondary hover:border-border-strong hover:bg-white',
                  )}
                >
                  <span className={clsx('w-2 h-2 rounded-full flex-shrink-0 mt-[3px]', t.dot)} />
                  <div className="min-w-0">
                    <p className={clsx('text-[11px] font-bold leading-tight', active ? '' : 'text-ink')}>
                      {t.label}
                    </p>
                    <p className={clsx('text-[10px] leading-tight mt-0.5 truncate', active ? 'opacity-80' : 'text-ink-muted')}>
                      {t.desc}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* ── 推理引擎 ── */}
        <section>
          <p className="panel-label">推理引擎</p>
          <div className="space-y-1.5">
            {BACKENDS.map((b) => {
              const active = inpaintBackend === b.value
              return (
                <button key={b.value}
                  onClick={() => { setInpaintBackend(b.value); setShowSDPrompt(b.value === 'sd') }}
                  className={clsx(
                    'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left border-2 transition-all',
                    active
                      ? 'bg-accent-light border-accent text-accent'
                      : 'bg-surface-raised border-border hover:border-border-strong hover:bg-white',
                  )}
                >
                  <div>
                    <p className={clsx('text-sm font-bold', active ? 'text-accent' : 'text-ink')}>{b.label}</p>
                    <p className={clsx('text-[10px]', active ? 'text-accent/70' : 'text-ink-muted')}>{b.desc}</p>
                  </div>
                  <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded-full border', b.badgeCls)}>
                    {b.badge}
                  </span>
                </button>
              )
            })}
          </div>
          {inpaintBackend === 'sd' && (
            <div className="mt-2">
              <button onClick={() => setShowSDPrompt(!showSDPrompt)}
                className="flex items-center gap-1 text-xs text-ink-secondary hover:text-ink font-semibold mt-1">
                <ChevronDown size={12} className={clsx('transition-transform', showSDPrompt && 'rotate-180')} />
                SD 提示词
              </button>
              {showSDPrompt && (
                <textarea value={sdPrompt} onChange={(e) => setSDPrompt(e.target.value)} rows={3}
                  className="mt-2 w-full bg-surface-raised border-2 border-border rounded-xl px-3 py-2 text-ink text-xs resize-none focus:outline-none focus:border-accent"
                  placeholder="输入 SD 生成提示词..." />
              )}
            </div>
          )}
        </section>

        {/* ── 历史记录 ── */}
        {image && image.jobs.length > 0 && (
          <section>
            <p className="panel-label">增强历史</p>
            <div className="space-y-1">
              {image.jobs.slice(-5).reverse().map((job) => (
                <div key={job.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-raised border border-border">
                  <span className={clsx('w-1.5 h-1.5 rounded-full flex-shrink-0',
                    job.status === 'done' ? 'bg-ok' : job.status === 'failed' ? 'bg-bad' :
                    job.status === 'processing' ? 'bg-warn animate-pulse' : 'bg-ink-muted',
                  )} />
                  <span className="text-ink-secondary text-xs flex-1 truncate font-medium">
                    {AUG_TYPES.find(t => t.value === job.augType)?.label} · {job.backend}
                  </span>
                  <span className={clsx('text-[10px] font-bold',
                    job.status === 'done' ? 'text-ok' : job.status === 'failed' ? 'text-bad' : 'text-ink-muted'
                  )}>
                    {job.status === 'done' ? '完成' : job.status === 'failed' ? '失败' : job.status === 'processing' ? '处理中' : '等待'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── 底部操作区 ── */}
      <div className="px-3.5 py-3 border-t border-border bg-surface-raised space-y-2">
        {/* 主操作 */}
        <button onClick={handleRun} disabled={!selectedAnn || running}
          className={clsx(
            'w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm transition-all',
            selectedAnn && !running
              ? 'bg-accent hover:bg-accent-hover text-white'
              : 'bg-border text-ink-muted cursor-not-allowed',
          )}
          style={selectedAnn && !running ? { boxShadow: '0 2px 10px rgba(79,94,245,0.35)' } : undefined}
        >
          <Wand2 size={15} className={clsx(running && 'animate-spin')} />
          {running ? '生成中...' : '执行增强'}
        </button>

        {/* 次要操作行 */}
        <div className="flex gap-2">
          {latestDoneJob && (
            <button onClick={handleDownloadResult}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-ok-light text-ok border border-ok-border hover:bg-ok hover:text-white transition-colors"
            >
              <Download size={13} /> 下载结果
            </button>
          )}
          <button onClick={handleExport} disabled={!image}
            className={clsx(
              'flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition-colors',
              latestDoneJob ? 'flex-1' : 'w-full',
              image
                ? 'bg-surface-panel border-border-strong text-ink-secondary hover:bg-surface-hover hover:text-ink'
                : 'opacity-40 cursor-not-allowed bg-surface-panel border-border text-ink-muted',
            )}
          >
            <Package size={13} /> 导出数据集
          </button>
        </div>
      </div>
    </div>
  )
}
