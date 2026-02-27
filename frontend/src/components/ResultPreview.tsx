import { useState, useCallback, useRef, useEffect } from 'react'
import { CheckCircle2, XCircle, Maximize2, Minimize2, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '../store/useStore'
import clsx from 'clsx'

/* ── Drag-to-compare slider (used only in expanded mode) ─────────── */
function CompareSlider({ original, result }: { original: string; result: string }) {
  const [pos, setPos] = useState(50)
  const [dragging, setDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const onMove = useCallback((e: MouseEvent) => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    setPos(Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100)))
  }, [])

  const onUp = useCallback(() => setDragging(false), [])

  useEffect(() => {
    if (!dragging) return
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup',  onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup',  onUp)
    }
  }, [dragging, onMove, onUp])

  return (
    <div
      ref={ref}
      className="relative bg-black select-none overflow-hidden"
      style={{ width: '100%', height: '100%', cursor: dragging ? 'col-resize' : 'ew-resize' }}
      onMouseDown={() => setDragging(true)}
    >
      {/* Augmented — full (right side base) */}
      <img src={result}   alt="增强后" draggable={false} className="absolute inset-0 w-full h-full" style={{ objectFit: 'contain' }} />
      {/* Original — clipped to left portion */}
      <img src={original} alt="原图"   draggable={false} className="absolute inset-0 w-full h-full"
        style={{ objectFit: 'contain', clipPath: `inset(0 ${100 - pos}% 0 0)` }} />

      {/* Divider + handle */}
      <div className="absolute top-0 bottom-0 pointer-events-none" style={{ left: `${pos}%`, transform: 'translateX(-50%)' }}>
        <div className="w-[2px] h-full bg-white" style={{ boxShadow: '0 0 6px rgba(0,0,0,0.6)' }} />
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white border border-border flex items-center justify-center pointer-events-auto"
          style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.35)', cursor: 'col-resize' }}
          onMouseDown={(e) => { e.stopPropagation(); setDragging(true) }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M5 4L2 7L5 10M9 4L12 7L9 10" stroke="#454d6a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      {/* Corner labels */}
      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white pointer-events-none"
        style={{ background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(4px)' }}>原图</div>
      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white pointer-events-none"
        style={{ background: 'rgba(79,94,245,0.75)', backdropFilter: 'blur(4px)' }}>增强后</div>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] text-white whitespace-nowrap pointer-events-none"
        style={{ background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)' }}>← 拖动对比 →</div>
    </div>
  )
}

/* ── Accept / Reject buttons (shared) ───────────────────────────── */
function ActionButtons({
  imageId, job, onClose, large = false,
}: {
  imageId: string
  job: { id: string; accepted?: boolean }
  onClose?: () => void
  large?: boolean
}) {
  const { updateJob } = useStore()
  const sz  = large ? 'px-4 py-2.5 text-sm gap-2' : 'flex-1 justify-center py-2 text-sm gap-1.5'
  const ico = large ? 15 : 14
  return (
    <>
      <button
        onClick={() => updateJob(imageId, job.id, { accepted: false })}
        className={clsx(
          'flex items-center rounded-xl font-semibold border-2 transition-colors',
          sz,
          job.accepted === false
            ? 'bg-bad text-white border-bad'
            : 'bg-bad-light border-bad-border text-bad hover:bg-bad hover:text-white hover:border-bad',
        )}
      >
        <XCircle size={ico} /> 拒绝
      </button>
      <button
        onClick={() => updateJob(imageId, job.id, { accepted: true })}
        className={clsx(
          'flex items-center rounded-xl font-semibold border-2 transition-colors',
          sz,
          job.accepted === true
            ? 'bg-ok text-white border-ok'
            : 'bg-ok-light border-ok-border text-ok hover:bg-ok hover:text-white hover:border-ok',
        )}
      >
        <CheckCircle2 size={ico} /> 接受
      </button>
      {large && onClose && (
        <button
          onClick={onClose}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-surface-panel border-2 border-border-strong text-ink-secondary hover:bg-surface-raised transition-colors"
        >
          稍后决定
        </button>
      )}
    </>
  )
}

/* ── Main component ──────────────────────────────────────────────── */
export function ResultPreview() {
  const { getCurrentImage } = useStore()
  const image    = getCurrentImage()
  const doneJobs = image?.jobs.filter(j => j.status === 'done') ?? []

  const [jobIdx,    setJobIdx]   = useState(0)
  const [expanded,  setExpanded] = useState(false)

  // Auto-select latest job when a new one arrives
  const latestId = doneJobs[doneJobs.length - 1]?.id
  const prevId   = useRef<string | null>(null)
  useEffect(() => {
    if (latestId && latestId !== prevId.current) {
      prevId.current = latestId
      setJobIdx(doneJobs.length - 1)
    }
  }, [latestId])                                    // eslint-disable-line

  const job = doneJobs[jobIdx] ?? null
  if (!image || !job) return null

  const canPrev = jobIdx > 0
  const canNext = jobIdx < doneJobs.length - 1

  const navRow = doneJobs.length > 1 && (
    <div className="flex items-center gap-1">
      <button disabled={!canPrev} onClick={() => setJobIdx(i => i - 1)}
        className="p-1 rounded-lg text-ink-secondary hover:bg-surface-raised disabled:opacity-30">
        <ChevronLeft size={13} />
      </button>
      <span className="text-ink-muted text-[11px]">{jobIdx + 1}/{doneJobs.length}</span>
      <button disabled={!canNext} onClick={() => setJobIdx(i => i + 1)}
        className="p-1 rounded-lg text-ink-secondary hover:bg-surface-raised disabled:opacity-30">
        <ChevronRight size={13} />
      </button>
    </div>
  )

  /* ── Compact card ──────────────────────────────────────────────── */
  const compactCard = (
    <div className="absolute bottom-24 right-[288px] w-[390px] bg-surface-panel border border-border rounded-2xl shadow-float overflow-hidden z-40">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-surface-raised">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-ok" />
          <h3 className="text-ink text-sm font-semibold">增强结果预览</h3>
        </div>
        <div className="flex items-center gap-1.5">
          {navRow}
          {/* Expand button */}
          <button
            onClick={() => setExpanded(true)}
            title="放大对比"
            className="p-1.5 rounded-lg text-ink-secondary hover:bg-surface-raised hover:text-ink transition-colors"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* Thumbnails */}
      <div className="p-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-ink-muted text-[11px] font-medium mb-1.5 text-center">原图</p>
            <div className="rounded-xl overflow-hidden border border-border aspect-video bg-surface-raised">
              <img src={image.dataUrl} alt="原图" className="w-full h-full object-cover" />
            </div>
          </div>
          <div>
            <p className="text-ink-muted text-[11px] font-medium mb-1.5 text-center">增强后</p>
            <div className="rounded-xl overflow-hidden border border-border aspect-video bg-surface-raised">
              {job.resultImageUrl
                ? <img src={job.resultImageUrl} alt="增强结果" className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-ink-muted text-xs">无结果</div>
              }
            </div>
          </div>
        </div>

        {/* Accept / Reject */}
        <div className="flex gap-2">
          <ActionButtons imageId={image.id} job={job} />
        </div>
      </div>
    </div>
  )

  /* ── Expanded modal ────────────────────────────────────────────── */
  const expandedModal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: 'rgba(15,17,26,0.55)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => { if (e.target === e.currentTarget) setExpanded(false) }}
    >
      <div
        className="bg-surface-panel rounded-2xl border border-border flex flex-col overflow-hidden"
        style={{ width: 'min(92vw, 1100px)', height: '88vh', boxShadow: '0 24px 64px rgba(0,0,0,0.35)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-surface-raised flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-ok" />
            <h3 className="text-ink text-sm font-semibold">增强结果预览</h3>
            {doneJobs.length > 1 && (
              <span className="text-ink-muted text-xs bg-surface-panel border border-border px-2 py-0.5 rounded-full">
                {jobIdx + 1} / {doneJobs.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {doneJobs.length > 1 && (
              <>
                <button disabled={!canPrev} onClick={() => setJobIdx(i => i - 1)}
                  className="p-1.5 rounded-lg text-ink-secondary hover:bg-surface-raised disabled:opacity-30">
                  <ChevronLeft size={15} />
                </button>
                <button disabled={!canNext} onClick={() => setJobIdx(i => i + 1)}
                  className="p-1.5 rounded-lg text-ink-secondary hover:bg-surface-raised disabled:opacity-30">
                  <ChevronRight size={15} />
                </button>
                <span className="w-px h-4 bg-border mx-1" />
              </>
            )}
            {/* Collapse button */}
            <button
              onClick={() => setExpanded(false)}
              title="缩小"
              className="p-1.5 rounded-lg text-ink-secondary hover:bg-surface-raised hover:text-ink transition-colors"
            >
              <Minimize2 size={15} />
            </button>
            <button
              onClick={() => setExpanded(false)}
              className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-raised hover:text-ink transition-colors ml-0.5"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Drag-to-compare — flex-1 with overflow:hidden gives CompareSlider a definite height */}
        <div className="flex-1 overflow-hidden" style={{ minHeight: 0 }}>
          {job.resultImageUrl
            ? <CompareSlider original={image.dataUrl} result={job.resultImageUrl} />
            : <div className="w-full h-full flex items-center justify-center text-ink-muted text-sm">暂无增强结果</div>
          }
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-3.5 border-t border-border bg-surface-raised flex-shrink-0">
          <span className="flex-1 text-xs text-ink-muted font-medium truncate">
            {job.augType} · {job.backend}
          </span>
          <ActionButtons imageId={image.id} job={job} onClose={() => setExpanded(false)} large />
        </div>
      </div>
    </div>
  )

  return (
    <>
      {compactCard}
      {expanded && expandedModal}
    </>
  )
}
