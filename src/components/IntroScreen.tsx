"use client"

import Image from "next/image"
import { useEffect, useState, useSyncExternalStore } from "react"
import type { CSSProperties, MouseEvent } from "react"
import { CARDS } from "@/data/solarTermCards"
import { DESKTOP_GALLERY_QUERY } from "./CardGallery"
import "./IntroDesktop.css"

const BLIND_COUNT = 14
const BLIND_DURATION_MS = 400
const BLINDS_SPREAD_MS = 500
const INTRO_PRESS_MS = 100
const FADE_DURATION_MS = 220

// Each mask layer paints one strip, using shared edges to avoid gaps between strips.
const blindsMask = Array.from({ length: BLIND_COUNT }, (_, index) => {
  const left = index * 100 / BLIND_COUNT
  const right = (index + 1) * 100 / BLIND_COUNT
  const delay = index * BLINDS_SPREAD_MS / (BLIND_COUNT - 1)
  const progress = `clamp(0, (var(--intro-blinds-time) - ${delay}) / ${BLIND_DURATION_MS}, 1)`
  const edge = `calc(${left}% + ${right - left}% * ${progress} * (2 - ${progress}))`
  return `linear-gradient(to right, transparent ${edge}, black ${edge} ${right}%, transparent ${right}%)`
}).join(", ")

type DesktopIntroExit = {
  animation: "intro-blinds" | "intro-short-fade"
  duration: number
  delay: number
  maskImage?: string
}

function supportsTypedCSSProperties() {
  return typeof CSS !== "undefined" && typeof Reflect.get(CSS, "registerProperty") === "function"
}

export function getDesktopIntroExit(): DesktopIntroExit {
  const supportsBlinds = supportsTypedCSSProperties()
    && CSS.supports("mask-image", "linear-gradient(to right, transparent calc(100% * clamp(0, 0.5, 1)), black 0)")

  return supportsBlinds
    ? { animation: "intro-blinds", duration: BLIND_DURATION_MS + BLINDS_SPREAD_MS, delay: INTRO_PRESS_MS, maskImage: blindsMask }
    : { animation: "intro-short-fade", duration: FADE_DURATION_MS, delay: INTRO_PRESS_MS }
}

type IntroCardLayout = {
  id: string
  src: string
  tx: string
  ty: string
  enterX: string
  enterY: string
  enterRot: string
  rot: number
  slotX: number
  slotY: number
  slotScale: number
  dropDelay: string
  flyDelay: string
}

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
  const total = CARDS.length
  return CARDS.map((card, index) => {
    // Distribute cards clockwise along an outer superellipse frame so the center stays open.
    const theta = -Math.PI * 0.75 + (index / total) * Math.PI * 2 + (seeded(index, 1) - 0.5) * 0.06
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)
    const u = Math.sign(cos) * Math.pow(Math.abs(cos), 0.85)
    const v = Math.sign(sin) * Math.pow(Math.abs(sin), 0.85)
    const band = (index % 2 === 0 ? 0.94 : 0.85) + (seeded(index, 2) - 0.5) * 0.04
    const tx = u * 41.5 * band
    const ty = v * 40.5 * band
    const enterX = u * 34 + (seeded(index, 3) - 0.5) * 6
    const enterY = v * 36 + (seeded(index, 4) - 0.5) * 6

    return {
      id: card.id,
      src: card.imagePath,
      tx: `${tx.toFixed(1)}vw`,
      ty: `${ty.toFixed(1)}vh`,
      enterX: `${enterX.toFixed(1)}vw`,
      enterY: `${enterY.toFixed(1)}vh`,
      enterRot: `${(seeded(index, 5) * 16 - 8).toFixed(1)}deg`,
      rot: seeded(index, 6) * 18 - 9,
      ...ringSlot(index % RING_SLOTS),
      dropDelay: `${280 + index * 42 + Math.round(seeded(index, 7) * 90)}ms`,
      flyDelay: `${index * 7}ms`,
    }
  })
}

