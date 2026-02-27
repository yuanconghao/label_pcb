import { useRef, useState, useCallback, useEffect } from 'react'
import { Stage, Layer, Image as KonvaImage, Rect, Line, Circle, Group } from 'react-konva'
import useImage from 'use-image'
import type Konva from 'konva'
import { useStore } from '../store/useStore'
import { randomColor, pointsToFlat } from '../utils/mask'
import type { Annotation, Point } from '../types'
import { uuid } from '../utils/uuid'
import toast from 'react-hot-toast'
import { samSegment } from '../api'

const MIN_SCALE = 0.1
const MAX_SCALE = 8

export function PCBCanvas() {
  const stageRef = useRef<Konva.Stage>(null)
  const {
    toolMode, getCurrentImage,
    samPoints, addSAMPoint, clearSAMPoints,
    addAnnotation,
    selectedAnnotationId, setSelectedAnnotation,
    canvasScale, setCanvasScale,
    samAvailable,
  } = useStore()

  const image = getCurrentImage()
  const [bgImage] = useImage(image?.dataUrl ?? '')

  // 矩形绘制状态
  const [drawing, setDrawing] = useState(false)
  const [drawStart, setDrawStart] = useState<Point>({ x: 0, y: 0 })
  const [drawCurrent, setDrawCurrent] = useState<Point>({ x: 0, y: 0 })

  // 多边形绘制状态
  const [polyPoints, setPolyPoints] = useState<Point[]>([])

  // SAM 处理中状态
  const [samLoading, setSamLoading] = useState(false)

  // 画布偏移（拖拽 pan）
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const lastPos = useRef<Point>({ x: 0, y: 0 })

  // 画布容器尺寸
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 })

  useEffect(() => {
    const obs = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      setContainerSize({ width, height })
    })
    if (containerRef.current) obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  // 当图片切换时，自动居中适配
  useEffect(() => {
    if (!image || !containerSize.width) return
    const scaleX = containerSize.width / image.width
    const scaleY = containerSize.height / image.height
    const scale = Math.min(scaleX, scaleY) * 0.9
    setCanvasScale(scale)
    setStagePos({
      x: (containerSize.width - image.width * scale) / 2,
      y: (containerSize.height - image.height * scale) / 2,
    })
  }, [image?.id, containerSize.width])

  /** 将 Stage 坐标转换为图片坐标 */
  const stageToImage = useCallback(
    (pos: { x: number; y: number }) => ({
      x: (pos.x - stagePos.x) / canvasScale,
      y: (pos.y - stagePos.y) / canvasScale,
    }),
    [stagePos, canvasScale],
  )

  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault()
      const scaleBy = 1.05
      const stage = stageRef.current!
      const pointer = stage.getPointerPosition()!
      const newScale = e.evt.deltaY < 0
        ? Math.min(canvasScale * scaleBy, MAX_SCALE)
        : Math.max(canvasScale / scaleBy, MIN_SCALE)
      const mousePointTo = {
        x: (pointer.x - stagePos.x) / canvasScale,
        y: (pointer.y - stagePos.y) / canvasScale,
      }
      setCanvasScale(newScale)
      setStagePos({
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      })
    },
    [canvasScale, stagePos],
  )

  const handleMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const pos = stageRef.current!.getPointerPosition()!
      const imgPos = stageToImage(pos)

      if (toolMode === 'select' || e.evt.button === 1) {
        // 鼠标中键 pan
        setIsPanning(true)
        lastPos.current = pos
        return
      }

      if (toolMode === 'rect') {
        setDrawing(true)
        setDrawStart(imgPos)
        setDrawCurrent(imgPos)
        return
      }

      if (toolMode === 'polygon') {
        setPolyPoints((pts) => [...pts, imgPos])
        return
      }

      if (toolMode === 'sam_click') {
        const isRight = e.evt.button === 2
        addSAMPoint({ x: imgPos.x, y: imgPos.y, label: isRight ? 0 : 1 })
        return
      }
    },
    [toolMode, stageToImage, addSAMPoint],
  )

  const handleMouseMove = useCallback(
    (_e: Konva.KonvaEventObject<MouseEvent>) => {
      const pos = stageRef.current!.getPointerPosition()!

      if (isPanning) {
        setStagePos((prev) => ({
          x: prev.x + pos.x - lastPos.current.x,
          y: prev.y + pos.y - lastPos.current.y,
        }))
        lastPos.current = pos
        return
      }

      if (toolMode === 'rect' && drawing) {
        setDrawCurrent(stageToImage(pos))
      }
    },
    [isPanning, toolMode, drawing, stageToImage],
  )

  const handleMouseUp = useCallback(() => {
    if (isPanning) { setIsPanning(false); return }

    if (toolMode === 'rect' && drawing) {
      setDrawing(false)
      const x = Math.min(drawStart.x, drawCurrent.x)
      const y = Math.min(drawStart.y, drawCurrent.y)
      const w = Math.abs(drawCurrent.x - drawStart.x)
      const h = Math.abs(drawCurrent.y - drawStart.y)
      if (w < 5 || h < 5) return

      const ann: Annotation = {
        id: uuid(),
        type: 'rect',
        bbox: { x, y, width: w, height: h },
        color: randomColor(),
      }
      if (image) addAnnotation(image.id, ann)
    }
  }, [isPanning, toolMode, drawing, drawStart, drawCurrent, image, addAnnotation])

  /** 双击完成多边形 */
  const handleDblClick = useCallback(() => {
    if (toolMode === 'polygon' && polyPoints.length >= 3 && image) {
      const ann: Annotation = {
        id: uuid(),
        type: 'polygon',
        points: polyPoints,
        color: randomColor(),
      }
      addAnnotation(image.id, ann)
      setPolyPoints([])
    }
  }, [toolMode, polyPoints, image, addAnnotation])

  /** 执行 SAM 分割 */
  const runSAM = useCallback(async () => {
    if (!image || samPoints.length === 0) {
      toast.error('请先在图片上点击元器件')
      return
    }
    if (samAvailable === false) {
      toast.error('SAM 模型未安装，请改用矩形或多边形工具选区', { duration: 4000 })
      return
    }
    setSamLoading(true)
    try {
      const { mask_b64, bbox } = await samSegment({
        image_id: image.id,
        points: samPoints,
      })

      const ann: Annotation = {
        id: uuid(),
        type: 'mask',
        bbox: { x: bbox[0], y: bbox[1], width: bbox[2] - bbox[0], height: bbox[3] - bbox[1] },
        maskDataUrl: `data:image/png;base64,${mask_b64}`,
        color: randomColor(),
      }
      addAnnotation(image.id, ann)
      clearSAMPoints()
      toast.success('SAM 分割完成')
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      if (detail?.includes('not loaded') || detail?.includes('not available')) {
        toast.error('SAM 模型未安装，请改用矩形或多边形工具', { duration: 4000 })
      } else {
        toast.error('SAM 分割失败，请检查后端服务')
      }
    } finally {
      setSamLoading(false)
    }
  }, [image, samPoints, samAvailable, addAnnotation, clearSAMPoints])

  // 暴露 runSAM 给父组件
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__pcb_runSAM = runSAM
  }, [runSAM])

  if (!image) {
    return (
      <div ref={containerRef} className="flex-1 flex items-center justify-center canvas-dotgrid">
        <div className="bg-surface-panel rounded-2xl border border-border shadow-card px-10 py-8 text-center max-w-xs">
          <div className="w-14 h-14 rounded-2xl bg-accent-light border border-accent-border flex items-center justify-center mx-auto mb-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4f5ef5" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="3"/>
              <path d="M3 9h18M9 21V9"/>
              <circle cx="16" cy="15" r="1.5" fill="#4f5ef5" stroke="none"/>
            </svg>
          </div>
          <p className="text-ink font-semibold text-sm mb-1">上传 PCB 图片开始</p>
          <p className="text-ink-muted text-xs leading-relaxed">点击左侧<span className="inline-flex items-center mx-1 px-1.5 py-0.5 bg-accent rounded text-white text-[10px] font-semibold">↑</span>按钮上传，支持 JPG / PNG</p>
        </div>
      </div>
    )
  }

  const annotations = image.annotations

  return (
    <div ref={containerRef} className="flex-1 relative overflow-hidden canvas-dotgrid">
      {/* SAM 加载遮罩 */}
      {samLoading && (
        <div className="absolute inset-0 bg-white/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-surface-panel rounded-2xl px-8 py-6 text-center shadow-float border border-border">
            <div className="w-10 h-10 rounded-full border-4 border-accent-border border-t-accent animate-spin mx-auto mb-3" />
            <p className="text-ink text-sm font-semibold">SAM 分割中</p>
            <p className="text-ink-muted text-xs mt-0.5">正在计算精确轮廓...</p>
          </div>
        </div>
      )}

      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        x={stagePos.x}
        y={stagePos.y}
        scaleX={canvasScale}
        scaleY={canvasScale}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDblClick={handleDblClick}
        style={{ cursor: toolMode === 'select' ? 'grab' : 'crosshair' }}
      >
        <Layer>
          {/* 底图 */}
          {bgImage && (
            <KonvaImage
              image={bgImage}
              width={image.width}
              height={image.height}
              onClick={() => setSelectedAnnotation(null)}
            />
          )}

          {/* 已有标注 */}
          {annotations.map((ann) => {
            const isSelected = ann.id === selectedAnnotationId
            const strokeWidth = isSelected ? 2.5 / canvasScale : 1.5 / canvasScale

            if (ann.type === 'rect' && ann.bbox) {
              return (
                <Rect
                  key={ann.id}
                  x={ann.bbox.x} y={ann.bbox.y}
                  width={ann.bbox.width} height={ann.bbox.height}
                  stroke={ann.color}
                  strokeWidth={strokeWidth}
                  fill={ann.color + '33'}
                  onClick={() => setSelectedAnnotation(ann.id)}
                  onTap={() => setSelectedAnnotation(ann.id)}
                />
              )
            }

            if (ann.type === 'polygon' && ann.points) {
              return (
                <Line
                  key={ann.id}
                  points={pointsToFlat(ann.points)}
                  stroke={ann.color}
                  strokeWidth={strokeWidth}
                  fill={ann.color + '33'}
                  closed
                  onClick={() => setSelectedAnnotation(ann.id)}
                />
              )
            }

            if (ann.type === 'mask' && ann.bbox) {
              return (
                <Rect
                  key={ann.id}
                  x={ann.bbox.x} y={ann.bbox.y}
                  width={ann.bbox.width} height={ann.bbox.height}
                  stroke={ann.color}
                  strokeWidth={strokeWidth}
                  dash={[6 / canvasScale, 3 / canvasScale]}
                  fill={ann.color + '22'}
                  onClick={() => setSelectedAnnotation(ann.id)}
                />
              )
            }
            return null
          })}

          {/* 正在绘制的矩形 */}
          {drawing && (
            <Rect
              x={Math.min(drawStart.x, drawCurrent.x)}
              y={Math.min(drawStart.y, drawCurrent.y)}
              width={Math.abs(drawCurrent.x - drawStart.x)}
              height={Math.abs(drawCurrent.y - drawStart.y)}
              stroke="#4f6ef7"
              strokeWidth={2 / canvasScale}
              fill="#4f6ef733"
              dash={[6 / canvasScale, 3 / canvasScale]}
            />
          )}

          {/* 正在绘制的多边形 */}
          {polyPoints.length > 0 && (
            <Group>
              <Line
                points={pointsToFlat(polyPoints)}
                stroke="#4f6ef7"
                strokeWidth={2 / canvasScale}
                fill="#4f6ef733"
              />
              {polyPoints.map((pt, i) => (
                <Circle
                  key={i}
                  x={pt.x} y={pt.y}
                  radius={4 / canvasScale}
                  fill="#4f6ef7"
                />
              ))}
            </Group>
          )}

          {/* SAM 点击点 */}
          {samPoints.map((pt, i) => (
            <Circle
              key={i}
              x={pt.x} y={pt.y}
              radius={6 / canvasScale}
              fill={pt.label === 1 ? '#22c55e' : '#ef4444'}
              stroke="white"
              strokeWidth={1.5 / canvasScale}
            />
          ))}
        </Layer>
      </Stage>

      {/* SAM 工具提示 */}
      {toolMode === 'sam_click' && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-surface-panel border border-border shadow-float text-ink text-xs px-4 py-2.5 rounded-2xl flex items-center gap-3 whitespace-nowrap">
          {samAvailable === false ? (
            /* SAM 未安装时显示提示 */
            <span className="flex items-center gap-2 text-warn font-semibold">
              <span className="w-2 h-2 rounded-full bg-warn flex-shrink-0" />
              SAM 模型未安装 — 请改用矩形或多边形工具
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1.5 text-ink-secondary">
                <span className="w-2.5 h-2.5 rounded-full bg-ok flex-shrink-0" />
                左键 前景点
              </span>
              <span className="w-px h-4 bg-border" />
              <span className="flex items-center gap-1.5 text-ink-secondary">
                <span className="w-2.5 h-2.5 rounded-full bg-bad flex-shrink-0" />
                右键 背景点
              </span>
            </>
          )}
          {samAvailable !== false && samPoints.length > 0 && (
            <>
              <span className="w-px h-4 bg-border" />
              <button
                onClick={runSAM}
                className="bg-accent hover:bg-accent-hover text-white px-3 py-1 rounded-xl text-xs font-semibold"
                style={{ boxShadow: '0 2px 6px rgba(79,94,245,0.35)' }}
              >
                确认分割 · {samPoints.length} 点
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
