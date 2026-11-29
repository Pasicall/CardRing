"use client"

import Image from "next/image"
import { useEffect, useRef } from "react"
import type { CSSProperties, PointerEvent } from "react"
import { CARDS } from "@/data/solarTermCards"
import PinchProgress from "./PinchProgress"

export const PIXELS_PER_CARD = 90
export const RING_CARD_IMAGE_SIZES = "(max-width: 400px) 28vw, (max-width: 767px) 120px, (max-width: 1050px) 16vw, 164px"
const DRAG_THRESHOLD = 6
const DESKTOP_CARD_COUNT = 13
const MOBILE_CARD_COUNT = 5
const DESKTOP_NEAR_STYLES = [
  { scale: 1.20, brightness: 1 },
  { scale: 0.88, brightness: 0.86 },
  { scale: 0.75, brightness: 0.83 },
  { scale: 0.68, brightness: 0.80 },
]

export function wrapCardIndex(slot: number) {
  return ((slot % CARDS.length) + CARDS.length) % CARDS.length
}

function getDesktopCardStyle(distance: number, depth: number) {
  const nearLimit = DESKTOP_NEAR_STYLES.length - 1
  const nearDepth = (1 + Math.cos(nearLimit * 2 * Math.PI / DESKTOP_CARD_COUNT)) / 2
  const fadeDepth = (1 + Math.cos(2 * 2 * Math.PI / DESKTOP_CARD_COUNT)) / 2
  const lower = Math.min(Math.floor(distance), nearLimit - 1)
  const from = DESKTOP_NEAR_STYLES[lower]
  const to = DESKTOP_NEAR_STYLES[lower + 1]
  const blend = Math.min(1, distance - lower)

  return {
    scale: from.scale + (to.scale - from.scale) * blend - 0.18 * Math.max(0, 1 - depth / nearDepth),
    brightness: from.brightness + (to.brightness - from.brightness) * blend,
    opacity: 0.35 + 0.65 * Math.min(1, depth / fadeDepth),
    lift: -16 * Math.max(0, 1 - distance),
  }
}

type Drag = {
  pointerId: number
  startX: number
  startY: number
  startPosition: number
  moved: boolean
}

type CardRingProps = {
  position: number
  showBacks: boolean
  onDrag: (position: number) => void
  onSnap: () => void
  onWheel: (pixels: number) => void
  onSelect: (slot: number) => void
  onInteractionChange?: (active: boolean) => void
  pinchProgress?: number | null
}

export default function CardRing({ position, showBacks, onDrag, onSnap, onWheel, onSelect, onInteractionChange, pinchProgress = null }: CardRingProps) {
  const ringRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const suppressClickRef = useRef(false)
  const count = showBacks ? DESKTOP_CARD_COUNT : MOBILE_CARD_COUNT
  const center = Math.round(position)
  const half = (count - 1) / 2

  useEffect(() => () => onInteractionChange?.(false), [onInteractionChange])

  useEffect(() => {
    const ring = ringRef.current
    if (!ring) return

    const handleWheel = (event: WheelEvent) => {
      const mode = event.deltaMode
      const { deltaX, deltaY } = event
      if (event.ctrlKey || Math.abs(deltaX) <= Math.abs(deltaY)) return

      event.preventDefault()
      if (dragRef.current) return
      const unit = mode === WheelEvent.DOM_DELTA_LINE ? 16
        : mode === WheelEvent.DOM_DELTA_PAGE ? ring.clientWidth : 1
      onWheel(deltaX * unit)
    }

    ring.addEventListener("wheel", handleWheel, { passive: false })
    return () => ring.removeEventListener("wheel", handleWheel)
  }, [onWheel])

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || dragRef.current) return

    suppressClickRef.current = false
    onInteractionChange?.(true)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPosition: position,
      moved: false,
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (drag?.pointerId !== event.pointerId) return

    const distance = event.clientX - drag.startX
    if (!drag.moved) {
      const verticalDistance = Math.abs(event.clientY - drag.startY)
      if (Math.abs(distance) < DRAG_THRESHOLD || Math.abs(distance) < verticalDistance) return
      drag.moved = true
      suppressClickRef.current = true
      // Capture on the ring after a drag begins so a tap still reaches its thumbnail.
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    onDrag(drag.startPosition - distance / PIXELS_PER_CARD)
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (drag?.pointerId !== event.pointerId) return

    dragRef.current = null
    onInteractionChange?.(false)
    if (drag.moved) onSnap()
  }

  return (
    <div
      ref={ringRef}
      className="card-ring"
      data-show-backs={showBacks || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finishDrag(event)
      }}
      onPointerLeave={(event) => {
        if (!dragRef.current?.moved) finishDrag(event)
      }}
      onClickCapture={(event) => {
        if (suppressClickRef.current && event.detail > 0) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      <div className="card-ring-track" aria-hidden="true" />
      {Array.from({ length: count }, (_, offset) => {
        const slot = center - half + offset
        const offsetFromFront = slot - position
        const theta = offsetFromFront * 2 * Math.PI / count
        const cosine = Math.cos(theta)
        const depth = (cosine + 1) / 2
        const front = slot === center
        const index = wrapCardIndex(slot)
        const card = CARDS[index]
        const appearance = showBacks ? getDesktopCardStyle(Math.abs(offsetFromFront), depth) : {
          scale: 0.55 + depth * 0.45,
          brightness: 1,
          opacity: 1,
          lift: 0,
        }
        const label = showBacks
          ? (front ? `翻开第 ${index + 1} 张` : `将第 ${index + 1} 张移到前方`)
          : `${front ? "查看大图" : "移到前方"}：${card.nameZh} · ${card.sceneTitle}`

        return (
          <button
            key={slot}
            type="button"
            className="card-ring-thumbnail"
            tabIndex={-1}
            disabled={showBacks && depth < 0.16}
            aria-current={front ? true : undefined}
            aria-label={label}
            data-pinch-active={front && pinchProgress !== null ? true : undefined}
            onClick={() => onSelect(slot)}
            style={{
              "--ring-x": Math.sin(theta),
              "--ring-y": cosine,
              "--ring-scale": appearance.scale,
              "--ring-card-lift": `${appearance.lift}px`,
              "--ring-brightness": appearance.brightness,
              opacity: appearance.opacity,
              zIndex: Math.round(depth * 100) + 1,
            } as CSSProperties}
          >
            <Image
              src={showBacks ? card.backImagePath : card.imagePath}
              alt=""
              fill
              sizes={RING_CARD_IMAGE_SIZES}
              className="card-ring-image"
              loading="eager"
              fetchPriority={front ? "high" : undefined}
              draggable={false}
            />
            {front && pinchProgress !== null && <PinchProgress progress={pinchProgress} />}
          </button>
        )
      })}
    </div>
  )
}
