"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import CardGallery, { DESKTOP_GALLERY_QUERY } from "@/components/CardGallery"
import IntroScreen, { getDesktopIntroExit } from "@/components/IntroScreen"
import type { SlotTarget } from "@/components/IntroScreen"

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"
const MOBILE_INTRO_EXIT_MS = 1700

type PageState = { phase: "intro" | "gallery" }
  | { phase: "enter"; exit: "mobile" | ReturnType<typeof getDesktopIntroExit> }

function subscribeToReducedMotion(callback: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY)
  media.addEventListener("change", callback)
  return () => media.removeEventListener("change", callback)
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function getServerReducedMotion() {
  return null
}

export default function HomePage() {
  const reducedMotion = useSyncExternalStore<boolean | null>(subscribeToReducedMotion, getReducedMotion, getServerReducedMotion)
  const [page, setPage] = useState<PageState>({ phase: "intro" })
  const [mobileLayout, setMobileLayout] = useState<{ targets: SlotTarget[]; baseWidth: number } | null>(null)
  const exit = page.phase === "enter" ? page.exit : null
  const desktopExit = exit === "mobile" ? null : exit
  const finishEnter = useCallback(() => setPage({ phase: "gallery" }), [])

  useEffect(() => {
    if (exit !== "mobile") return

    let exitTimer: number | undefined
    const frame = window.requestAnimationFrame(() => {
      const targets = Array.from(document.querySelectorAll(".card-ring-thumbnail"), (thumbnail) => {
        const { left, top, width, height } = thumbnail.getBoundingClientRect()
        return { x: left, y: top, w: width, h: height }
      }).filter(({ w, h }) => w > 0 && h > 0)
      const baseWidth = document.querySelector<HTMLElement>(".intro-card")?.offsetWidth || 88
      setMobileLayout({ targets, baseWidth })
      exitTimer = window.setTimeout(finishEnter, MOBILE_INTRO_EXIT_MS)
    })

    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(exitTimer)
    }
  }, [exit, finishEnter])

  useEffect(() => {
    if (!desktopExit) return
    const timer = window.setTimeout(finishEnter, reducedMotion ? 0 : desktopExit.delay + desktopExit.duration + 100)
    return () => window.clearTimeout(timer)
  }, [desktopExit, finishEnter, reducedMotion])

  function startGallery() {
    const next = window.matchMedia(DESKTOP_GALLERY_QUERY).matches ? getDesktopIntroExit() : "mobile"
    setPage((current) => current.phase === "intro" ? { phase: "enter", exit: next } : current)
  }

  return (
    <>
      {page.phase !== "gallery" && !reducedMotion && (
        <IntroScreen
          exiting={mobileLayout !== null}
          canStart={page.phase === "intro" && reducedMotion === false}
          targets={mobileLayout?.targets ?? []}
          baseWidth={mobileLayout?.baseWidth ?? 88}
          desktopExit={desktopExit}
          onDesktopExitEnd={finishEnter}
          onStart={startGallery}
        />
      )}
      {(page.phase !== "intro" || reducedMotion) && <CardGallery introEntering={desktopExit !== null && !reducedMotion} />}
    </>
  )
}
