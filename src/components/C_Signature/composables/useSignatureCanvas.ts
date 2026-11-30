import { ref, readonly, type Ref } from 'vue'
import type {
  PenConfig,
  EraserConfig,
  PenMode,
  SignaturePoint,
  SignatureStroke,
} from '../types'
import { DEFAULT_ERASER_CONFIG } from '../data'

interface UseSignatureCanvasOptions {
  canvasRef: Ref<HTMLCanvasElement | null>
  penConfig: Ref<PenConfig>
  eraserConfig?: Ref<Partial<EraserConfig> | undefined>
  mode: Ref<PenMode>
  disabled: Ref<boolean>
  backgroundImage?: Ref<HTMLImageElement | null>
  importedImage?: Ref<HTMLImageElement | null>
  onStrokeComplete: (stroke: SignatureStroke) => void
  onDrawStart: () => void
  onDrawing: (point: SignaturePoint) => void
}

type StrokeView = Omit<SignatureStroke, 'points'> & {
  readonly points: readonly SignaturePoint[]
}

/**
 *
 */
export function useSignatureCanvas(options: UseSignatureCanvasOptions) {
  const {
    canvasRef,
    penConfig,
    eraserConfig,
    mode,
    disabled,
    backgroundImage,
    importedImage,
    onStrokeComplete,
    onDrawStart,
    onDrawing,
  } = options

  const isDrawing = ref(false)
  const currentStroke = ref<SignaturePoint[]>([])
  let ctx: CanvasRenderingContext2D | null = null
  let strokeStyle: Omit<SignatureStroke, 'points'> | undefined
  const eraserSize = (value?: number) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : DEFAULT_ERASER_CONFIG.size

  const initCanvas = () => {
    const canvas = canvasRef.value
    if (!canvas) return
    ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    ctx.scale(dpr, dpr)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }

  const getPointFromEvent = (e: MouseEvent | TouchEvent): SignaturePoint => {
    const canvas = canvasRef.value
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    let clientX: number
    let clientY: number
    if ('touches' in e && e.touches.length > 0) {
      ;({ clientX, clientY } = e.touches[0])
    } else if ('clientX' in e) {
      ;({ clientX, clientY } = e)
    } else {
      return { x: 0, y: 0 }
    }
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      timestamp: Date.now(),
    }
  }

  const drawStroke = (
    from: SignaturePoint,
    to: SignaturePoint,
    config: PenConfig,
    eraserMode = false,
    size?: number
  ) => {
    if (!ctx) return
    ctx.save()
    if (eraserMode) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.lineWidth = eraserSize(size)
      ctx.globalAlpha = 1
    } else {
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = config.color
      ctx.fillStyle = config.color
      ctx.lineWidth = config.width
      ctx.globalAlpha = config.opacity
    }
    ctx.beginPath()
    if (from.x === to.x && from.y === to.y) {
      ctx.arc(from.x, from.y, ctx.lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
    }
    ctx.restore()
  }

  const startDrawing = (e: MouseEvent | TouchEvent) => {
    if (disabled.value) return
    e.preventDefault()
    isDrawing.value = true
    currentStroke.value = []
    strokeStyle = {
      ...penConfig.value,
      mode: mode.value,
      ...(mode.value === 'eraser' && {
        eraserSize: eraserSize(eraserConfig?.value?.size),
      }),
    }
    const point = getPointFromEvent(e)
    currentStroke.value.push(point)
    onDrawStart()
  }

  const draw = (e: MouseEvent | TouchEvent) => {
    if (!isDrawing.value || disabled.value) return
    e.preventDefault()
    const point = getPointFromEvent(e)
    const lastPoint = currentStroke.value[currentStroke.value.length - 1]
    if (lastPoint && strokeStyle) {
      drawStroke(
        lastPoint,
        point,
        strokeStyle,
        strokeStyle.mode === 'eraser',
        strokeStyle.eraserSize
      )
    }
    currentStroke.value.push(point)
    onDrawing(point)
  }

  function cancelDrawing(): boolean {
    if (!isDrawing.value) return false
    isDrawing.value = false
    strokeStyle = undefined
    currentStroke.value = []
    return true
  }

  const endDrawing = (e: MouseEvent | TouchEvent) => {
    if (!isDrawing.value || disabled.value || !strokeStyle) return
    e.preventDefault()
    const stroke: SignatureStroke = {
      points: [...currentStroke.value],
      ...strokeStyle,
    }
    cancelDrawing()
    if (stroke.points.length === 1) {
      drawStroke(
        stroke.points[0],
        stroke.points[0],
        stroke,
        stroke.mode === 'eraser',
        stroke.eraserSize
      )
    }
    onStrokeComplete(stroke)
  }

  const redrawStrokes = (strokes: readonly StrokeView[]) => {
    if (!ctx || !canvasRef.value) return
    const canvas = canvasRef.value
    const { width, height } = canvas.getBoundingClientRect()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (backgroundImage?.value)
      ctx.drawImage(backgroundImage.value, 0, 0, width, height)
    if (importedImage?.value)
      ctx.drawImage(importedImage.value, 0, 0, width, height)
    strokes.forEach(stroke => {
      const config = {
        color: stroke.color,
        width: stroke.width,
        opacity: stroke.opacity,
      }
      if (stroke.points.length === 1) {
        drawStroke(
          stroke.points[0],
          stroke.points[0],
          config,
          stroke.mode === 'eraser',
          stroke.eraserSize
        )
      }
      for (let i = 1; i < stroke.points.length; i++) {
        drawStroke(
          stroke.points[i - 1],
          stroke.points[i],
          config,
          stroke.mode === 'eraser',
          stroke.eraserSize
        )
      }
    })
  }

  const clearCanvas = () => {
    if (!ctx || !canvasRef.value) return
    ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height)
  }

  const bindEvents = () => {
    const canvas = canvasRef.value
    if (!canvas) return
    canvas.addEventListener('mousedown', startDrawing)
    canvas.addEventListener('mousemove', draw)
    canvas.addEventListener('mouseup', endDrawing)
    canvas.addEventListener('mouseleave', endDrawing)
    canvas.addEventListener('touchstart', startDrawing, { passive: false })
    canvas.addEventListener('touchmove', draw, { passive: false })
    canvas.addEventListener('touchend', endDrawing)
    canvas.addEventListener('touchcancel', endDrawing)
  }

  const unbindEvents = () => {
    const canvas = canvasRef.value
    if (!canvas) return
    canvas.removeEventListener('mousedown', startDrawing)
    canvas.removeEventListener('mousemove', draw)
    canvas.removeEventListener('mouseup', endDrawing)
    canvas.removeEventListener('mouseleave', endDrawing)
    canvas.removeEventListener('touchstart', startDrawing)
    canvas.removeEventListener('touchmove', draw)
    canvas.removeEventListener('touchend', endDrawing)
    canvas.removeEventListener('touchcancel', endDrawing)
  }

  return {
    isDrawing: readonly(isDrawing),
    cancelDrawing,
    initCanvas,
    bindEvents,
    unbindEvents,
    redrawStrokes,
    clearCanvas,
  }
}
