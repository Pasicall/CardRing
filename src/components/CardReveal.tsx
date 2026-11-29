"use client"

import Image from "next/image"
import { useEffect, useState } from "react"
import type { CSSProperties } from "react"
import type { SolarTermCard } from "@/data/solarTermCards"
import { RING_CARD_IMAGE_SIZES } from "./CardRing"

export type RevealPhase = "expanding" | "holding" | "dissolving" | "scene"

const CARD_WIDTH = 1024
const CARD_HEIGHT = 1536
const CARD_RATIO = CARD_WIDTH / CARD_HEIGHT

function viewportSize() {
  return { width: window.innerWidth, height: window.innerHeight }
}

export default function CardReveal({ card, start, flip, ready, phase, onReady, onError, onMotionEnd }: {
  card: SolarTermCard
  start: DOMRect | undefined
  flip: boolean
  ready: boolean
  phase: Exclude<RevealPhase, "scene">
  onReady: () => void
  onError: () => void
  onMotionEnd: () => void
}) {
  const [viewport, setViewport] = useState(viewportSize)
  useEffect(() => {
    const resize = () => setViewport(viewportSize())
    window.addEventListener("resize", resize)
    return () => window.removeEventListener("resize", resize)
  }, [])

  const height = Math.min(
    Math.sqrt(0.5 * viewport.width * viewport.height / CARD_RATIO),
    0.9 * viewport.height,
    0.9 * viewport.width / CARD_RATIO,
  )
  const width = height * CARD_RATIO
  const startTransform = start?.width && start.height
    ? `translate(${start.left + start.width / 2 - viewport.width / 2}px, ${start.top + start.height / 2 - viewport.height / 2}px) scale(${start.width / width})`
    : "none"
  const coverScale = Math.max(viewport.width / width, viewport.height / height)

  return (
    <div className="gallery-reveal-layer" data-phase={phase} data-ready={ready}>
      <div
        className="gallery-reveal-card"
        style={{ width, height, "--reveal-start": startTransform, "--reveal-cover-scale": coverScale } as CSSProperties}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) onMotionEnd()
        }}
      >
        <div className="gallery-reveal-faces" data-flip={flip || undefined}>
          <div className="gallery-reveal-face">
            <Image
              src={card.imagePath}
              alt={`${card.nameZh} · ${card.sceneTitle}`}
              width={CARD_WIDTH}
              height={CARD_HEIGHT}
              sizes={`${Math.ceil(width)}px`}
              loading="eager"
              draggable={false}
              onLoad={onReady}
              onError={onError}
            />
          </div>
          {flip && phase === "expanding" && (
            <div className="gallery-reveal-face gallery-reveal-face--back" aria-hidden="true">
              <Image
                src={card.backImagePath}
                alt=""
                width={CARD_WIDTH}
                height={CARD_HEIGHT}
                sizes={RING_CARD_IMAGE_SIZES}
                loading="eager"
                draggable={false}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
