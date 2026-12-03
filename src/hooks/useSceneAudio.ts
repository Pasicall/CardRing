"use client"

import { useCallback, useLayoutEffect, useRef, useState } from "react"

const VOLUME = 0.45
const LOOP = false

const controlLabels = {
  ready: "播放配乐",
  starting: "暂停配乐",
  playing: "暂停配乐",
  paused: "继续播放",
  ended: "重播",
  failed: "重试配乐",
}

type Status = keyof typeof controlLabels
type Track = { path: string; autoAttempted: boolean; playbackAttempt: number }

export function useSceneAudio() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const trackRef = useRef<Track | null>(null)
  const manuallyPaused = useRef(false)
  const [status, setStatus] = useState<Status>("ready")

  const release = useCallback((audio: HTMLAudioElement | null) => {
    if (!trackRef.current) return
    trackRef.current = null
    if (!audio) return
    audio.pause()
    audio.removeAttribute("src")
    audio.load()
  }, [])

  useLayoutEffect(() => {
    const audio = audioRef.current
    return () => release(audio)
  }, [release])

  const stop = useCallback(() => release(audioRef.current), [release])

  const prepare = useCallback((path: string) => {
    const audio = audioRef.current
    if (!audio) return
    release(audio)
    trackRef.current = { path, autoAttempted: false, playbackAttempt: 0 }
    setStatus("ready")
    audio.volume = VOLUME
    audio.loop = LOOP
    audio.src = path
  }, [release])

  const play = useCallback(async (fallback: Status = "ready") => {
    const audio = audioRef.current
    const track = trackRef.current
    if (!audio || !track) return
    track.autoAttempted = true
    const attempt = ++track.playbackAttempt
    const isCurrent = () => trackRef.current === track && track.playbackAttempt === attempt
    setStatus("starting")

    try {
      await audio.play()
      if (isCurrent()) setStatus("playing")
    } catch (error) {
      if (!isCurrent()) return
      const name = error instanceof DOMException ? error.name : undefined
      if (name === "NotAllowedError") {
        setStatus("ready")
      } else if (name === "AbortError") {
        setStatus(fallback)
      } else {
        setStatus("failed")
      }
    }
  }, [])

  const startAutomatically = useCallback(() => {
    const track = trackRef.current
    if (!track || track.autoAttempted) return
    track.autoAttempted = true
    if (!manuallyPaused.current && !audioRef.current?.error) void play()
  }, [play])

  function onControl() {
    const audio = audioRef.current
    const track = trackRef.current
    if (!audio || !track) return

    if (status === "playing" || status === "starting") {
      manuallyPaused.current = true
      track.playbackAttempt += 1
      audio.pause()
      setStatus("paused")
      return
    }

    manuallyPaused.current = false
    if (status === "failed") prepare(track.path)
    if (status === "ended") audio.currentTime = 0
    // Keep play() inside the click handler for browsers that require user activation.
    void play(status === "paused" || status === "ended" ? status : "ready")
  }

  function onEnded() {
    const track = trackRef.current
    if (!track || !audioRef.current?.ended) return
    track.playbackAttempt += 1
    setStatus("ended")
  }

  function onPause() {
    const audio = audioRef.current
    if (!trackRef.current || !audio?.paused || audio.ended) return
    setStatus((current) => current === "playing" ? "paused" : current)
  }

  function onError() {
    const track = trackRef.current
    if (!track || !audioRef.current?.error) return
    track.playbackAttempt += 1
    setStatus("failed")
  }

  return { audioRef, label: controlLabels[status], prepare, startAutomatically, stop, onControl, onEnded, onPause, onError }
}
