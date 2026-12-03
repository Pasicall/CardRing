import { act, fireEvent, render, screen } from "@testing-library/react"
import HomePage from "@/app/page"
import CardsPage from "@/app/cards/page"
import AboutPage from "@/app/about/page"
import CardGallery from "@/components/CardGallery"
import { CARDS } from "@/data/solarTermCards"
import * as handSwipe from "@/hooks/useHandSwipe"
import type { SwipeDirection, SwipeGuide } from "@/lib/handSwipe"
import { INITIAL_PINCH } from "@/lib/pinch"
import type { PinchControls, PinchFeedback } from "@/lib/pinch"

jest.mock("@/hooks/useHandSwipe", () => ({
  ...jest.requireActual("@/hooks/useHandSwipe"),
  useHandSwipe: jest.fn(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe),
}))

jest.mock("next/navigation", () => ({
  redirect: jest.fn(() => { throw new Error("NEXT_REDIRECT") }),
}))

import { redirect } from "next/navigation"

const reducedMotionQuery = "(prefers-reduced-motion: reduce)"
const desktopIntroQuery = "(min-width: 768px) and (any-pointer: fine)"
const readingMs = 900
let reducedMotion: boolean
let desktopIntro: boolean
let playAudio: jest.SpyInstance<Promise<void>, []>
let pauseAudio: jest.SpyInstance<void, []>
let loadAudio: jest.SpyInstance<void, []>

beforeEach(() => {
  jest.clearAllMocks()
  playAudio = jest.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => new Promise(() => {}))
  pauseAudio = jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {})
  loadAudio = jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {})
  reducedMotion = true
  desktopIntro = false
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn((query: string) => ({
      matches: (query === reducedMotionQuery && reducedMotion) || (query === desktopIntroQuery && desktopIntro),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  })
})

afterEach(() => jest.restoreAllMocks())

function setupGallery() {
  render(<HomePage />)
  const start = screen.queryByRole("button", { name: "开始" })
  if (start) fireEvent.click(start)
  return {
    viewport: screen.getByRole("region", { name: "二十四节气卡片画廊" }),
    previous: screen.getByRole("button", { name: /上一张/ }),
    next: screen.getByRole("button", { name: /下一张/ }),
    confirm: screen.getByRole("button", { name: "翻开这张牌" }),
  }
}

function expectCardAsset(image: Element | null, path: string) {
  expect(image).toHaveAttribute("src", expect.stringContaining(encodeURIComponent(path)))
}

const revealLayer = () => document.querySelector(".gallery-reveal-layer")
const revealFace = () => document.querySelector<HTMLImageElement>(".gallery-reveal-face img")
const loadFace = () => act(async () => { fireEvent.load(revealFace()!) })

