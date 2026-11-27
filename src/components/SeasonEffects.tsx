"use client"

import { memo, useLayoutEffect, useState } from "react"
import type { CSSProperties } from "react"
import type { SolarTermCard } from "@/data/solarTermCards"

type Season = SolarTermCard["season"]

const FADE_MS = 500
const weather = {
  春季: { kind: "petals", count: 12, duration: 5, spread: 3, size: 9, sizeSpread: 6 },
  夏季: { kind: "rain", count: 32, duration: 0.7, spread: 0.4, size: 20, sizeSpread: 16 },
  秋季: { kind: "leaves", count: 10, duration: 6, spread: 3, size: 15, sizeSpread: 8 },
  冬季: { kind: "snow", count: 30, duration: 5, spread: 5, size: 3, sizeSpread: 1 },
} as const

const seasons = Object.keys(weather) as Season[]

const particles = Object.fromEntries(seasons.map((season) => {
  const { kind, count, duration, spread, size, sizeSpread } = weather[season]
  const styles = Array.from({ length: count }, (_, index) => {
    const cycle = duration + (index * 7 % 17) / 16 * spread
    const near = kind === "snow" && index % 4 >= 2
    const drift = (index % 2 === 0 ? 1 : -1) * (near ? 42 : 18 + index * 11 % 15)
    return {
      "--weather-x": `${3 + (index * 7 % count) / count * 37}%`,
      "--weather-size": `${size + (index * 5 % 7) / 6 * sizeSpread + (near ? 2 : 0)}px`,
      "--weather-duration": `${cycle}s`,
      "--weather-delay": `${-cycle * ((index * 11 % count + 0.5) / count)}s`,
      "--weather-drift": `${drift}px`,
      "--weather-opacity": kind === "snow" ? (near ? 0.98 : 0.65) : 0.9,
    } as CSSProperties
  })
  return [season, styles] as const
})) as Record<Season, CSSProperties[]>

function WeatherLayer({ season, visible }: { season: Season; visible: boolean }) {
  const [retained, setRetained] = useState(visible)

  // Keep the same particles mounted while fading out or reversing a fade.
  if (visible && !retained) setRetained(true)

  useLayoutEffect(() => {
    if (visible || !retained) return
    const timer = window.setTimeout(() => setRetained(false), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [retained, visible])

  if (!retained) return null

  const { kind } = weather[season]
  return (
    <div className={`season-weather season-weather--${kind}`} data-season={season} data-visible={visible}>
      {particles[season].map((style, index) => (
        <span className="season-particle" data-side={index % 2 === 0 ? "left" : "right"} style={style} key={index} />
      ))}
      {kind === "rain" && <>
        <span className="season-ripple" data-side="left" />
        <span className="season-ripple" data-side="right" />
      </>}
    </div>
  )
}

const SeasonEffects = memo(function SeasonEffects({ season, visible }: { season: Season; visible: boolean }) {
  return (
    <div className="season-effects" aria-hidden="true" style={{ "--weather-fade": `${FADE_MS}ms` } as CSSProperties}>
      {seasons.map((entry) => <WeatherLayer key={entry} season={entry} visible={visible && entry === season} />)}
    </div>
  )
})

export default SeasonEffects
