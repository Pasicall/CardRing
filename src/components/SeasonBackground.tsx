"use client"

import Image from "next/image"
import type { StaticImageData } from "next/image"
import { memo, useCallback, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"
import type { SolarTermCard } from "@/data/solarTermCards"
import springBackground from "../../public/assets/background/1_spring_background.png"
import summerBackground from "../../public/assets/background/2_summer_background.png"
import autumnBackground from "../../public/assets/background/3_autumn_background.png"
import winterBackground from "../../public/assets/background/4_winter_background.png"

type Season = SolarTermCard["season"]
type Incoming = { src: string; phase: "loading" | "ready" | "fading" }
type BackgroundState = { current: string | null; incoming: Incoming | null; requested: string }
type Scene = { src: string; visible: boolean; attempt: number }

const backgrounds: Record<Season, StaticImageData> = {
  春季: springBackground,
  夏季: summerBackground,
  秋季: autumnBackground,
  冬季: winterBackground,
}
const FADE_MS = 650
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

function BackgroundLayers({ targetSrc, kind, visible = true, onError, onVisible }: {
  targetSrc: string
  kind: "season" | "scene"
  visible?: boolean
  onError?: () => void
  onVisible?: () => void
}) {
  const incomingImage = useRef<HTMLImageElement>(null)
  const [background, setBackground] = useState<BackgroundState>({
    current: null,
    incoming: { src: targetSrc, phase: "loading" },
    requested: targetSrc,
  })
  const { current, incoming, requested } = background

  if (requested !== targetSrc) {
    setBackground({
      current,
      incoming: incoming?.phase === "fading" ? incoming : current === targetSrc ? null : { src: targetSrc, phase: "loading" },
      requested: targetSrc,
    })
  }

  const finish = useCallback((completed: Incoming) => {
    setBackground((state) => {
      if (state.incoming !== completed) return state
      return {
        current: completed.src,
        incoming: state.requested === completed.src ? null : { src: state.requested, phase: "loading" },
        requested: state.requested,
      }
    })
  }, [])

  useLayoutEffect(() => {
    const image = incomingImage.current
    if (incoming?.phase !== "loading" || !image?.decode) return

    let active = true
    void image.decode().then(() => {
      if (!active) return
      setBackground((state) => state.incoming !== incoming ? state : {
        ...state, incoming: { ...incoming, phase: "ready" },
      })
    }, () => {
      if (!active) return
      setBackground((state) => state.incoming === incoming ? { ...state, incoming: null } : state)
      onError?.()
    })

    return () => { active = false }
  }, [incoming, onError])

  useLayoutEffect(() => {
    if (incoming?.phase !== "ready" || !visible) return
    const motion = window.matchMedia(REDUCED_MOTION)
    if ((kind === "season" && current === null) || motion.matches) {
      let active = true
      void Promise.resolve().then(() => { if (active) finish(incoming) })
      return () => { active = false }
    }

    // Give the decoded layer a paint at zero opacity before starting the fade.
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        if (motion.matches) {
          finish(incoming)
          return
        }
        setBackground((state) => state.incoming === incoming
          ? { ...state, incoming: { ...incoming, phase: "fading" } }
          : state)
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [current, finish, incoming, kind, visible])

  useLayoutEffect(() => {
    if (incoming?.phase !== "fading") return
    const motion = window.matchMedia(REDUCED_MOTION)
    const finishIfReduced = (event: MediaQueryListEvent) => {
      if (event.matches) finish(incoming)
    }
    // Some browsers omit transitionend when the tab is hidden or motion is reduced.
    const timer = window.setTimeout(() => finish(incoming), FADE_MS + 50)
    motion.addEventListener("change", finishIfReduced)
    return () => {
      window.clearTimeout(timer)
      motion.removeEventListener("change", finishIfReduced)
    }
  }, [finish, incoming])

  useLayoutEffect(() => {
    if (visible && current === targetSrc) onVisible?.()
  }, [current, onVisible, targetSrc, visible])

  return (
    <div className="season-background" data-background-kind={kind} aria-hidden="true" style={{ "--season-background-fade": `${FADE_MS}ms` } as CSSProperties}>
      {[current, incoming?.src].map((src, index) => {
        if (!src) return null
        const next = index === 1 ? incoming : null
        return (
          <Image
            key={src}
            ref={next ? incomingImage : undefined}
            src={src}
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            draggable={false}
            className="season-background-image"
            data-background-src={src}
            data-layer={next?.phase ?? "current"}
            onTransitionEnd={(event) => {
              if (next?.phase === "fading" && event.propertyName === "opacity") finish(next)
            }}
          />
        )
      })}
    </div>
  )
}

const SeasonBackground = memo(function SeasonBackground({ season, scene, onSceneError, onSceneVisible }: {
  season: Season
  scene?: Scene
  onSceneError: () => void
  onSceneVisible?: () => void
}) {
  return (
    <>
      <BackgroundLayers targetSrc={backgrounds[season].src} kind="season" />
      {scene && (
        <BackgroundLayers
          key={scene.attempt}
          targetSrc={scene.src}
          kind="scene"
          visible={scene.visible}
          onError={onSceneError}
          onVisible={onSceneVisible}
        />
      )}
    </>
  )
})

export default SeasonBackground