describe("首页卡片画廊", () => {
  test("固定中央带指引随掌心左右变化，丢手后隐藏圆点", () => {
    let palmX: number | null = 0.27
    let guide: SwipeGuide = "centering"
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation(() => ({
      videoRef: { current: null }, palmX, status: "running", guide, error: null, pinch: INITIAL_PINCH,
      start: jest.fn(), stop: jest.fn(),
    }))
    try {
      const { next } = setupGallery()
      expect(screen.getByText("向右移到中间")).toBeVisible()
      expect(document.querySelector(".gesture-palm-dot")).toHaveStyle({ left: "27%" })
      palmX = 0.73
      fireEvent.click(next)
      expect(screen.getByText("向左移到中间")).toBeVisible()
      palmX = 0.5
      guide = "settling"
      fireEvent.click(next)
      expect(document.querySelector(".gesture-palm-dot")).toHaveAttribute("data-centered", "true")
      expect(screen.getByText("手已居中，请稍停一下")).toBeVisible()
      palmX = null
      guide = "searching"
      fireEvent.click(next)
      expect(document.querySelector(".gesture-palm-dot")).not.toBeInTheDocument()
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
    }
  })
  test("开场和收牌都显示节气正面，退场后由牌环展示季节牌背", () => {
    jest.useFakeTimers()
    reducedMotion = false
    try {
      const { container } = render(<HomePage />)
      const images = container.querySelectorAll(".intro-card img")
      expect(images).toHaveLength(24)
      expect(screen.getByText("二十四节气 · 四季漫游")).toBeVisible()
      for (const [index, image] of Array.from(images).entries()) {
        expectCardAsset(image, CARDS[index].imagePath)
      }

      fireEvent.click(screen.getByRole("button", { name: "开始" }))
      act(() => jest.advanceTimersToNextFrame())
      for (const [index, image] of Array.from(container.querySelectorAll(".intro-card img")).entries()) {
        expectCardAsset(image, CARDS[index].imagePath)
      }

      act(() => jest.runOnlyPendingTimers())
      expect(container.querySelector(".intro")).not.toBeInTheDocument()
      expect(screen.getByRole("status")).toHaveTextContent(/^1 \/ 24$/)
      expectCardAsset(container.querySelector(".card-ring-thumbnail[aria-current] img"), CARDS[0].backImagePath)
    } finally {
      jest.useRealTimers()
    }
  })

  test.each([true, false])("桌面开场锁定输入，并在退场后把焦点交给牌环（支持遮罩 %s）", (supportsMask) => {
    jest.useFakeTimers()
    reducedMotion = false
    desktopIntro = true
    const originalCSS = Object.getOwnPropertyDescriptor(window, "CSS")
    Object.defineProperty(window, "CSS", {
      configurable: true,
      value: { registerProperty: jest.fn(), supports: () => supportsMask },
    })
    try {
      const { container } = render(<HomePage />)
      const start = screen.getByRole("button", { name: "开始" })
      fireEvent.click(start)
      fireEvent.click(start)
      const intro = container.querySelector(".intro")!
      const gallery = container.querySelector(".card-gallery")
      const animation = supportsMask ? "intro-blinds" : "intro-short-fade"
      expect(intro).toHaveAttribute("data-desktop-exit", animation)
      expect(intro).toHaveAttribute("inert")
      expect(gallery).toHaveAttribute("inert")
      expect(container.querySelectorAll(".card-gallery")).toHaveLength(1)

      const animationEnd = (target: Element, animationName: string) => {
        fireEvent(target, Object.assign(new Event("animationend", { bubbles: true }), { animationName }))
      }
      animationEnd(start, animation)
      animationEnd(intro, "intro-drop")
      expect(intro).toBeInTheDocument()
      if (supportsMask) animationEnd(intro, animation)
      else act(() => jest.runOnlyPendingTimers())

      expect(intro).not.toBeInTheDocument()
      expect(container.querySelector(".card-gallery")).toBe(gallery)
      expect(gallery).not.toHaveAttribute("inert")
      expect(screen.getByRole("region", { name: "二十四节气卡片画廊" })).toHaveFocus()
    } finally {
      if (originalCSS) Object.defineProperty(window, "CSS", originalCSS)
      else Reflect.deleteProperty(window, "CSS")
      jest.useRealTimers()
    }
  })

  test("桌面初始显示 13 张牌背和序号，首尾可循环", () => {
    const { viewport, previous, next } = setupGallery()
    const front = screen.getByRole("button", { name: "翻开第 1 张" })
    expect(front).toHaveAttribute("aria-current", "true")
    const thumbnails = viewport.querySelectorAll(".card-ring-thumbnail")
    expect(thumbnails).toHaveLength(13)
    expect(screen.getByRole("button", { name: "将第 7 张移到前方" })).toBeDisabled()
    for (const [offset, thumbnail] of Array.from(thumbnails).entries()) {
      const card = CARDS.at(offset - 6)!
      expectCardAsset(thumbnail.querySelector("img"), card.backImagePath)
    }
    expect(viewport).not.toHaveTextContent(/立春|掀帘见青/)
    expect(screen.getByRole("status")).toHaveTextContent(/^1 \/ 24$/)
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()

    fireEvent.click(previous)
    expect(screen.getByRole("status")).toHaveTextContent("24 / 24")
    fireEvent.click(next)
    expect(screen.getByRole("status")).toHaveTextContent("1 / 24")
  })

  test("宣纸底栏标出节气和中文序号，为读屏提供完整的位置", () => {
    desktopIntro = true
    const { viewport, next } = setupGallery()
    const slider = screen.getByRole("slider", { name: "跳转到牌组位置" })
    const status = screen.getByRole("status")
    expect(document.querySelectorAll(".gallery-deck-mark")).toHaveLength(24)
    expect(document.querySelector(".gallery-deck-marks")).toHaveAttribute("aria-hidden", "true")
    expect(Array.from(document.querySelectorAll(".gallery-deck-season"), (label) => label.textContent))
      .toEqual(["春", "夏", "秋", "冬"])

    fireEvent.change(slider, { target: { value: "18" } })
    expect(slider).toHaveAttribute("aria-valuetext", "霜降，第十八张，共二十四张")
    expect(status.querySelector(".sr-only")).toHaveTextContent("霜降，第十八张，共二十四张")
    expect(status.querySelector(".gallery-position-label")).toHaveTextContent("霜降 · 十八 / 廿四")
    expect(viewport.closest("main")).toHaveStyle({ "--season-accent": "#C9A04A" })

    fireEvent.change(slider, { target: { value: "24" } })
    expect(slider).toHaveAttribute("aria-valuetext", "大寒，第二十四张，共二十四张")
    expect(status.querySelector(".gallery-position-label")).toHaveTextContent("大寒 · 廿四 / 廿四")
    fireEvent.click(next)
    expect(status.querySelector(".gallery-position-label")).toHaveTextContent("立春 · 一 / 廿四")
    expect(viewport.closest("main")).toHaveStyle({ "--season-accent": "#819965" })
  })

  test("点击侧牌先选中，再点击前方牌查看大图", () => {
    const { viewport } = setupGallery()
    fireEvent.click(screen.getByRole("button", { name: "将第 2 张移到前方" }))
    expect(viewport).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent(/^2 \/ 24$/)
    expect(screen.queryByRole("img", { name: "雨水 · 桥头借伞" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "翻开第 2 张" }))
    expectCardAsset(revealFace(), CARDS[1].imagePath)
    expect(revealFace()).toHaveAttribute("alt", "雨水 · 桥头借伞")
    expect(screen.queryByRole("slider")).not.toBeInTheDocument()
    expect(document.querySelector(".gallery-footer")).toHaveAttribute("inert")
    expect(viewport).toHaveFocus()
  })

  test("使用键盘确认和取消，牌环保留原选中牌并恢复键盘选牌", () => {
    const { viewport, confirm } = setupGallery()
    const lastCard = CARDS.at(-1)!
    fireEvent.keyDown(viewport, { key: "End" })
    expect(screen.getByRole("status")).toHaveTextContent(/^24 \/ 24$/)
    fireEvent.keyDown(viewport, { key: "Enter" })
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    expectCardAsset(revealFace(), lastCard.imagePath)
    fireEvent.keyDown(viewport, { key: "Escape" })
    expect(screen.getByRole("status")).toHaveTextContent(/^24 \/ 24$/)
    const front = screen.getByRole("button", { name: "翻开第 24 张" })
    expect(front).toHaveAttribute("aria-current", "true")
    expectCardAsset(front.querySelector("img"), lastCard.backImagePath)
    expect(confirm).toHaveFocus()
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    expect(screen.getByRole("status")).toHaveTextContent(/^1 \/ 24$/)
  })

  test.each([[6, 7], [12, 13], [18, 19], [24, 1]])("第 %i 张与第 %i 张使用各自的季节牌背和正面", (from, to) => {
    const { viewport, confirm } = setupGallery()
    const slider = screen.getByRole("slider")
    const before = CARDS[from - 1]
    const after = CARDS[to - 1]
    fireEvent.change(slider, { target: { value: String(from) } })
    expectCardAsset(screen.getByRole("button", { name: `翻开第 ${from} 张` }).querySelector("img"), before.backImagePath)
    expectCardAsset(screen.getByRole("button", { name: `将第 ${to} 张移到前方` }).querySelector("img"), after.backImagePath)

    fireEvent.click(confirm)
    expectCardAsset(revealFace(), before.imagePath)
    fireEvent.keyDown(viewport, { key: "Escape" })
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    expect(screen.getByRole("status")).toHaveTextContent(`${to} / 24`)
    fireEvent.click(confirm)
    expectCardAsset(revealFace(), after.imagePath)
  })

  test("牌环动画中的按钮、键盘和挥手从最近的目标继续，揭牌后锁定选牌", () => {
    jest.useFakeTimers()
    reducedMotion = false
    let swipe!: (direction: SwipeDirection) => void
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation((callback) => {
      swipe = callback
      return {
        videoRef: { current: null }, palmX: null, status: "running", guide: "ready", error: null,
        pinch: INITIAL_PINCH,
        start: jest.fn(), stop: jest.fn(),
      }
    })
    try {
      const { viewport, next, confirm } = setupGallery()
      fireEvent.click(next)
      fireEvent.keyDown(viewport, { key: "ArrowRight" })
      act(() => swipe("left"))
      expect(screen.getByRole("status")).toHaveTextContent("1 / 24")
      act(() => jest.advanceTimersByTime(300))
      expect(screen.getByRole("status")).toHaveTextContent("4 / 24")
      fireEvent.click(confirm)
      act(() => swipe("right"))
      expectCardAsset(revealFace(), CARDS[3].imagePath)
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
      jest.useRealTimers()
    }
  })

  test("默认单次翻页，手势模式在牌环和大图之间保持独立选择", () => {
    const mock = jest.mocked(handSwipe.useHandSwipe).mockReturnValue({
      videoRef: { current: null }, palmX: null, status: "running", guide: "ready", error: null,
      pinch: INITIAL_PINCH,
      start: jest.fn(), stop: jest.fn(),
    })
    try {
      const { confirm, viewport } = setupGallery()
      const video = document.querySelector(".gesture-video")
      fireEvent.click(screen.getByRole("button", { name: "手势设置" }))
      const single = screen.getByRole("radio", { name: "单次翻页" })
      const repeat = screen.getByRole("radio", { name: "停留连翻" })
      expect(single).toBeChecked()
      expect(repeat).not.toBeChecked()
      fireEvent.click(repeat)
      expect(repeat).toBeChecked()
      expect(mock).toHaveBeenLastCalledWith(expect.any(Function), "repeat", expect.any(Object))
      fireEvent.click(confirm)
      expect(document.querySelector(".gallery-gesture-panel")).toHaveAttribute("hidden")
      expect(document.querySelector(".gesture-video")).toBe(video)
      fireEvent.keyDown(viewport, { key: "Escape" })
      fireEvent.click(screen.getByRole("button", { name: "手势设置" }))
      expect(repeat).toBeChecked()
      fireEvent.keyDown(repeat, { key: "ArrowLeft" })
      expect(screen.getByRole("status")).toHaveTextContent("1 / 24")
      fireEvent.click(single)
      expect(mock).toHaveBeenLastCalledWith(expect.any(Function), "single", expect.any(Object))
      fireEvent.keyDown(viewport, { key: "ArrowRight" })
      expect(screen.getByRole("status")).toHaveTextContent("2 / 24")
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
    }
  })

  test("连续的识别事件在牌环生效，揭牌后暂停连翻", () => {
    let swipe!: (direction: SwipeDirection) => void
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation((callback) => {
      swipe = callback
      return {
        videoRef: { current: null }, palmX: null, status: "running", guide: "repeating-left", error: null,
        pinch: INITIAL_PINCH,
        start: jest.fn(), stop: jest.fn(),
      }
    })
    try {
      const { confirm, viewport } = setupGallery()
      const petals = document.querySelector('.season-weather[data-visible="true"] .season-particle')
      expect(petals).toBeInTheDocument()
      fireEvent.click(screen.getByRole("button", { name: "手势设置" }))
      fireEvent.click(screen.getByRole("radio", { name: "停留连翻" }))
      expect(screen.getByText("正在连续看下一张，手移回中间即可停止")).toBeVisible()
      act(() => { swipe("left"); swipe("left") })
      expect(screen.getByRole("status")).toHaveTextContent(/^3 \/ 24$/)
      expect(document.querySelector('.season-weather[data-visible="true"] .season-particle')).toBe(petals)
      const front = screen.getByRole("button", { name: "翻开第 3 张" })
      expectCardAsset(front.querySelector("img"), CARDS[2].backImagePath)
      fireEvent.click(confirm)
      const face = revealFace()
      act(() => { swipe("left"); swipe("left"); swipe("right") })
      expect(revealFace()).toBe(face)
      expectCardAsset(face, CARDS[2].imagePath)
      fireEvent.keyDown(viewport, { key: "Escape" })
      expect(screen.getByRole("status")).toHaveTextContent("3 / 24")
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
    }
  })

  test("拖动进度轨期间暂停捏合和挥手，松开后可翻开新选中的牌", () => {
    let controls!: PinchControls
    let swipe!: (direction: SwipeDirection) => void
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation((callback, _mode, options) => {
      controls = options!
      swipe = callback
      return {
        videoRef: { current: null }, palmX: null, status: "running", guide: "ready", error: null,
        pinch: INITIAL_PINCH,
        start: jest.fn(), stop: jest.fn(),
      }
    })
    try {
      setupGallery()
      const slider = screen.getByRole("slider")
      const down = new Event("pointerdown", { bubbles: true })
      Object.assign(down, { isPrimary: true, button: 0, pointerId: 1 })
      fireEvent(slider, down)
      fireEvent.change(slider, { target: { value: "14" } })
      const { target, settled } = controls.getContext()
      expect(settled).toBe(false)
      act(() => { controls.onConfirm(target); swipe("left") })
      expect(screen.getByRole("button", { name: "翻开第 14 张" })).toBeVisible()

      const up = new Event("pointerup", { bubbles: true })
      Object.assign(up, { pointerId: 1 })
      fireEvent(window, up)
      expect(controls.getContext().settled).toBe(true)
      act(() => controls.onConfirm(target))
      const card = CARDS[13]
      expectCardAsset(revealFace(), card.imagePath)
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
    }
  })

  test("捏合只点亮前方牌背，场景阶段的返回按钮显示同样进度", async () => {
    jest.useFakeTimers()
    let controls!: PinchControls
    let feedback: PinchFeedback = INITIAL_PINCH
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation((_callback, _mode, options) => {
      controls = options!
      return {
        videoRef: { current: null }, palmX: null, status: "running", guide: "ready", error: null, pinch: feedback,
        start: jest.fn(), stop: jest.fn(),
      }
    })
    try {
      const rendered = render(<HomePage />)
      const original = controls.getContext().target
      feedback = { phase: "holding", progress: 0.5, target: original }
      rendered.rerender(<HomePage />)
      const active = document.querySelectorAll(".card-ring-thumbnail[data-pinch-active='true']")
      expect(active).toHaveLength(1)
      expect(active[0]).toHaveAttribute("aria-current", "true")
      expect(active[0].querySelector("rect")).toHaveAttribute("stroke-dashoffset", "0.5")
      expect(screen.getByText("保持轻捏，正在翻开这张牌")).toBeVisible()
      fireEvent.click(screen.getByRole("button", { name: /下一张/ }))
      act(() => controls.onConfirm(original))
      expect(revealFace()).not.toBeInTheDocument()
      act(() => controls.onConfirm(controls.getContext().target))
      expectCardAsset(revealFace(), CARDS[1].imagePath)
      expect(document.querySelector("audio")).toHaveAttribute("src", CARDS[1].musicPath)
      expect(document.querySelector('[data-background-kind="scene"] img'))
        .toHaveAttribute("data-background-src", CARDS[1].detailBackgroundPath)
      expect(controls.getContext().settled).toBe(false)
      await loadFace()
      act(() => jest.advanceTimersByTime(readingMs))
      feedback = { phase: "holding", progress: 0.7, target: controls.getContext().target }
      rendered.rerender(<HomePage />)
      expect(screen.getByRole("button", { name: "返回牌环" })).toHaveAttribute("data-pinch-active", "true")
      act(() => controls.onConfirm(controls.getContext().target))
      expect(document.querySelector("audio")).not.toHaveAttribute("src")
      expect(screen.getByRole("button", { name: "翻开第 2 张" })).toHaveAttribute("aria-current", "true")
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
      jest.useRealTimers()
    }
  })

  test("动画、滚轮和按住鼠标时禁止确认，输入后回到同一张也会拒绝旧确认", () => {
    jest.useFakeTimers()
    reducedMotion = false
    let controls!: PinchControls
    const mock = jest.mocked(handSwipe.useHandSwipe).mockImplementation((_callback, _mode, options) => {
      controls = options!
      return {
        videoRef: { current: null }, palmX: null, status: "running", guide: "ready", error: null, pinch: INITIAL_PINCH,
        start: jest.fn(), stop: jest.fn(),
      }
    })
    try {
      const { next, previous } = setupGallery()
      const original = controls.getContext().target
      fireEvent.click(next)
      expect(controls.getContext().settled).toBe(false)
      act(() => controls.onConfirm(original))
      expect(screen.getByRole("button", { name: "翻开这张牌" })).toBeVisible()
      fireEvent.click(previous)
      expect(controls.getContext().target.slot).toBe(original.slot)
      act(() => controls.onConfirm(original))
      expect(screen.getByRole("button", { name: "翻开这张牌" })).toBeVisible()
      const ring = document.querySelector(".card-ring")!
      const down = new Event("pointerdown", { bubbles: true })
      Object.assign(down, { isPrimary: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 })
      fireEvent(ring, down)
      expect(controls.getContext().settled).toBe(false)
      const up = new Event("pointerup", { bubbles: true })
      Object.assign(up, { pointerId: 1 })
      fireEvent(ring, up)
      expect(controls.getContext().settled).toBe(true)
      fireEvent.wheel(ring, { deltaX: 45, deltaY: 0 })
      expect(controls.getContext().settled).toBe(false)
      act(() => jest.advanceTimersByTime(500))
      expect(controls.getContext().settled).toBe(true)
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
      jest.useRealTimers()
    }
  })
})

