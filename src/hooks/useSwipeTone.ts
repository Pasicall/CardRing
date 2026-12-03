"use client"

import { useCallback, useLayoutEffect, useRef } from "react"

const NOTES = [261.63, 293.66, 329.63, 392, 440]
const ATTACK_SECONDS = 0.006
const FADE_SECONDS = 0.02
const MIN_INTERVAL_SECONDS = 0.11
const PEAK_GAIN = 0.05
const MIN_GAIN = 0.0001
const PARTIALS = [
  { multiplier: 1, gain: PEAK_GAIN, decay: 0.32 },
  { multiplier: 2, gain: PEAK_GAIN * 0.12, decay: 0.09 },
]

type Voice = { oscillator: OscillatorNode; endsAt: number }
type Tone = { output: GainNode; voices: Voice[] }
type Player = { context: AudioContext; tones: Set<Tone>; lastToneAt: number }

export function useSwipeTone(enabled: boolean) {
  const enabledRef = useRef(false)
  const playerRef = useRef<Player | null>(null)

  useLayoutEffect(() => {
    enabledRef.current = enabled
    return () => {
      enabledRef.current = false
      const player = playerRef.current
      playerRef.current = null
      if (player) {
        player.tones.clear()
        void player.context.close().catch(() => {})
      }
    }
  }, [enabled])

  const unlock = useCallback(() => {
    if (!enabledRef.current || !window.AudioContext) return
    try {
      const player = playerRef.current ??= {
        context: new AudioContext(), tones: new Set(), lastToneAt: -Infinity,
      }
      if (player.context.state !== "running") void player.context.resume().catch(() => {})
    } catch {
      // Audio is optional if the browser cannot initialize it.
    }
  }, [])

  const playTone = useCallback((cardIndex: number) => {
    const player = playerRef.current
    if (!player || player.context.state !== "running") return
    const { context, tones } = player
    const now = context.currentTime
    if (now - player.lastToneAt < MIN_INTERVAL_SECONDS) return
    player.lastToneAt = now

    const frequency = NOTES[cardIndex % NOTES.length]
    const attackEnd = now + ATTACK_SECONDS
    const output = context.createGain()
    output.connect(context.destination)
    let remainingVoices = PARTIALS.length

    const voices = PARTIALS.map(({ multiplier, gain, decay }) => {
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      const endsAt = attackEnd + decay

      oscillator.type = "sine"
      oscillator.frequency.value = frequency * multiplier
      envelope.gain.setValueAtTime(0, now)
      envelope.gain.linearRampToValueAtTime(gain, attackEnd)
      envelope.gain.exponentialRampToValueAtTime(MIN_GAIN, endsAt)
      oscillator.connect(envelope).connect(output)
      oscillator.onended = () => {
        oscillator.disconnect()
        envelope.disconnect()
        remainingVoices -= 1
        if (remainingVoices === 0) {
          output.disconnect()
          tones.delete(tone)
        }
      }
      oscillator.start(now)
      oscillator.stop(endsAt)
      return { oscillator, endsAt }
    })

    const tone = { output, voices }
    tones.add(tone)
  }, [])

  const stop = useCallback(() => {
    const player = playerRef.current
    if (!player) return
    const now = player.context.currentTime
    const fadeEnd = now + FADE_SECONDS

    for (const { output, voices } of player.tones) {
      output.gain.setValueAtTime(1, now)
      output.gain.linearRampToValueAtTime(0, fadeEnd)
      for (const { oscillator, endsAt } of voices) {
        if (endsAt > fadeEnd) oscillator.stop(fadeEnd)
      }
    }
    player.tones.clear()
  }, [])

  return { unlock, playTone, stop }
}
