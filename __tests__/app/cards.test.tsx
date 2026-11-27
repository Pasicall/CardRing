import { act, fireEvent, render, screen } from "@testing-library/react"
import HomePage from "@/app/page"
import CardsPage from "@/app/cards/page"
import AboutPage from "@/app/about/page"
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
let reducedMotion: boolean

beforeEach(() => {
  jest.clearAllMocks()
  reducedMotion = true
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn((query: string) => ({
      matches: query === reducedMotionQuery && reducedMotion,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  })
})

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

  test("点击侧牌先选中，再点击前方牌查看大图", () => {
    const { viewport } = setupGallery()
    fireEvent.click(screen.getByRole("button", { name: "将第 2 张移到前方" }))
    expect(viewport).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent(/^2 \/ 24$/)
    expect(screen.queryByRole("img", { name: "雨水 · 桥头借伞" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "翻开第 2 张" }))
    expect(viewport.querySelectorAll("img")).toHaveLength(1)
    expectCardAsset(screen.getByRole("img", { name: "雨水 · 桥头借伞" }), CARDS[1].imagePath)
    expect(screen.getByRole("heading", { name: "雨水" })).toBeVisible()
    expect(screen.getByText("春季")).toBeVisible()
    expect(screen.getByText("桥头借伞")).toHaveAttribute("lang", "zh-CN")
    expect(screen.getByRole("status")).toHaveTextContent("雨水 · 桥头借伞，2 / 24")
    expect(screen.getByRole("button", { name: "返回牌环" })).toHaveFocus()
  })

  test("使用键盘确认、切换和返回，牌环保留最后查看的牌", () => {
    const { viewport, confirm } = setupGallery()
    const lastCard = CARDS.at(-1)!
    fireEvent.keyDown(viewport, { key: "End" })
    expect(screen.getByRole("status")).toHaveTextContent(/^24 \/ 24$/)
    fireEvent.keyDown(viewport, { key: "Enter" })
    expect(screen.getByRole("img", { name: "大寒 · 炉边补衣" })).toBeVisible()

    const back = screen.getByRole("button", { name: "返回牌环" })
    fireEvent.keyDown(back, { key: "ArrowRight" })
    expect(screen.getByRole("img", { name: "立春 · 掀帘见青" })).toBeVisible()

    fireEvent.keyDown(back, { key: "ArrowLeft" })
    expect(screen.getByRole("img", { name: `${lastCard.nameZh} · ${lastCard.sceneTitle}` })).toBeVisible()
    fireEvent.keyDown(back, { key: "Escape" })
    expect(screen.getByRole("status")).toHaveTextContent(/^24 \/ 24$/)
    const front = screen.getByRole("button", { name: "翻开第 24 张" })
    expect(front).toHaveAttribute("aria-current", "true")
    expectCardAsset(front.querySelector("img"), lastCard.backImagePath)
    expect(confirm).toHaveFocus()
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
    expectCardAsset(screen.getByRole("img", { name: `${before.nameZh} · ${before.sceneTitle}` }), before.imagePath)
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    expectCardAsset(screen.getByRole("img", { name: `${after.nameZh} · ${after.sceneTitle}` }), after.imagePath)
    expect(screen.getByRole("status")).toHaveTextContent(`${after.nameZh} · ${after.sceneTitle}，${to} / 24`)
  })

  test("动画中的按钮、键盘和挥手从最近的目标继续，大图中直接切换", () => {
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
      expect(screen.getByRole("status")).toHaveTextContent("3 / 24")
      expect(screen.getByRole("img", { name: "惊蛰 · 檐下初雷" })).toBeVisible()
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
      fireEvent.click(screen.getByRole("button", { name: "手势设置" }))
      const single = screen.getByRole("radio", { name: "单次翻页" })
      const repeat = screen.getByRole("radio", { name: "停留连翻" })
      expect(single).toBeChecked()
      expect(repeat).not.toBeChecked()
      fireEvent.click(repeat)
      expect(repeat).toBeChecked()
      expect(mock).toHaveBeenLastCalledWith(expect.any(Function), "repeat", expect.any(Object))
      fireEvent.click(confirm)
      expect(repeat).toBeChecked()
      fireEvent.click(screen.getByRole("button", { name: "返回牌环" }))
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

  test("连续的识别事件在牌环和大图中仍共用同一套选牌逻辑", () => {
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
      const { confirm } = setupGallery()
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
      expect(screen.getByRole("img", { name: "惊蛰 · 檐下初雷" })).toBeVisible()
      act(() => swipe("left"))
      expect(screen.getByRole("status")).toHaveTextContent("4 / 24")
      act(() => swipe("right"))
      expect(screen.getByRole("status")).toHaveTextContent("3 / 24")
      expect(screen.getByRole("img", { name: "惊蛰 · 檐下初雷" })).toBeVisible()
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
      expect(screen.getByRole("img", { name: `${card.nameZh} · ${card.sceneTitle}` })).toBeVisible()
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
    }
  })

  test("捏合只点亮前方牌背，确认后打开对应牌，返回按钮显示同样进度", () => {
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
      expect(screen.queryByRole("img", { name: "雨水 · 桥头借伞" })).not.toBeInTheDocument()
      act(() => controls.onConfirm(controls.getContext().target))
      expect(screen.getByRole("img", { name: "雨水 · 桥头借伞" })).toBeVisible()
      feedback = { phase: "holding", progress: 0.7, target: controls.getContext().target }
      rendered.rerender(<HomePage />)
      expect(screen.getByRole("button", { name: "返回牌环" })).toHaveAttribute("data-pinch-active", "true")
      act(() => controls.onConfirm(controls.getContext().target))
      expect(screen.getByRole("button", { name: "翻开第 2 张" })).toHaveAttribute("aria-current", "true")
    } finally {
      mock.mockImplementation(jest.requireActual("@/hooks/useHandSwipe").useHandSwipe)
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

  test("快速开合会取消旧退场，切换大图后返回时恢复对应季节", () => {
    const { confirm } = setupGallery()
    select(7)
    advance(700)
    const rain = activeWeather()
    fireEvent.click(confirm)
    expect(activeWeather()).toBeNull()
    expect(rain).toHaveAttribute("data-visible", "false")
    advance(150)
    fireEvent.click(confirm)
    advance(500)
    expect(activeWeather()).toBe(rain)

    fireEvent.click(confirm)
    select(13)
    fireEvent.click(confirm)
    expect(activeWeather()).toHaveAttribute("data-season", "秋季")
    advance(500)
    expect(rain).not.toBeInTheDocument()
    expect(activeWeather()).toHaveAttribute("data-season", "秋季")
  })
})

describe("牌环与大图共用四季背景", () => {
  const originalDecode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "decode")
  let decodes: { resolve: () => void; reject: () => void }[]
  const layer = (phase: string) => document.querySelector(`.season-background-image[data-layer="${phase}"]`)
  const select = (position: number) => fireEvent.change(screen.getByRole("slider"), { target: { value: String(position) } })
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms))
  const resolve = async (index: number) => act(async () => decodes[index].resolve())

  beforeEach(() => {
    jest.useFakeTimers()
    decodes = []
    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      value() {
        return new Promise<void>((resolve, reject) => decodes.push({ resolve, reject }))
      },
    })
  })

  afterEach(() => {
    if (originalDecode) Object.defineProperty(HTMLImageElement.prototype, "decode", originalDecode)
    else Reflect.deleteProperty(HTMLImageElement.prototype, "decode")
    jest.useRealTimers()
  })

  test("牌环停稳前揭牌会立即加载新背景，叠化途中返回继续同一次过渡", async () => {
    reducedMotion = false
    const { confirm } = setupGallery()
    await resolve(0)
    const spring = layer("current")
    expect(spring).toHaveAttribute("data-season", "春季")
    select(6)
    select(7)
    advance(199)
    expect(layer("loading")).toBeNull()

    fireEvent.click(confirm)
    const summer = layer("loading")
    expect(summer).toHaveAttribute("data-season", "夏季")
    expect(layer("current")).toBe(spring)
    await resolve(1)
    advance(40)
    expect(layer("fading")).toBe(summer)
    fireEvent.click(confirm)
    expect(layer("fading")).toBe(summer)
    expect(layer("current")).toBe(spring)

    advance(700)
    expect(layer("current")).toBe(summer)
    expect(spring).not.toBeInTheDocument()
    select(8)
    advance(700)
    expect(layer("current")).toBe(summer)
    expect(decodes).toHaveLength(2)
  })

  test("忽略晚到的解码结果，叠化结束后只处理最新目标", async () => {
    reducedMotion = false
    setupGallery()
    await resolve(0)
    select(7)
    advance(200)
    select(13)
    advance(200)
    await resolve(1)
    expect(layer("current")).toHaveAttribute("data-season", "春季")
    expect(layer("loading")).toHaveAttribute("data-season", "秋季")
    await resolve(2)
    advance(40)
    expect(layer("fading")).toHaveAttribute("data-season", "秋季")

    select(19)
    advance(200)
    select(7)
    advance(200)
    expect(decodes).toHaveLength(3)
    advance(700)
    expect(layer("current")).toHaveAttribute("data-season", "秋季")
    expect(layer("loading")).toHaveAttribute("data-season", "夏季")
    expect(decodes).toHaveLength(4)
    await resolve(3)
    advance(40)
    advance(700)
    expect(layer("current")).toHaveAttribute("data-season", "夏季")
  })

  test("解码失败时保留背景，减少动态效果时大图中的跨季切换直接显示新图", async () => {
    const { confirm, viewport } = setupGallery()
    await act(async () => decodes[0].reject())
    expect(layer("current")).toBeNull()
    expect(layer("loading")).toBeNull()
    fireEvent.click(confirm)
    select(12)
    await resolve(1)
    const summer = layer("current")
    expect(summer).toHaveAttribute("data-season", "夏季")
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    await act(async () => decodes[2].reject())
    expect(layer("current")).toBe(summer)
    select(12)
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    await resolve(3)
    expect(layer("current")).toHaveAttribute("data-season", "秋季")
    select(24)
    await resolve(4)
    expect(layer("current")).toHaveAttribute("data-season", "冬季")
    fireEvent.keyDown(viewport, { key: "ArrowRight" })
    await resolve(5)
    const spring = layer("current")
    expect(spring).toHaveAttribute("data-season", "春季")
    expect(layer("fading")).toBeNull()
    fireEvent.click(confirm)
    expect(layer("current")).toBe(spring)
  })
})

describe("旧入口跳转", () => {
  test.each([CardsPage, AboutPage])("统一重定向到首页", (Page) => {
    expect(() => Page()).toThrow("NEXT_REDIRECT")
    expect(redirect).toHaveBeenCalledWith("/")
  })
})