const introCards = generateCards()

const DROP_MS = 650
const DROP_STAGGER_MS = 46
const DROP_VARIATION_MS = 14
const SETTLE_MS = 160
const FORM_MS = 850
const FORM_STAGGER_MS = 6
const ANIMATION_FALLBACK_MS = 100

type IntroStage = "dropping" | "settling" | "forming" | "ready"

function dropDelay(rank: number) {
  return rank * DROP_STAGGER_MS + Math.round(seeded(rank, 7) * DROP_VARIATION_MS)
}

const desktopSlots = CARDS.map((card, index) => {
  const angle = 2 * Math.PI * index / CARDS.length - Math.PI / 2
  return { card, index, x: Number(Math.cos(angle).toFixed(5)), y: Math.sin(angle) }
})
// Keep each half of the ring on the same side of the landing arc.
const landingOrder = [...desktopSlots].sort((a, b) => a.x - b.x || a.y - b.y)
const desktopCards = desktopSlots.map((slot) => {
  const rank = landingOrder.indexOf(slot)
  const spread = rank * 2 / (CARDS.length - 1) - 1
  return {
    ...slot,
    rank,
    style: {
      "--intro-ring-x": slot.x,
      "--intro-ring-y": slot.y,
      "--intro-slot-angle": `${slot.index * 360 / CARDS.length - 90}deg`,
      "--intro-land-x": spread,
      "--intro-land-y": `${(22 + 6 * (1 - spread ** 2)).toFixed(2)}cqh`,
      "--intro-drop-drift": `${((seeded(slot.index, 3) - 0.5) * 4).toFixed(2)}cqw`,
      "--intro-enter-angle": `${(seeded(slot.index, 5) * 20 - 10).toFixed(2)}deg`,
      "--intro-land-angle": `${(seeded(slot.index, 6) * 12 - 6).toFixed(2)}deg`,
      "--intro-orbit-side": Math.sign(slot.x || spread),
      "--intro-drop-delay": `${dropDelay(rank)}ms`,
      "--intro-form-delay": `${slot.index * FORM_STAGGER_MS}ms`,
      "--intro-card-order": rank,
    } as CSSProperties,
  }
})

const stageTimers = {
  dropping: { duration: DROP_MS + dropDelay(CARDS.length - 1) + ANIMATION_FALLBACK_MS, next: "settling" },
  settling: { duration: SETTLE_MS, next: "forming" },
  forming: { duration: FORM_MS + (CARDS.length - 1) * FORM_STAGGER_MS + ANIMATION_FALLBACK_MS, next: "ready" },
} as const