describe("桌面牌环的四季动效", () => {
  const activeWeather = () => document.querySelector('.season-weather[data-visible="true"]')
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms))
  const select = (position: number) => fireEvent.change(screen.getByRole("slider"), { target: { value: String(position) } })

  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  test.each([[6, 7], [12, 13], [18, 19], [24, 1]])("第 %i 张转到第 %i 张时，跨季停稳后交叉淡入淡出", (from, to) => {
    const { viewport } = setupGallery()
    select(from)
    advance(700)
    const outgoing = activeWeather()
    expect(outgoing).toHaveAttribute("data-season", CARDS[from - 1].season)

    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    advance(199)
    expect(activeWeather()).toBe(outgoing)
    advance(1)
    expect(activeWeather()).toHaveAttribute("data-season", CARDS[to - 1].season)
    expect(outgoing).toHaveAttribute("data-visible", "false")
    advance(499)
    expect(outgoing).toBeInTheDocument()
    advance(1)
    expect(outgoing).not.toBeInTheDocument()
  })

  test("快速跨季后仅确认最终季节，之后同季翻牌保留粒子", () => {
    const { viewport } = setupGallery()
    select(7)
    advance(150)
    select(6)
    advance(150)
    expect(activeWeather()).toHaveAttribute("data-season", "春季")
    expect(viewport.querySelector('[data-season="夏季"]')).not.toBeInTheDocument()

    select(7)
    advance(200)
    const rain = activeWeather()?.querySelector(".season-particle")
    expect(rain).toBeInTheDocument()
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    advance(700)
    expect(activeWeather()?.querySelector(".season-particle")).toBe(rain)
    expect(screen.getByRole("status")).toHaveTextContent("8 / 24")
  })

  test("进度条和牌环松手后才开始计时", () => {
    const { viewport } = setupGallery()
    const slider = screen.getByRole("slider")
    const ring = viewport.querySelector<HTMLDivElement>(".card-ring")!
    ring.setPointerCapture = jest.fn()
    const pointer = (type: string, clientX = 100) => Object.assign(new Event(type, { bubbles: true }), {
      isPrimary: true, button: 0, pointerId: 1, clientX, clientY: 100,
    })

    fireEvent(slider, pointer("pointerdown"))
    select(7)
    advance(500)
    expect(activeWeather()).toHaveAttribute("data-season", "春季")
    fireEvent(window, pointer("pointerup"))
    advance(150)
    fireEvent(ring, pointer("pointerdown"))
    advance(500)
    expect(activeWeather()).toHaveAttribute("data-season", "春季")
    fireEvent(ring, pointer("pointerup"))
    advance(200)
    expect(activeWeather()).toHaveAttribute("data-season", "夏季")

    const rain = activeWeather()?.querySelector(".season-particle")
    fireEvent(ring, pointer("pointerdown", 190))
    fireEvent(ring, pointer("pointermove", 100))
    fireEvent(ring, pointer("pointerup", 100))
    advance(700)
    expect(screen.getByRole("status")).toHaveTextContent("8 / 24")
    expect(activeWeather()?.querySelector(".season-particle")).toBe(rain)
  })

  test("横向滚轮吸附完成后再等待 200 毫秒", () => {
    reducedMotion = false
    const { viewport } = setupGallery()
    select(6)
    fireEvent.wheel(viewport.querySelector(".card-ring")!, { deltaX: 108, deltaY: 0 })
    advance(500)
    expect(screen.getByRole("status")).toHaveTextContent("7 / 24")
    expect(activeWeather()).toHaveAttribute("data-season", "春季")
    advance(150)
    expect(activeWeather()).toHaveAttribute("data-season", "夏季")
  })

  test("快速取消揭牌会恢复粒子，跨季停稳前揭牌则在返回后恢复选中牌的季节", () => {
    const { confirm, viewport } = setupGallery()
    select(7)
    advance(700)
    const rain = activeWeather()
    fireEvent.click(confirm)
    expect(activeWeather()).toBeNull()
    expect(rain).toHaveAttribute("data-visible", "false")
    advance(150)
    fireEvent.keyDown(viewport, { key: "Escape" })
    advance(500)
    expect(activeWeather()).toBe(rain)

    select(13)
    fireEvent.click(confirm)
    fireEvent.keyDown(viewport, { key: "Escape" })
    expect(activeWeather()).toHaveAttribute("data-season", "秋季")
    advance(500)
    expect(rain).not.toBeInTheDocument()
    expect(activeWeather()).toHaveAttribute("data-season", "秋季")
  })
})

