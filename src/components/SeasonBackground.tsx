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
type Incoming = { season: Season; phase: "loading" | "fading" }
type BackgroundState = { current: Season | null; incoming: Incoming | null; requested: Season }

const backgrounds: Record<Season, StaticImageData> = {
  春季: springBackground,
  夏季: summerBackground,
  秋季: autumnBackground,
  冬季: winterBackground,
}
const FADE_MS = 650
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

const SeasonBackground = memo(function SeasonBackground({ season }: { season: Season }) {
  const incomingImage = useRef<HTMLImageElement>(null)
  const requestNumber = useRef(0)
  const [background, setBackground] = useState<BackgroundState>({
    current: null,
    incoming: { season, phase: "loading" },
    requested: season,
  })
  const { current, incoming, requested } = background

  if (requested !== season) {
    setBackground({
      current,
      incoming: incoming?.phase === "fading" ? incoming : current === season ? null : { season, phase: "loading" },
      requested: season,
    })
  }

  const finish = useCallback((completed: Incoming) => {
    setBackground((state) => {
      if (state.incoming !== completed) return state
      return {
        current: completed.season,
        incoming: state.requested === completed.season ? null : { season: state.requested, phase: "loading" },
        requested: state.requested,
      }
    })
  }, [])

  useLayoutEffect(() => {
    const image = incomingImage.current
    if (incoming?.phase !== "loading" || !image?.decode) return

    const request = ++requestNumber.current
    const motion = window.matchMedia(REDUCED_MOTION)
    let frame: number | undefined
    void image.decode().then(() => {
      if (requestNumber.current !== request) return
      if (current === null || motion.matches) {
        finish(incoming)
        return
      }

      // Give the decoded layer a paint at zero opacity before starting the fade.
      frame = window.requestAnimationFrame(() => {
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
    }, () => {
      if (requestNumber.current !== request) return
      setBackground((state) => state.incoming === incoming ? { ...state, incoming: null } : state)
    })

    return () => {
      requestNumber.current += 1
      if (frame !== undefined) window.cancelAnimationFrame(frame)
    }
  }, [current, finish, incoming])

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

  return (
    <div className="season-background" aria-hidden="true" style={{ "--season-background-fade": `${FADE_MS}ms` } as CSSProperties}>
      {[current, incoming?.season].map((entry, index) => {
        if (!entry) return null
        const next = index === 1 ? incoming : null
        return (
          <Image
            key={entry}
            ref={next ? incomingImage : undefined}
            src={backgrounds[entry]}
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            draggable={false}
            className="season-background-image"
            data-season={entry}
            data-layer={next?.phase ?? "current"}
            onTransitionEnd={(event) => {
              if (next?.phase === "fading" && event.propertyName === "opacity") finish(next)
            }}
          />
        )
      })}
    </div>
  )
})

export default SeasonBackground