function subscribeToDesktopIntro(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_GALLERY_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

function isDesktopIntro() {
  return window.matchMedia(DESKTOP_GALLERY_QUERY).matches
}

function DesktopIntroCards({ frozen }: { frozen: boolean }) {
  const [stage, setStage] = useState<IntroStage>("dropping")
  const orbitReady = stage === "ready" && supportsTypedCSSProperties()
    && CSS.supports("translate", "calc(1px * cos(0deg)) calc(1px * sin(0deg))")

  useEffect(() => {
    if (frozen || stage === "ready") return
    const { duration, next } = stageTimers[stage]
    const timer = window.setTimeout(() => setStage((current) => current === stage ? next : current), duration)
    return () => window.clearTimeout(timer)
  }, [frozen, stage])

  return (
    <div
      className="intro-cards"
      data-intro-stage={stage}
      data-orbit-ready={orbitReady || undefined}
      style={{ "--intro-drop-duration": `${DROP_MS}ms`, "--intro-form-duration": `${FORM_MS}ms` } as CSSProperties}
      aria-hidden="true"
    >
      {desktopCards.map(({ card, index, rank, y, style }) => (
        <div key={card.id} className="intro-card" style={style} data-orbit={y < -0.01 || undefined}>
          <div
            className="intro-card-move"
            onAnimationEnd={index === CARDS.length - 1 ? (event) => {
              if (!frozen && event.target === event.currentTarget && event.animationName === "intro-form-ring") {
                setStage((current) => current === "forming" ? "ready" : current)
              }
            } : undefined}
          >
            <div
              className="intro-card-drop"
              onAnimationEnd={rank === CARDS.length - 1 ? (event) => {
                if (!frozen && event.target === event.currentTarget && event.animationName === "intro-drop-to-arc") {
                  setStage((current) => current === "dropping" ? "settling" : current)
                }
              } : undefined}
            >
              <div className="intro-card-hit">
                <div className="intro-card-face">
                  <Image
                    src={card.imagePath}
                    alt=""
                    fill
                    sizes="min(clamp(58px, 8vw, 116px), 14dvh)"
                    loading="eager"
                    fetchPriority={rank < 4 ? "high" : undefined}
                    className="intro-card-image"
                    draggable={false}
                    onError={({ currentTarget }) => { currentTarget.hidden = true }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export type SlotTarget = { x: number; y: number; w: number; h: number }

type IntroScreenProps = {
  onStart: () => void
  exiting: boolean
  canStart: boolean
  targets: SlotTarget[]
  baseWidth: number
  desktopExit: DesktopIntroExit | null
  onDesktopExitEnd: () => void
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
    "--enter-x": card.enterX,
    "--enter-y": card.enterY,
    "--enter-rot": card.enterRot,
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
          sizes="(max-width: 767px) clamp(42px, 11vw, 72px), clamp(84px, 8vw, 140px)"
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

export default function IntroScreen({ onStart, exiting, canStart, targets, baseWidth, desktopExit, onDesktopExitEnd }: IntroScreenProps) {
  const desktop = useSyncExternalStore(subscribeToDesktopIntro, isDesktopIntro, () => false)

  function start(event: MouseEvent<HTMLButtonElement>) {
    const intro = event.currentTarget.closest(".intro")
    const faces = intro?.querySelectorAll<HTMLElement>('[data-intro-stage="ready"] .intro-card-face') ?? []
    // Capture in-flight zooms before inert clears hover for the exit.
    const previews = Array.from(faces, (face) => ({
      face,
      transform: getComputedStyle(face).transform,
      hovered: face.parentElement?.matches(":hover"),
    }))
    for (const { face, transform, hovered } of previews) {
      if (transform !== "none") {
        face.style.transform = transform
        face.style.transition = "none"
      }
      if (hovered) face.closest<HTMLElement>(".intro-card")?.setAttribute("data-preview-frozen", "true")
    }
    onStart()
  }

  return (
    <div
      className={`intro${exiting ? " intro--exiting" : ""}`}
      inert={exiting || desktopExit !== null}
      data-desktop-exit={desktopExit?.animation}
      style={desktopExit ? {
        "--intro-exit-delay": `${desktopExit.delay}ms`,
        "--intro-exit-duration": `${desktopExit.duration}ms`,
        "--intro-blinds-end": desktopExit.duration,
        maskImage: desktopExit.maskImage,
      } as CSSProperties : undefined}
      onAnimationEnd={(event) => {
        if (desktopExit && event.target === event.currentTarget && event.animationName === desktopExit.animation) {
          onDesktopExitEnd()
        }
      }}
    >
      <div className="intro-ring-track" aria-hidden="true" />

      {desktopExit || (desktop && !exiting) ? <DesktopIntroCards frozen={desktopExit !== null} /> : (
        <div className="intro-cards" aria-hidden="true">
          {introCards.map((card, index) => (
            <IntroCard
              key={card.id}
              card={card}
              exit={exiting && targets.length > 0 ? computeExit(index, targets, baseWidth) : null}
              firstRow={index < 6}
            />
          ))}
        </div>
      )}

      <div className="intro-foreground">
        <h1 className="intro-title">廿四有声</h1>
        <p className="intro-sub">二十四节气 · 四季漫游</p>
        <button type="button" className="intro-start" disabled={!canStart} onClick={start}>
          开始
        </button>
      </div>
    </div>
  )
}