describe("揭牌动效与节气场景", () => {
  const originalDecode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "decode")
  const originalFetch = Object.getOwnPropertyDescriptor(window, "fetch")
  let decodes: { resolve: () => void; reject: () => void }[]
  const season = () => document.querySelector('[data-background-kind="season"] [data-layer="current"]')
  const scene = () => document.querySelector('[data-background-kind="scene"] img')
  const audio = () => document.querySelector("audio")!
  const motionEnd = () => fireEvent.animationEnd(document.querySelector(".gallery-reveal-card")!)
  const select = (position: number) => fireEvent.change(screen.getByRole("slider"), { target: { value: String(position) } })
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms))
  const resolve = (index: number) => act(async () => decodes[index].resolve())
  const finishFade = () => { advance(40); advance(700) }
  const poem = () => document.querySelector(".scene-poem")
  const poemResponse = (text: string) => ({ ok: true, text: async () => text })
  const mockFetch = () => {
    const fetch = jest.fn<Promise<Pick<Response, "ok" | "text">>, [string, RequestInit]>()
    Object.defineProperty(window, "fetch", { configurable: true, value: fetch })
    return fetch
  }

  beforeEach(() => {
    jest.useFakeTimers()
    decodes = []
    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      value(this: HTMLImageElement) {
        if (!this.dataset.backgroundSrc) return Promise.resolve()
        return new Promise<void>((resolve, reject) => decodes.push({ resolve, reject }))
      },
    })
  })

  afterEach(() => {
    if (originalDecode) Object.defineProperty(HTMLImageElement.prototype, "decode", originalDecode)
    else Reflect.deleteProperty(HTMLImageElement.prototype, "decode")
    if (originalFetch) Object.defineProperty(window, "fetch", originalFetch)
    else Reflect.deleteProperty(window, "fetch")
    jest.useRealTimers()
  })

  test("提前解码的立夏横图要等同一张竖卡停留并消散后才淡入，返回后可揭开小满", async () => {
    reducedMotion = false
    const { confirm } = setupGallery()
    await resolve(0)
    expect(season()).toHaveAttribute("data-background-src", "/assets/background/1_spring_background.png")
    select(7)
    expect(audio()).not.toHaveAttribute("src")
    advance(200)
    await resolve(1)
    finishFade()
    const summer = season()
    expect(summer).toHaveAttribute("data-background-src", "/assets/background/2_summer_background.png")

    fireEvent.click(confirm)
    expect(audio()).toHaveAttribute("src", CARDS[6].musicPath)
    const summerScene = scene()
    const face = revealFace()
    expect(summerScene).toHaveAttribute("data-background-src", CARDS[6].detailBackgroundPath)
    expectCardAsset(face, CARDS[6].imagePath)
    await resolve(2)
    expect(summerScene).toHaveAttribute("data-layer", "ready")
    await loadFace()
    advance(1000)
    expect(revealLayer()).toHaveAttribute("data-phase", "expanding")
    expect(season()).toBe(summer)

    motionEnd()
    expect(revealLayer()).toHaveAttribute("data-phase", "holding")
    expect(playAudio).not.toHaveBeenCalled()
    advance(readingMs - 1)
    expect(revealLayer()).toHaveAttribute("data-phase", "holding")
    expect(revealFace()).toBe(face)
    advance(1)
    expect(revealLayer()).toHaveAttribute("data-phase", "dissolving")
    expect(revealFace()).toBe(face)
    advance(1000)
    expect(summerScene).toHaveAttribute("data-layer", "ready")
    expect(season()).toBe(summer)
    expect(playAudio).not.toHaveBeenCalled()

    motionEnd()
    expect(revealLayer()).not.toBeInTheDocument()
    advance(40)
    expect(scene()).toBe(summerScene)
    expect(scene()).toHaveAttribute("data-layer", "fading")
    expect(playAudio).not.toHaveBeenCalled()
    advance(700)
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(playAudio).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    expect(pauseAudio).toHaveBeenCalledTimes(1)
    expect(loadAudio).toHaveBeenCalledTimes(1)
    expect(audio()).not.toHaveAttribute("src")
    expect(scene()).not.toBeInTheDocument()
    expect(season()).toBe(summer)
    expect(confirm).toHaveFocus()
    select(8)
    fireEvent.click(confirm)
    expect(audio()).toHaveAttribute("src", CARDS[7].musicPath)
    expectCardAsset(revealFace(), CARDS[7].imagePath)
    expect(scene()).toHaveAttribute("data-background-src", CARDS[7].detailBackgroundPath)
    await loadFace()
    motionEnd()
    advance(readingMs)
    await resolve(3)
    motionEnd()
    finishFade()
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(playAudio).toHaveBeenCalledTimes(2)
  })

  test("慢网下竖卡按时退出，季节背景保留到横图解码后", async () => {
    reducedMotion = false
    const { confirm } = setupGallery()
    await resolve(0)
    const spring = season()
    fireEvent.click(confirm)
    await loadFace()
    motionEnd()
    advance(readingMs)
    motionEnd()
    expect(revealFace()).not.toBeInTheDocument()
    expect(scene()).toHaveAttribute("data-layer", "loading")
    expect(season()).toBe(spring)
    expect(screen.getByRole("button", { name: "返回牌环" })).toHaveFocus()

    await resolve(1)
    finishFade()
    expect(scene()).toHaveAttribute("data-layer", "current")
  })

  test("场景解码失败时保留季节背景，卡面退出后可以重试或返回", async () => {
    const { confirm } = setupGallery()
    await resolve(0)
    const spring = season()
    fireEvent.click(confirm)
    await act(async () => decodes[1].reject())
    expect(audio()).not.toHaveAttribute("src")
    expect(playAudio).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "重试" })).not.toBeInTheDocument()
    await loadFace()
    advance(readingMs)
    expect(season()).toBe(spring)
    expect(scene()).not.toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("场景加载失败")
    fireEvent.click(screen.getByRole("button", { name: "重试" }))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(scene()).toHaveAttribute("data-layer", "loading")
    expect(audio()).toHaveAttribute("src", CARDS[0].musicPath)
    expect(playAudio).not.toHaveBeenCalled()
    await resolve(2)
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(playAudio).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    expect(season()).toBe(spring)
  })

  test("减少动态效果时 Enter 直接进入阅读，停满阅读时长再直接显示场景", async () => {
    const { viewport } = setupGallery()
    await resolve(0)
    fireEvent.keyDown(viewport, { key: "Enter" })
    await resolve(1)
    await loadFace()
    expect(revealLayer()).toHaveAttribute("data-phase", "holding")
    advance(readingMs - 1)
    expect(scene()).toHaveAttribute("data-layer", "ready")
    expect(revealFace()).toBeVisible()
    await act(async () => { jest.advanceTimersByTime(1) })
    expect(revealFace()).not.toBeInTheDocument()
    expect(scene()).toHaveAttribute("data-layer", "current")
  })

  test("桌面在揭牌时读取诗文，横图完全淡入后按源文件行序显示", async () => {
    desktopIntro = true
    reducedMotion = false
    const fetch = mockFetch().mockResolvedValue(poemResponse("\uFEFF立春\r\n\r\n律回岁晚冰霜少，\r春到人间草木知。\n宋·张栻《立春偶成》"))
    render(<CardGallery />)
    await resolve(0)
    fireEvent.click(screen.getByRole("button", { name: "翻开这张牌" }))
    expect(fetch).toHaveBeenCalledWith(CARDS[0].poemPath, { signal: expect.any(AbortSignal) })
    await resolve(1)
    expect(poem()).not.toBeInTheDocument()

    await loadFace()
    motionEnd()
    advance(readingMs)
    motionEnd()
    advance(40)
    expect(scene()).toHaveAttribute("data-layer", "fading")
    expect(poem()).not.toBeInTheDocument()
    advance(700)

    expect(poem()).toHaveAttribute("data-card-id", CARDS[0].id)
    const lines = Array.from(poem()!.children)
    expect(lines.map((line) => line.textContent)).toEqual([
      "立春", "律回岁晚冰霜少，", "春到人间草木知。", "宋·张栻《立春偶成》",
    ])
    expect(lines.map((line) => (line as HTMLElement).style.getPropertyValue("--line-index")))
      .toEqual(["0", "1", "2", "3"])
    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    expect(poem()).not.toBeInTheDocument()
  })

  test("返回时中止慢请求，重试横图成功后才显示新卡的诗文", async () => {
    desktopIntro = true
    let completeOldPoem!: (response: ReturnType<typeof poemResponse>) => void
    const oldPoem = new Promise<ReturnType<typeof poemResponse>>((resolve) => { completeOldPoem = resolve })
    const fetch = mockFetch().mockReturnValueOnce(oldPoem)
      .mockResolvedValueOnce(poemResponse("雨水\n好雨知时节。\n唐·杜甫《春夜喜雨》"))
    render(<CardGallery />)
    await resolve(0)
    const confirm = screen.getByRole("button", { name: "翻开这张牌" })
    fireEvent.click(confirm)
    await resolve(1)
    await loadFace()
    await act(async () => { jest.advanceTimersByTime(readingMs) })
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(poem()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)

    select(2)
    fireEvent.click(confirm)
    await act(async () => {
      decodes[2].reject()
      completeOldPoem(poemResponse("立春\n律回岁晚冰霜少。\n宋·张栻《立春偶成》"))
    })
    await loadFace()
    advance(readingMs)
    expect(poem()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "重试" }))
    await resolve(3)
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(poem()).toHaveAttribute("data-card-id", CARDS[1].id)
    expect(poem()).toHaveTextContent("好雨知时节。")
    expect(poem()).not.toHaveTextContent("立春")
  })

  test.each([true, false])("诗文不可用时仍可正常查看横图（桌面 %s）", async (desktop) => {
    desktopIntro = desktop
    const fetch = mockFetch().mockResolvedValue({ ok: false, text: jest.fn() })
    render(<CardGallery />)
    await resolve(0)
    fireEvent.click(screen.getByRole("button", { name: "翻开这张牌" }))
    await resolve(1)
    await loadFace()
    await act(async () => { jest.advanceTimersByTime(readingMs) })
    expect(fetch).toHaveBeenCalledTimes(desktop ? 1 : 0)
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(poem()).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "返回牌环" })).toBeEnabled()
    expect(playAudio).toHaveBeenCalledTimes(1)
  })

  test("自动播放被拒后可手动播放，暂停保留进度和跨卡偏好，重播从头开始", async () => {
    playAudio.mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError")).mockResolvedValue(undefined)
    const { confirm, next } = setupGallery()
    await resolve(0)

    async function showScene(decodeIndex: number) {
      fireEvent.click(confirm)
      await resolve(decodeIndex)
      await loadFace()
      await act(async () => { jest.advanceTimersByTime(readingMs) })
    }

    await showScene(1)
    expect(playAudio).toHaveBeenCalledTimes(1)
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "播放配乐" })))
    expect(audio().volume).toBe(0.45)
    expect(audio().loop).toBe(false)
    audio().currentTime = 12
    fireEvent.click(screen.getByRole("button", { name: "暂停配乐" }))
    expect(audio().currentTime).toBe(12)

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "继续播放" })))
    expect(audio().currentTime).toBe(12)
    jest.spyOn(audio(), "ended", "get").mockReturnValue(true)
    fireEvent.ended(audio())
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "重播" })))
    expect(audio().currentTime).toBe(0)
    fireEvent.click(screen.getByRole("button", { name: "暂停配乐" }))

    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    fireEvent.click(next)
    await showScene(2)
    expect(playAudio).toHaveBeenCalledTimes(4)
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "播放配乐" })))
    expect(playAudio).toHaveBeenCalledTimes(5)

    fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
    await showScene(3)
    expect(playAudio).toHaveBeenCalledTimes(6)
    expect(screen.getByRole("button", { name: "暂停配乐" })).toBeVisible()
  })

  test("过期的播放结果不影响同一张牌重新进入，资源失败后可单独重试配乐", async () => {
    let rejectOldPlayback!: (error: DOMException) => void
    playAudio.mockReturnValueOnce(new Promise((_, reject) => { rejectOldPlayback = reject }))
      .mockRejectedValueOnce(new DOMException("unavailable", "NotSupportedError"))
      .mockResolvedValue(undefined)
    const { unmount } = render(<CardGallery />)
    await resolve(0)
    const confirm = screen.getByRole("button", { name: "翻开这张牌" })
    for (const decodeIndex of [1, 2]) {
      fireEvent.click(confirm)
      await resolve(decodeIndex)
      await loadFace()
      await act(async () => { jest.advanceTimersByTime(readingMs) })
      if (decodeIndex === 1) fireEvent.keyDown(window, { key: "Escape" })
    }
    expect(screen.getByRole("button", { name: "重试配乐" })).toBeVisible()
    await act(async () => rejectOldPlayback(new DOMException("interrupted", "AbortError")))
    expect(scene()).toHaveAttribute("data-layer", "current")
    expect(screen.getByRole("button", { name: "返回牌环" })).toBeEnabled()
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "重试配乐" })))
    expect(screen.getByRole("button", { name: "暂停配乐" })).toBeVisible()
    expect(playAudio).toHaveBeenCalledTimes(3)
    const player = audio()
    unmount()
    expect(player).not.toHaveAttribute("src")
    expect(pauseAudio).toHaveBeenCalledTimes(3)
    expect(loadAudio).toHaveBeenCalledTimes(3)
  })

  test.each(["expanding", "holding", "dissolving"])("在 %s 阶段按 Escape 会取消旧卡，过期解码不会在新揭牌时显景", async (phase) => {
    reducedMotion = false
    const { confirm, viewport, next } = setupGallery()
    await resolve(0)
    fireEvent.click(confirm)
    await loadFace()
    if (phase !== "expanding") motionEnd()
    if (phase === "dissolving") advance(readingMs)
    expect(revealLayer()).toHaveAttribute("data-phase", phase)
    fireEvent.keyDown(viewport, { key: "Escape" })
    expect(revealFace()).not.toBeInTheDocument()
    expect(scene()).not.toBeInTheDocument()
    expect(screen.getByRole("slider")).toBeInTheDocument()
    expect(confirm).toHaveFocus()

    fireEvent.click(next)
    advance(300)
    fireEvent.click(confirm)
    const newScene = scene()
    expect(newScene).toHaveAttribute("data-background-src", CARDS[1].detailBackgroundPath)
    await resolve(1)
    advance(2100)
    expect(revealLayer()).toHaveAttribute("data-phase", "expanding")
    expect(scene()).toBe(newScene)
    expect(newScene).toHaveAttribute("data-layer", "loading")
  })
})

describe("旧入口跳转", () => {
  test.each([CardsPage, AboutPage])("统一重定向到首页", (Page) => {
    expect(() => Page()).toThrow("NEXT_REDIRECT")
    expect(redirect).toHaveBeenCalledWith("/")
  })
})
