"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react"
import { CARDS } from "@/data/solarTermCards"
import type { SolarTermCard } from "@/data/solarTermCards"
import { useHandSwipe } from "@/hooks/useHandSwipe"
import { useSceneAudio } from "@/hooks/useSceneAudio"
import { useSwipeTone } from "@/hooks/useSwipeTone"
import type { SwipeDirection, SwipeGuide, SwipeMode } from "@/lib/handSwipe"
import { CENTER_MIN_X, CENTER_MAX_X, isInCenter } from "@/lib/handSwipe"
import CardRing, { PIXELS_PER_CARD, wrapCardIndex } from "./CardRing"
import CardReveal from "./CardReveal"
import type { RevealPhase } from "./CardReveal"
import PinchProgress from "./PinchProgress"
import ScenePoem from "./ScenePoem"
import type { Poem } from "./ScenePoem"
import SeasonBackground from "./SeasonBackground"
import SeasonEffects from "./SeasonEffects"
import { samePinchTarget } from "@/lib/pinch"
import type { PinchContext, PinchTarget } from "@/lib/pinch"

const SNAP_DURATION_MS = 240
const WHEEL_IDLE_MS = 150
const SEASON_SETTLE_MS = 200
const READING_MS = 900
const NARROW_GALLERY_QUERY = "(max-width: 767px)"
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"
export const DESKTOP_GALLERY_QUERY = "(min-width: 768px) and (any-pointer: fine)"
const SEASON_ACCENTS: Record<SolarTermCard["season"], string> = {
  春季: "#819965",
  夏季: "#528477",
  秋季: "#C9A04A",
  冬季: "#7C95AE",
}
const CHINESE_DIGITS = "〇一二三四五六七八九"

type Reveal = {
  slot: number
  card: SolarTermCard
  season: SolarTermCard["season"]
  start: DOMRect | undefined
  flip: boolean
  faceReady: boolean
  phase: RevealPhase
}

const gestureHints: Record<SwipeGuide, string> = {
  searching: "请举起一只手，让摄像头看到手掌",
  centering: "已看到手，请移到画面中间",
  settling: "手已居中，请稍停一下",
  ready: "已就绪　← 左挥看下一张　·　右挥看上一张 →",
  returning: "已切换一张，请回到画面中间并停稳",
  "repeat-pending-left": "已切换一张，继续向左移并停留可连翻",
  "repeat-pending-right": "已切换一张，继续向右移并停留可连翻",
  "holding-left": "保持在左侧即可连续看下一张",
  "holding-right": "保持在右侧即可连续看上一张",
  "repeating-left": "正在连续看下一张，手移回中间即可停止",
  "repeating-right": "正在连续看上一张，手移回中间即可停止",
}

function isNarrowGallery() {
  return window.matchMedia(NARROW_GALLERY_QUERY).matches
}

function subscribeToDesktopGallery(onChange: () => void) {
  const desktop = window.matchMedia(DESKTOP_GALLERY_QUERY)
  desktop.addEventListener("change", onChange)
  return () => desktop.removeEventListener("change", onChange)
}

function isDesktopGallery() {
  return window.matchMedia(DESKTOP_GALLERY_QUERY).matches
}

function formatCardNumber(number: number, compact = false) {
  const tens = Math.floor(number / 10)
  const ones = number % 10
  if (tens === 0) return CHINESE_DIGITS[ones]
  const prefix = compact && tens === 2 && ones !== 0 ? "廿" : `${tens === 1 ? "" : CHINESE_DIGITS[tens]}十`
  return prefix + (ones === 0 ? "" : CHINESE_DIGITS[ones])
}

