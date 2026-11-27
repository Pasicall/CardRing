"use client"

import Image from "next/image"
import { useState } from "react"
import type { CSSProperties } from "react"
import { CARDS } from "@/data/solarTermCards"


type IntroCardLayout = {
  id: string
  src: string
  tx: string
  ty: string
  centerOffset: number
  rot: number
  slotX: number
  slotY: number
  slotScale: number
  dropDelay: string
  flyDelay: string
}

const COLUMNS = 6
const ROWS = 4
const RING_SLOTS = 17

function seeded(index: number, salt: number) {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

function ringSlot(index: number) {
  const half = (RING_SLOTS - 1) / 2
  const theta = ((index - half) * 2 * Math.PI) / RING_SLOTS
  const cosine = Math.cos(theta)
  return {
    slotX: Math.sin(theta),
    slotY: cosine,
    slotScale: 0.55 + ((cosine + 1) / 2) * 0.45,
  }
}

function generateCards(): IntroCardLayout[] {
  return CARDS.map((card, index) => {
    const column = index % COLUMNS
    const row = Math.floor(index / COLUMNS)
    const x = column + 0.5 - COLUMNS / 2
    const y = row + 0.5 - ROWS / 2
    const besideTitle = Math.abs(y) === 0.5 && Math.abs(x) < 2
    return {
      id: card.id,
      src: card.imagePath,
      tx: `${(x / COLUMNS * 100 + (seeded(index, 2) - 0.5) * 2).toFixed(1)}vw`,
      ty: `${(y / ROWS * 100 + (seeded(index, 3) - 0.5) * 2).toFixed(1)}vh`,
      centerOffset: besideTitle ? Math.sign(x) * (Math.abs(x) === 0.5 ? 0.72 : 0.12) : 0,
      rot: seeded(index, 4) * 24 - 12,
      ...ringSlot(index % RING_SLOTS),
      dropDelay: `${index === 0 ? 0 : row * 90 + Math.round(seeded(index, 5) * 120)}ms`,
      flyDelay: `${index * 7}ms`,
    }
  })
}

const introCards = generateCards()

export type SlotTarget = { x: number; y: number; w: number; h: number }

type IntroScreenProps = {
  onStart: () => void
  exiting: boolean
  canStart: boolean
  targets: SlotTarget[]
  baseWidth: number
}

function computeExit(
  index: number,
  targets: SlotTarget[],
  baseWidth: number,
): { tx: string; ty: string; sc: string } {
  const slot = targets[index % targets.length]
  const vw = window.innerWidth
  const vh = window.innerHeight
  const cx = slot.x + slot.w / 2
  const cy = slot.y + slot.h / 2
  const sc = baseWidth > 0 ? slot.w / baseWidth : 1
  return {
    tx: `${((cx - vw / 2) / vw * 100).toFixed(1)}vw`,
    ty: `${((cy - vh / 2) / vh * 100).toFixed(1)}vh`,
    sc: sc.toFixed(3),
  }
}

function IntroCard({ card, exit, firstRow }: {
  card: IntroCardLayout
  exit: ReturnType<typeof computeExit> | null
  firstRow: boolean
}) {
  const [stage, setStage] = useState<"loading" | "dropping" | "landed">("loading")

  const style: CSSProperties & Record<`--${string}`, string | number> = {
    "--tx": card.tx,
    "--ty": card.ty,
    "--center-offset": card.centerOffset,
    "--rot": `${card.rot.toFixed(2)}deg`,
    "--drop-delay": card.dropDelay,
    "--fly-delay": card.flyDelay,
    ...(exit ? {
      "--exit-tx": exit.tx,
      "--exit-ty": exit.ty,
      "--exit-sc": exit.sc,
    } : {
      "--slot-x": card.slotX.toFixed(4),
      "--slot-y": card.slotY.toFixed(4),
      "--slot-sc": card.slotScale.toFixed(4),
    }),
  }

  return (
    <div className="intro-card" style={style} data-landed={stage === "landed" || undefined}>
      <div
        className="intro-card-drop"
        data-ready={stage !== "loading" || undefined}
        onAnimationEnd={() => setStage("landed")}
      >
        <Image
          src={card.src}
          alt=""
          fill
          sizes="(max-width: 767px) clamp(34px, 12vw, 84px), clamp(104px, 10vw, 180px)"
          loading="eager"
          fetchPriority={firstRow ? "high" : undefined}
          className="intro-card-image"
          draggable={false}
          onLoad={() => {
            if (stage === "loading") setStage("dropping")
          }}
        />
      </div>
    </div>
  )
}

export default function IntroScreen({ onStart, exiting, canStart, targets, baseWidth }: IntroScreenProps) {
  return (
    <div
      className={`intro${exiting ? " intro--exiting" : ""}`}
      inert={exiting}
    >
      <div className="intro-ring-track" aria-hidden="true" />

      <div className="intro-cards" aria-hidden="true">
        {introCards.map((card, index) => (
          <IntroCard
            key={card.id}
            card={card}
            exit={exiting && targets.length > 0 ? computeExit(index, targets, baseWidth) : null}
            firstRow={index < COLUMNS}
          />
        ))}
      </div>

      <div className="intro-foreground">
        <h1 className="intro-title">廿四有声</h1>
        <p className="intro-sub">二十四节气 · 四季漫游</p>
        <button type="button" className="intro-start" disabled={!canStart} onClick={onStart}>
          开始
        </button>
      </div>
    </div>
  )
}
