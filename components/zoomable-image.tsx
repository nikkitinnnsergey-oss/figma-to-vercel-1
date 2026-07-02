"use client"

import { useRef, useState } from "react"

const MIN_SCALE = 1
const MAX_SCALE = 4

// Full-screen image that supports pinch-to-zoom, drag-to-pan and double-tap
// zoom on touch devices, plus double-click zoom on desktop.
export function ZoomableImage({
  src,
  alt,
  crossOrigin,
}: {
  src: string
  alt: string
  crossOrigin?: "anonymous" | "use-credentials"
}) {
  const [scale, setScale] = useState(1)
  const [tx, setTx] = useState(0)
  const [ty, setTy] = useState(0)

  // Refs hold live gesture data so we don't re-render on every touch move.
  const gesture = useRef({
    startDist: 0,
    startScale: 1,
    startTx: 0,
    startTy: 0,
    startX: 0,
    startY: 0,
    lastTap: 0,
    mode: "none" as "none" | "pan" | "pinch",
  })

  const reset = () => {
    setScale(1)
    setTx(0)
    setTy(0)
  }

  const dist = (t: React.TouchList) => {
    const dx = t[0].clientX - t[1].clientX
    const dy = t[0].clientY - t[1].clientY
    return Math.hypot(dx, dy)
  }

  const onTouchStart = (e: React.TouchEvent) => {
    const g = gesture.current
    if (e.touches.length === 2) {
      g.mode = "pinch"
      g.startDist = dist(e.touches)
      g.startScale = scale
      g.startTx = tx
      g.startTy = ty
    } else if (e.touches.length === 1) {
      // Double-tap to toggle zoom.
      const now = Date.now()
      if (now - g.lastTap < 300) {
        if (scale > 1) reset()
        else setScale(2.5)
        g.lastTap = 0
        return
      }
      g.lastTap = now
      g.mode = scale > 1 ? "pan" : "none"
      g.startX = e.touches[0].clientX
      g.startY = e.touches[0].clientY
      g.startTx = tx
      g.startTy = ty
    }
  }

  const onTouchMove = (e: React.TouchEvent) => {
    const g = gesture.current
    if (g.mode === "pinch" && e.touches.length === 2) {
      e.preventDefault()
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (dist(e.touches) / g.startDist) * g.startScale))
      setScale(next)
      if (next === 1) {
        setTx(0)
        setTy(0)
      }
    } else if (g.mode === "pan" && e.touches.length === 1) {
      e.preventDefault()
      setTx(g.startTx + (e.touches[0].clientX - g.startX))
      setTy(g.startTy + (e.touches[0].clientY - g.startY))
    }
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) gesture.current.mode = "none"
  }

  return (
    <div
      className="flex flex-1 touch-none items-center justify-center overflow-hidden p-4"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onDoubleClick={() => (scale > 1 ? reset() : setScale(2.5))}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src || "/placeholder.svg"}
        alt={alt}
        crossOrigin={crossOrigin}
        draggable={false}
        className="max-h-full max-w-full select-none object-contain"
        style={{
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          transition: gesture.current.mode === "none" ? "transform 0.2s ease-out" : "none",
          cursor: scale > 1 ? "grab" : "auto",
        }}
      />
    </div>
  )
}