export default function CardGallery({ introEntering = false }: { introEntering?: boolean }) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const focusAfterIntro = useRef(introEntering)
  const modeButtonRef = useRef<HTMLButtonElement>(null)
  const sceneReturnRef = useRef<HTMLButtonElement>(null)
  const gestureButtonRef = useRef<HTMLButtonElement>(null)
  const focusModeButton = useRef(false)
  const positionRef = useRef(0)
  const targetRef = useRef(0)
  const frameRef = useRef<number | null>(null)
  const wheelTimerRef = useRef<number | null>(null)
  const seasonTimerRef = useRef<number | null>(null)
  const draggingRef = useRef(false)
  const scrubPointerRef = useRef<number | null>(null)
  const revealRef = useRef<Reveal | null>(null)
  const interactionRevision = useRef(0)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [sceneFailed, setSceneFailed] = useState(false)
  const [sceneAttempt, setSceneAttempt] = useState(0)
  const [sceneVisible, setSceneVisible] = useState(false)
  const {
    audioRef, label: audioLabel, prepare: prepareAudio, startAutomatically, stop: stopAudio,
    onControl: onAudioControl, onEnded: onAudioEnded, onPause: onAudioPause, onError: onAudioError,
  } = useSceneAudio()
  const [poem, setPoem] = useState<Poem | null>(null)
  const [swipeMode, setSwipeMode] = useState<SwipeMode>("single")
  const [gestureSettingsOpen, setGestureSettingsOpen] = useState(false)
  const [position, setPosition] = useState(0)
  const currentIndex = wrapCardIndex(Math.round(position))
  const currentCard = CARDS[currentIndex]
  const [displaySeason, setDisplaySeason] = useState(currentCard.season)
  const displaySeasonRef = useRef(displaySeason)

  useEffect(() => {
    if (introEntering || !focusAfterIntro.current) return
    focusAfterIntro.current = false
    viewportRef.current?.focus({ preventScroll: true })
  }, [introEntering])

  const showSeason = useCallback((season: SolarTermCard["season"]) => {
    displaySeasonRef.current = season
    setDisplaySeason(season)
  }, [])

  const cancelSeasonCheck = useCallback(() => {
    if (seasonTimerRef.current !== null) window.clearTimeout(seasonTimerRef.current)
    seasonTimerRef.current = null
  }, [])

  const subscribeToGalleryWidth = useCallback((onChange: () => void) => {
    const narrowScreen = window.matchMedia(NARROW_GALLERY_QUERY)
    const onWidthChange = () => {
      cancelSeasonCheck()
      if (!narrowScreen.matches && revealRef.current === null) {
        showSeason(CARDS[wrapCardIndex(Math.round(positionRef.current))].season)
      }
      onChange()
    }
    narrowScreen.addEventListener("change", onWidthChange)
    return () => narrowScreen.removeEventListener("change", onWidthChange)
  }, [cancelSeasonCheck, showSeason])
  const narrowGallery = useSyncExternalStore(subscribeToGalleryWidth, isNarrowGallery, () => false)
  const desktopGallery = useSyncExternalStore(subscribeToDesktopGallery, isDesktopGallery, () => false)
  const { unlock: unlockSwipeTone, playTone, stop: stopSwipeTone } = useSwipeTone(desktopGallery)
  const poemPath = desktopGallery ? reveal?.card.poemPath : undefined
  const sceneReady = reveal?.phase === "scene" && sceneVisible && !sceneFailed
  const mode = reveal ? "detail" : "ring"
  const showBacks = mode === "ring" && !narrowGallery
  const backgroundSeason = reveal?.season ?? (showBacks ? displaySeason : currentCard.season)
  const revealLabel = showBacks ? "翻开这张牌" : "查看大图"
  const currentCardTitle = `${currentCard.nameZh} · ${currentCard.sceneTitle}`
  const cardPosition = currentIndex + 1
  const positionDescription = desktopGallery
    ? `${currentCard.nameZh}，第${formatCardNumber(cardPosition)}张，共${formatCardNumber(CARDS.length)}张`
    : `第 ${cardPosition} 张，共 ${CARDS.length} 张`

  useEffect(() => {
    if (sceneReady) startAutomatically()
  }, [sceneReady, startAutomatically])

  useEffect(() => {
    if (!poemPath) return
    const controller = new AbortController()

    async function loadPoem(path: string) {
      try {
        const response = await fetch(path, { signal: controller.signal })
        if (!response.ok) return
        const text = await response.text()
        if (controller.signal.aborted || revealRef.current?.card.poemPath !== path) return

        const [title, ...body] = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/)
          .map((line) => line.trim()).filter(Boolean)
        const credit = body.pop()
        if (title && body.length && credit) setPoem({ title, body, credit })
      } catch {
        // Poem text is optional. The scene stays available if it cannot be read.
      }
    }

    void loadPoem(poemPath)
    return () => controller.abort()
  }, [poemPath])

  const getPinchContext = useCallback((): PinchContext => ({
    target: { view: revealRef.current ? "detail" : "ring", slot: Math.round(positionRef.current), revision: interactionRevision.current },
    settled: (revealRef.current === null || revealRef.current.phase === "scene")
      && !draggingRef.current && scrubPointerRef.current === null
      && frameRef.current === null && wheelTimerRef.current === null
      && Math.abs(positionRef.current - Math.round(positionRef.current)) < 0.0001
      && Math.abs(positionRef.current - targetRef.current) < 0.0001,
  }), [])

  const checkSeason = useCallback(() => {
    const { target, settled } = getPinchContext()
    if (!viewportRef.current || !settled || target.view !== "ring" || isNarrowGallery()) return
    const season = CARDS[wrapCardIndex(target.slot)].season
    if (season === displaySeasonRef.current) return

    cancelSeasonCheck()
    seasonTimerRef.current = window.setTimeout(() => {
      seasonTimerRef.current = null
      const current = getPinchContext()
      if (current.settled && current.target.view === "ring" && !isNarrowGallery()
        && CARDS[wrapCardIndex(current.target.slot)].season === season) {
        showSeason(season)
      }
    }, SEASON_SETTLE_MS)
  }, [cancelSeasonCheck, getPinchContext, showSeason])

  const updatePosition = useCallback((next: number) => {
    positionRef.current = next
    setPosition(next)
  }, [])

  const cancelMotion = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current)
    frameRef.current = null
    wheelTimerRef.current = null
    cancelSeasonCheck()
  }, [cancelSeasonCheck])

  const goTo = useCallback((target: number, immediate = false) => {
    interactionRevision.current += 1
    cancelMotion()
    targetRef.current = target
    const from = positionRef.current
    const reducedMotion = window.matchMedia(REDUCED_MOTION)
    if (immediate || reducedMotion.matches || from === target) {
      updatePosition(target)
      checkSeason()
      return
    }

    const startedAt = performance.now()
    function animate(now: number) {
      const progress = Math.max(0, (now - startedAt) / SNAP_DURATION_MS)
      if (progress >= 1 || reducedMotion.matches) {
        frameRef.current = null
        updatePosition(target)
        checkSeason()
        return
      }

      const eased = 1 - (1 - progress) ** 3
      updatePosition(from + (target - from) * eased)
      frameRef.current = requestAnimationFrame(animate)
    }
    frameRef.current = requestAnimationFrame(animate)
  }, [cancelMotion, checkSeason, updatePosition])

  function goToIndex(index: number, immediate = false) {
    if (revealRef.current) return
    const cycle = Math.round((targetRef.current - index) / CARDS.length)
    goTo(index + cycle * CARDS.length, immediate)
  }

  const step = useCallback((direction: -1 | 1) => {
    if (!revealRef.current) goTo(targetRef.current + direction)
  }, [goTo])

  const rotateTo = useCallback((next: number) => {
    interactionRevision.current += 1
    cancelMotion()
    const previous = wrapCardIndex(Math.round(positionRef.current))
    targetRef.current = Math.round(next)
    const selected = wrapCardIndex(targetRef.current)
    updatePosition(next)
    if (previous !== selected) playTone(selected)
  }, [cancelMotion, playTone, updatePosition])

  const snap = useCallback(() => {
    if (!revealRef.current) goTo(Math.round(positionRef.current))
  }, [goTo])

  const rotateWithWheel = useCallback((pixels: number) => {
    if (revealRef.current) return
    rotateTo(positionRef.current + pixels / PIXELS_PER_CARD)
    wheelTimerRef.current = window.setTimeout(snap, WHEEL_IDLE_MS)
  }, [rotateTo, snap])

  useEffect(() => cancelMotion, [cancelMotion])

  useEffect(() => {
    const cancelScrub = () => {
      if (scrubPointerRef.current === null) return
      scrubPointerRef.current = null
      checkSeason()
    }
    const finishScrub = (event: globalThis.PointerEvent) => {
      if (scrubPointerRef.current === event.pointerId) cancelScrub()
    }
    window.addEventListener("pointerup", finishScrub, true)
    window.addEventListener("pointercancel", finishScrub, true)
    window.addEventListener("blur", cancelScrub)
    return () => {
      window.removeEventListener("pointerup", finishScrub, true)
      window.removeEventListener("pointercancel", finishScrub, true)
      window.removeEventListener("blur", cancelScrub)
    }
  }, [checkSeason])

  function startScrub(event: PointerEvent<HTMLInputElement>) {
    if (revealRef.current || !event.isPrimary || event.button !== 0) return
    scrubPointerRef.current = event.pointerId
    goTo(Math.round(positionRef.current), true)
  }

  useEffect(() => {
    if (reveal?.phase === "scene" && document.activeElement === viewportRef.current) {
      sceneReturnRef.current?.focus({ preventScroll: true })
    }
    if (!focusModeButton.current) return
    focusModeButton.current = false
    modeButtonRef.current?.focus({ preventScroll: true })
  }, [reveal?.phase])

  const updateReveal = useCallback((next: Reveal | null) => {
    revealRef.current = next
    setReveal(next)
  }, [])

  const beginReveal = useCallback(() => {
    if (revealRef.current) return
    stopSwipeTone()
    const slot = Math.round(positionRef.current)
    const card = CARDS[wrapCardIndex(slot)]
    const flip = !isNarrowGallery()
    const start = viewportRef.current?.querySelector('.card-ring-thumbnail[aria-current="true"]')?.getBoundingClientRect()
    interactionRevision.current += 1
    cancelMotion()
    targetRef.current = slot
    draggingRef.current = false
    scrubPointerRef.current = null
    setGestureSettingsOpen(false)
    setSceneFailed(false)
    setSceneAttempt(0)
    setSceneVisible(false)
    setPoem(null)
    prepareAudio(card.musicPath)
    viewportRef.current?.focus({ preventScroll: true })
    updateReveal({ slot, card, season: flip ? displaySeasonRef.current : card.season, start, flip, faceReady: false, phase: "expanding" })
  }, [cancelMotion, prepareAudio, stopSwipeTone, updateReveal])

  const returnToRing = useCallback(() => {
    const current = revealRef.current
    if (!current) return
    stopAudio()
    focusModeButton.current = true
    updateReveal(null)
    if (!isNarrowGallery()) showSeason(current.card.season)
    goTo(current.slot, true)
  }, [goTo, showSeason, stopAudio, updateReveal])

  useEffect(() => {
    if (mode !== "detail") return
    const cancel = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      returnToRing()
    }
    window.addEventListener("keydown", cancel)
    return () => window.removeEventListener("keydown", cancel)
  }, [mode, returnToRing])

  const advanceReveal = useCallback((current: Reveal, phase: RevealPhase, faceReady = current.faceReady) => {
    if (revealRef.current !== current) return
    updateReveal({ ...current, phase, faceReady })
    if (phase === "holding" || phase === "scene") updatePosition(current.slot)
  }, [updatePosition, updateReveal])

  useEffect(() => {
    if (!reveal || reveal.phase === "scene" || !reveal.faceReady) return
    const motion = window.matchMedia(REDUCED_MOTION)
    if (reveal.phase === "holding") {
      const timer = window.setTimeout(() => advanceReveal(reveal, motion.matches ? "scene" : "dissolving"), READING_MS)
      return () => window.clearTimeout(timer)
    }
    const finishIfReduced = () => {
      if (motion.matches) advanceReveal(reveal, reveal.phase === "expanding" ? "holding" : "scene")
    }
    finishIfReduced()
    motion.addEventListener("change", finishIfReduced)
    return () => motion.removeEventListener("change", finishIfReduced)
  }, [advanceReveal, reveal])

  const handleSceneError = useCallback(() => {
    setSceneVisible(false)
    setSceneFailed(true)
    stopAudio()
  }, [stopAudio])
  const handleSceneVisible = useCallback(() => setSceneVisible(true), [])

  const confirmPinch = useCallback((target: PinchTarget) => {
    const current = getPinchContext()
    if (!current.settled || !samePinchTarget(current.target, target)) return
    if (target.view === "ring") beginReveal()
    else returnToRing()
  }, [beginReveal, getPinchContext, returnToRing])
  const pinchControls = useMemo(() => ({ getContext: getPinchContext, onConfirm: confirmPinch }), [getPinchContext, confirmPinch])

  const onRingInteraction = useCallback((active: boolean) => {
    if (revealRef.current) return
    draggingRef.current = active
    if (active) {
      interactionRevision.current += 1
      cancelSeasonCheck()
    } else {
      checkSeason()
    }
  }, [cancelSeasonCheck, checkSeason])

  const onSwipe = useCallback((direction: SwipeDirection) => {
    if (scrubPointerRef.current !== null || revealRef.current) return
    const delta = direction === "left" ? 1 : -1
    const selected = wrapCardIndex(targetRef.current + delta)
    step(delta)
    playTone(selected)
  }, [playTone, step])
  const { videoRef, status: gestureStatus, guide, palmX, error: gestureError, pinch, start, stop } = useHandSwipe(onSwipe, swipeMode, pinchControls)
  const gestureEnabled = gestureStatus === "starting" || gestureStatus === "running"
  const pinchProgress = gestureStatus === "running" && pinch.phase === "holding"
    && (!reveal || reveal.phase === "scene")
    && pinch.target?.view === mode && pinch.target.slot === Math.round(position)
    ? pinch.progress : null
  const centerHint = (guide === "centering" || guide === "returning" || guide === "ready") && palmX != null && !isInCenter(palmX)
    ? (palmX < CENTER_MIN_X ? "向右移到中间" : "向左移到中间") : null
  const gestureHint = centerHint ?? (pinch.phase === "locked" ? "松开两指，再捏一次可切换牌环与场景"
    : pinchProgress !== null ? "保持轻捏，正在翻开这张牌"
      : guide === "ready" && pinch.phase === "waiting-open" ? "先松开两指，再轻捏确认"
        : guide === "ready" ? "左右挥手选牌，拇指与食指轻捏翻开"
          : gestureHints[guide])
  const keyboardHint = `← → 选牌 · Enter ${revealLabel}`
  const cameraHint = gestureStatus === "starting" ? "正在开启摄像头与加载模型…"
    : gestureStatus === "running" ? gestureHint : undefined
  const footerError = gestureSettingsOpen ? null : gestureError
  const footerHint = cameraHint ?? (narrowGallery && mode === "ring" ? "左右滑动选牌" : keyboardHint)

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_GALLERY_QUERY)
    const stopOnMobile = () => { if (!desktop.matches) stop() }
    desktop.addEventListener("change", stopOnMobile)
    return () => desktop.removeEventListener("change", stopOnMobile)
  }, [stop])

  function selectThumbnail(slot: number) {
    if (revealRef.current) return
    if (slot === Math.round(positionRef.current)) beginReveal()
    else {
      goTo(slot)
      viewportRef.current?.focus({ preventScroll: true })
    }
  }

  function dragTo(next: number) {
    if (revealRef.current) return
    viewportRef.current?.focus({ preventScroll: true })
    rotateTo(next)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (revealRef.current) {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        event.preventDefault()
      }
      return
    }
    // Leave navigation keys on the slider and mode options to the browser.
    if (event.key !== "Escape" && event.target instanceof HTMLInputElement
      && (event.target.type === "range" || event.target.type === "radio")) return

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault()
        step(event.key === "ArrowLeft" ? -1 : 1)
        break
      case "Home":
      case "End":
        event.preventDefault()
        goToIndex(event.key === "Home" ? 0 : CARDS.length - 1)
        break
      case "Enter":
        if (viewportRef.current?.contains(event.target as Node)) {
          event.preventDefault()
          beginReveal()
        }
        break
      case "Escape":
        if (gestureSettingsOpen) {
          event.preventDefault()
          setGestureSettingsOpen(false)
          gestureButtonRef.current?.focus()
        }
        break
    }
  }

  return (
    <main
      className="card-gallery"
      data-paper-footer={desktopGallery || undefined}
      style={desktopGallery ? { "--season-accent": SEASON_ACCENTS[currentCard.season] } as CSSProperties : undefined}
      aria-label="卡片画廊"
      inert={introEntering}
      aria-hidden={introEntering || undefined}
      onPointerDownCapture={desktopGallery ? unlockSwipeTone : undefined}
      onPointerUpCapture={desktopGallery ? unlockSwipeTone : undefined}
      onKeyDownCapture={desktopGallery ? unlockSwipeTone : undefined}
      onKeyDown={handleKeyDown}
    >
      <SeasonBackground
        season={backgroundSeason}
        scene={reveal ? { src: reveal.card.detailBackgroundPath, visible: reveal.phase === "scene", attempt: sceneAttempt } : undefined}
        onSceneError={handleSceneError}
        onSceneVisible={handleSceneVisible}
      />
      <audio
        ref={audioRef}
        preload="auto"
        onEnded={onAudioEnded}
        onPause={onAudioPause}
        onError={onAudioError}
        hidden
      />
      <header className="gallery-header">
        {/* <div className="gallery-heading">
          <p className="gallery-brand">廿四有声</p>
          <h1 id="gallery-title">卡片画廊</h1>
        </div> */}
        {/* <p className="gallery-collection">{CARDS.length} 张牌</p> */}
      </header>

      <div
        id="gallery-viewport"
        ref={viewportRef}
        className="gallery-viewport"
        role="region"
        aria-roledescription="轮播"
        aria-label="二十四节气卡片画廊"
        aria-describedby={reveal ? undefined : "gallery-hint"}
        tabIndex={0}
      >
        <SeasonEffects season={displaySeason} visible={showBacks} />
        {(!reveal || reveal.phase === "expanding") && (
          <figure
            className="gallery-slide"
            inert={reveal !== null}
            aria-hidden={reveal ? true : undefined}
            data-revealing={reveal?.faceReady || undefined}
          >
            <CardRing
              position={position}
              showBacks={reveal?.flip ?? showBacks}
              onDrag={dragTo}
              onSnap={snap}
              onWheel={rotateWithWheel}
              onSelect={selectThumbnail}
              onInteractionChange={onRingInteraction}
              pinchProgress={reveal ? null : pinchProgress}
            />
            {!(reveal?.flip ?? showBacks) && (
              <figcaption className="gallery-caption">
                <p className="gallery-season">{currentCard.season}</p>
                <h2>{currentCard.nameZh}</h2>
                <p className="gallery-scene-title" lang="zh-CN">{currentCard.sceneTitle}</p>
              </figcaption>
            )}
          </figure>
        )}
      </div>

      {reveal && reveal.phase !== "scene" && (
        <CardReveal
          card={reveal.card}
          start={reveal.start}
          flip={reveal.flip}
          ready={reveal.faceReady}
          phase={reveal.phase}
          onReady={() => {
            if (reveal.faceReady) return
            advanceReveal(reveal, window.matchMedia(REDUCED_MOTION).matches ? "holding" : "expanding", true)
          }}
          onError={() => { if (!reveal.faceReady) advanceReveal(reveal, "scene") }}
          onMotionEnd={() => {
            if (reveal.phase === "expanding" && reveal.faceReady) advanceReveal(reveal, "holding")
            if (reveal.phase === "dissolving") advanceReveal(reveal, "scene")
          }}
        />
      )}

      {desktopGallery && reveal && sceneReady && poem && (
        <ScenePoem cardId={reveal.card.id} poem={poem} />
      )}

      {reveal?.phase === "scene" && (
        <div className="gallery-scene-controls">
          {sceneFailed && <p role="alert">场景加载失败</p>}
          {sceneFailed && (
            <button type="button" onClick={() => {
              sceneReturnRef.current?.focus()
              prepareAudio(reveal.card.musicPath)
              setSceneFailed(false)
              setSceneVisible(false)
              setSceneAttempt((attempt) => attempt + 1)
            }}>重试</button>
          )}
          <button
            type="button"
            ref={sceneReturnRef}
            data-pinch-active={pinchProgress !== null || undefined}
            onClick={returnToRing}
          >
            返回牌环
            {pinchProgress !== null && <PinchProgress progress={pinchProgress} />}
          </button>
          {sceneReady && (
            <button type="button" className="gallery-scene-audio" onClick={onAudioControl}>{audioLabel}</button>
          )}
        </div>
      )}

      <footer className="gallery-footer" inert={reveal !== null} aria-hidden={reveal ? true : undefined}>
        <div
          className="gallery-deck-track"
          style={{
            "--deck-length": CARDS.length,
            "--deck-progress": `${currentIndex / (CARDS.length - 1) * 100}%`,
          } as CSSProperties}
        >
          {desktopGallery && (
            <div className="gallery-deck-marks" aria-hidden="true">
              {CARDS.map((card, index) => {
                const seasonStart = CARDS[index - 1]?.season !== card.season
                return (
                  <span
                    key={card.id}
                    className="gallery-deck-mark"
                    data-season-start={seasonStart || undefined}
                    style={{ left: `${index * 100 / (CARDS.length - 1)}%`, color: SEASON_ACCENTS[card.season] }}
                  >
                    {seasonStart && <span className="gallery-deck-season">{card.season[0]}</span>}
                  </span>
                )
              })}
            </div>
          )}
          <input
            className="gallery-deck-slider"
            type="range"
            min={1}
            max={CARDS.length}
            step={1}
            value={cardPosition}
            aria-label="跳转到牌组位置"
            aria-valuetext={positionDescription}
            aria-controls="gallery-viewport"
            onPointerDown={startScrub}
            onChange={(event) => goToIndex(event.currentTarget.valueAsNumber - 1, true)}
          />
        </div>
        <div className="gallery-actions">
          <div className="gallery-main-controls">
            <button type="button" className="gallery-arrow" aria-label="上一张" aria-controls="gallery-viewport" onClick={() => step(-1)}>
              <span aria-hidden="true">{desktopGallery ? "〈" : "←"}</span>
            </button>
            <button
              type="button"
              ref={modeButtonRef}
              className="gallery-mode-button"
              aria-controls="gallery-viewport"
              onClick={beginReveal}
            >
              {revealLabel}
            </button>
            <button type="button" className="gallery-arrow" aria-label="下一张" aria-controls="gallery-viewport" onClick={() => step(1)}>
              <span aria-hidden="true">{desktopGallery ? "〉" : "→"}</span>
            </button>
          </div>
          <p className="gallery-position" role="status" aria-live="polite" aria-atomic="true">
            {desktopGallery ? (
              <>
                <span className="sr-only">{positionDescription}</span>
                <span className="gallery-position-label" aria-hidden="true">
                  {currentCard.nameZh} · {formatCardNumber(cardPosition, true)} <span className="gallery-count-total">/ {formatCardNumber(CARDS.length, true)}</span>
                </span>
              </>
            ) : (
              <>
                {!showBacks && <span className="sr-only">{currentCardTitle}，</span>}
                {cardPosition} <span className="gallery-count-total">/ {CARDS.length}</span>
              </>
            )}
          </p>
          <div className="gallery-gesture">
            <button
              ref={gestureButtonRef}
              type="button"
              className="gallery-gesture-toggle"
              aria-expanded={gestureSettingsOpen}
              aria-controls="gallery-gesture-panel"
              data-running={gestureStatus === "running" || undefined}
              onClick={() => setGestureSettingsOpen((open) => !open)}
            >
              手势设置
              <span className="gesture-chevron" aria-hidden="true" />
            </button>
            <div id="gallery-gesture-panel" className="gallery-gesture-panel" hidden={!gestureSettingsOpen}>
              <button
                type="button"
                className="gallery-camera-button"
                aria-pressed={gestureEnabled}
                aria-describedby={!gestureEnabled ? "gallery-camera-privacy" : undefined}
                onClick={() => {
                  if (gestureEnabled) {
                    stop()
                  } else {
                    unlockSwipeTone()
                    void start()
                  }
                }}
              >
                {gestureStatus === "starting" ? "取消开启" : gestureEnabled ? "关闭摄像头" : "开启摄像头"}
              </button>
              {!gestureEnabled && <p id="gallery-camera-privacy" className="gallery-camera-privacy">画面仅在本机处理</p>}
              {gestureStatus === "running" && <fieldset className="gesture-modes" role="radiogroup">
                <legend className="sr-only">手势翻页方式</legend>
                {([{ value: "single", label: "单次翻页" }, { value: "repeat", label: "停留连翻" }] as const).map((option) => (
                  <label key={option.value} className="gesture-mode-option">
                    <input
                      type="radio"
                      name="gesture-swipe-mode"
                      value={option.value}
                      checked={swipeMode === option.value}
                      onChange={() => setSwipeMode(option.value)}
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>}
              {gestureError && gestureSettingsOpen && <p className="gallery-gesture-error" role="alert">{gestureError}</p>}
            </div>
          </div>
        </div>
        {gestureStatus === "running" && (
          <div className="gesture-center-track" aria-hidden="true">
            <span className="gesture-center-band" style={{ left: `${CENTER_MIN_X * 100}%`, width: `${(CENTER_MAX_X - CENTER_MIN_X) * 100}%` }} />
            {palmX != null && <span className="gesture-palm-dot" data-centered={isInCenter(palmX)} style={{ left: `${Math.max(0, Math.min(1, palmX)) * 100}%` }} />}
          </div>
        )}
        <p
          id="gallery-hint"
          className="gallery-hint"
          data-keyboard-hint={(desktopGallery && !footerError && footerHint === keyboardHint) || undefined}
          aria-live="polite"
          aria-atomic="true"
        >
          {footerError
            ? <span className="gallery-gesture-error" role="alert">{footerError}</span>
            : footerHint}
        </p>
        <video ref={videoRef} className="gesture-video" muted playsInline aria-hidden="true" />
      </footer>
    </main>
  )
}
