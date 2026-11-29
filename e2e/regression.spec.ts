import { expect, test } from "@playwright/test"
import type { Locator } from "@playwright/test"
import { CARDS } from "../src/data/solarTermCards"
import { openGallery } from "./gallery"

function frontCard(ring: Locator) {
  return ring.locator("[aria-current='true']")
}

async function cardAsset(image: Locator) {
  return image.evaluate((element: HTMLImageElement) => new URL(element.src).searchParams.get("url"))
}

for (const startWhileDropping of [true, false]) {
  test(`首页${startWhileDropping ? "落牌中" : "落定后"}点击开始只进入一次画廊`, async ({ page, isMobile }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error" && /hydrat/i.test(message.text())) errors.push(message.text())
    })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    if (!isMobile) {
      await page.setViewportSize(startWhileDropping ? { width: 1366, height: 768 } : { width: 1920, height: 1080 })
    }
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const intro = page.locator(".intro")
    const introImages = intro.locator(".intro-card img")
    const landedCards = intro.locator(".intro-card[data-landed]")
    const droppingCards = intro.locator(".intro-card:not([data-landed]) .intro-card-drop[data-ready]")
    const gallery = page.getByRole("region", { name: "二十四节气卡片画廊" })
    const start = page.getByRole("button", { name: "开始", exact: true })
    const fronts = CARDS.map((card) => card.imagePath)
    const readIntroAssets = () => introImages.evaluateAll((images: HTMLImageElement[]) => (
      images.map((image) => new URL(image.src).searchParams.get("url"))
    ))

    await expect(page.getByText("二十四节气 · 四季漫游")).toBeVisible()
    expect(await readIntroAssets()).toEqual(fronts)
    await expect(start).toBeEnabled()
    await expect(gallery).toHaveCount(0)
    if (startWhileDropping) {
      await expect(droppingCards.first()).toBeAttached()
    } else {
      await expect(landedCards).toHaveCount(CARDS.length)
    }
    await start.click()
    await expect(intro).toHaveClass("intro intro--exiting")
    if (startWhileDropping) {
      await expect(droppingCards.first()).toHaveCSS("animation-play-state", "paused")
    } else {
      await expect(landedCards.first()).toHaveAttribute("style", /--exit-tx:/)
    }
    expect(await readIntroAssets()).toEqual(fronts)
    await expect(intro).toHaveCount(0)
    await expect(gallery).toHaveCount(1)
    const front = frontCard(gallery.locator(".card-ring"))
    await expect(front).toHaveAccessibleName(isMobile ? "查看大图：立春 · 掀帘见青" : "翻开第 1 张")
    await expect.poll(() => cardAsset(front.locator("img"))).toBe(isMobile ? CARDS[0].imagePath : CARDS[0].backImagePath)
    expect(errors).toEqual([])
  })
}

async function expectSnapped(ring: Locator) {
  await expect.poll(() => frontCard(ring).evaluate(
    (button) => Number(button.style.getPropertyValue("--ring-x")),
  )).toBe(0)
}

const seasonImage = '[data-background-kind="season"] [data-layer="current"]'
const sceneImage = '[data-background-kind="scene"] [data-layer="current"]'

test("触控板横滑吸附，确认后显示对应大图", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "触控板用桌面浏览器验证")
  const apiRequests: string[] = []
  page.on("request", (request) => {
    if (/\/api\/(reading|verify-key)/.test(request.url())) apiRequests.push(request.url())
  })
  await openGallery(page)
  const ring = page.locator(".card-ring")
  const position = page.getByRole("status")
  await expect(frontCard(ring)).toHaveAccessibleName("翻开第 1 张")
  await expect(position).toHaveText("1 / 24")
  await ring.hover()
  await page.mouse.wheel(160, 240)
  await expect(position).toContainText("1 / 24")

  await page.mouse.wheel(155, 0)
  await expect(position).toHaveText("3 / 24")
  await expectSnapped(ring)
  await expect(frontCard(ring)).toHaveAccessibleName("翻开第 3 张")
  await expect(ring.locator("img")).toHaveCount(13)
  await expect.poll(() => cardAsset(frontCard(ring).locator("img"))).toBe(CARDS[2].backImagePath)
  const bounds = (await frontCard(ring).boundingBox())!
  const viewportSize = page.viewportSize()!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.y).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewportSize.width)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewportSize.height)
  await expect(frontCard(ring)).toHaveCSS("outline-style", "solid")
  await expect(page.getByRole("heading", { name: "惊蛰", exact: true })).toHaveCount(0)
  await expect(page.locator(".gallery-reveal-card")).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath("gallery-ring.png") })

  await page.getByRole("button", { name: "翻开这张牌" }).click()
  const artwork = page.getByRole("img", { name: "惊蛰 · 檐下初雷" })
  await expect(artwork).toBeVisible()
  await artwork.evaluate((image: HTMLImageElement) => image.decode())
  await page.screenshot({ path: testInfo.outputPath("gallery-reveal.png") })

  await expect(page.locator(sceneImage)).toHaveAttribute("data-background-src", CARDS[2].detailBackgroundPath)
  await expect(artwork).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("button", { name: "翻开这张牌" })).toBeFocused()
  await expect(frontCard(ring)).toHaveAccessibleName("翻开第 3 张")
  await page.getByRole("button", { name: /上一张/ }).click()
  await expect(frontCard(ring)).toHaveAccessibleName("翻开第 2 张")
  await expect(position).toHaveText("2 / 24")
  await expectSnapped(ring)
  expect(apiRequests).toEqual([])
})

test("立夏与小满读牌后才显景，揭牌中的 Tab 跳过隐藏控件", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "在桌面验证翻面与完整时间线")
  await openGallery(page)
  const slider = page.getByRole("slider", { name: "跳转到牌组位置" })
  const reveal = page.getByRole("button", { name: "翻开这张牌" })
  const footer = page.locator(".gallery-footer")
  const layer = page.locator(".gallery-reveal-layer")
  const card = page.locator(".gallery-reveal-card")
  const scene = page.locator('[data-background-kind="scene"] img')
  const back = page.getByRole("button", { name: "返回牌环" })

  await slider.fill("7")
  await expect(page.locator(seasonImage)).toHaveAttribute("data-background-src", /2_summer_background/)
  await reveal.click()
  await expect(footer).toHaveAttribute("inert", "")
  await page.keyboard.press("Tab")
  expect(await page.evaluate(() => document.activeElement?.closest(".gallery-footer, .card-ring") != null)).toBe(false)
  await page.keyboard.press("Escape")
  await expect(reveal).toBeFocused()

  await reveal.click()
  await expect(page.locator(".gallery-reveal-faces")).toHaveAttribute("data-flip", "true")
  await expect(layer).toHaveAttribute("data-phase", "holding")
  const overlap = await card.evaluate((element) => {
    const start = performance.now()
    const before = element.getBoundingClientRect().toJSON()
    return new Promise<{ before: DOMRect; after: DOMRect; elapsed: number }>((resolve) => {
      const observer = new MutationObserver(() => {
        if (element.parentElement?.dataset.phase !== "dissolving") return
        observer.disconnect()
        resolve({ before, after: element.getBoundingClientRect().toJSON(), elapsed: performance.now() - start })
      })
      observer.observe(element.parentElement!, { attributeFilter: ["data-phase"] })
    })
  })
  expect(overlap.elapsed).toBeGreaterThan(1600)
  expect(overlap.elapsed).toBeLessThan(2400)
  expect(overlap.after.width).toBeCloseTo(overlap.before.width, 0)
  expect(overlap.after.height).toBeCloseTo(overlap.before.height, 0)
  await expect(scene).toHaveCSS("opacity", "0")
  await expect(scene).toHaveAttribute("data-background-src", CARDS[6].detailBackgroundPath)
  await expect(card).toHaveCount(0)
  await expect(page.locator(sceneImage)).toHaveAttribute("data-background-src", CARDS[6].detailBackgroundPath)
  await page.screenshot({ path: testInfo.outputPath("start-of-summer-scene.png") })
  await back.click()
  await expect(page.locator(seasonImage)).toHaveAttribute("data-background-src", /2_summer_background/)

  await slider.fill("8")
  await reveal.click()
  await expect(page.getByRole("img", { name: "小满 · 舟过田边" })).toBeVisible()
  await expect(page.locator(sceneImage)).toHaveAttribute("data-background-src", CARDS[7].detailBackgroundPath)
  await back.click()
  await expect(page.getByRole("status")).toHaveText("8 / 24")
})

test("桌面与手机可连续选中 24 张牌并双向衔接", async ({ page, isMobile }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openGallery(page)
  const viewport = page.getByRole("region", { name: "二十四节气卡片画廊" })
  const ring = page.locator(".card-ring")
  const position = page.getByRole("status")
  await expect(ring.locator("img")).toHaveCount(isMobile ? 5 : 13)
  await viewport.focus()
  await page.keyboard.press("ArrowLeft")
  await expect(position).toContainText("24 / 24")
  await page.keyboard.press("ArrowRight")

  for (const [index, card] of CARDS.entries()) {
    await expect(position).toContainText(new RegExp(`(^|，)${index + 1} / 24$`))
    await expect(frontCard(ring)).toHaveAccessibleName(
      isMobile ? `查看大图：${card.nameZh} · ${card.sceneTitle}` : `翻开第 ${index + 1} 张`,
    )
    const thumbnail = frontCard(ring).locator("img")
    await expect.poll(() => cardAsset(thumbnail)).toBe(isMobile ? card.imagePath : card.backImagePath)
    await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    await page.keyboard.press("ArrowRight")
  }

  await expect(position).toContainText("1 / 24")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("img", { name: "立春 · 掀帘见青" })).toBeVisible()
  await expect(page.locator(sceneImage)).toHaveAttribute("data-background-src", CARDS[0].detailBackgroundPath)
  await page.keyboard.press("Escape")
  await page.keyboard.press("End")
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(ring.locator("img")).toHaveCount(13)
  await expect(position).toHaveText("24 / 24")
  await expectSnapped(ring)

  const lastCard = CARDS.at(-1)!
  await expect.poll(() => cardAsset(frontCard(ring).locator("img"))).toBe(lastCard.backImagePath)
  await page.keyboard.press("Enter")
  const image = page.getByRole("img", { name: `${lastCard.nameZh} · ${lastCard.sceneTitle}`, exact: true })
  await expect.poll(() => cardAsset(image)).toBe(lastCard.imagePath)
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => (
    element.complete && element.naturalWidth > 0
  ))).toBe(true)
  await page.keyboard.press("Escape")
  await page.keyboard.press("ArrowRight")
  await expect(position).toHaveText("1 / 24")
})

test("桌面进度轨即时定位，滑块快捷键只生效一次", async ({ page, isMobile }) => {
  test.skip(isMobile, "进度轨仅显示在桌面端")
  await openGallery(page)
  const slider = page.getByRole("slider", { name: "跳转到牌组位置" })
  const ring = page.locator(".card-ring")
  const position = page.getByRole("status")

  const box = (await slider.boundingBox())!
  const y = box.y + box.height / 2
  const thumbRadius = 7
  const x = (value: number) => box.x + thumbRadius
    + (value - 1) * (box.width - 2 * thumbRadius) / (CARDS.length - 1)
  await page.mouse.click(x(20), y)
  await expect(slider).toHaveValue("20")
  await page.mouse.move(x(20), y)
  await page.mouse.down()
  await page.mouse.move(x(14), y, { steps: 8 })
  await expect(slider).toHaveValue("14")
  await expect(position).toHaveText("14 / 24")
  await expect(frontCard(ring)).toHaveAccessibleName("翻开第 14 张")
  await expectSnapped(ring)
  await page.mouse.up()

  await slider.press("ArrowRight")
  await expect(slider).toHaveValue("15")
  await slider.press("End")
  await expect(position).toHaveText("24 / 24")
  await slider.press("Home")
  await expect(position).toHaveText("1 / 24")
  await slider.fill("14")
  await page.getByRole("button", { name: "翻开这张牌" }).click()
  const card = CARDS[13]
  await expect(page.getByRole("img", { name: `${card.nameZh} · ${card.sceneTitle}` })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "下一张" }).click()
  await expect(slider).toHaveValue("15")
})

test("点侧牌先转到前方，再点前方牌确认", async ({ page, isMobile }) => {
  await openGallery(page)
  const ring = page.locator(".card-ring")
  const number = isMobile ? 2 : 5
  const card = CARDS[number - 1]
  const cardName = `${card.nameZh} · ${card.sceneTitle}`
  const frontLabel = isMobile ? `查看大图：${cardName}` : `翻开第 ${number} 张`
  const side = ring.getByRole("button", {
    name: isMobile ? `移到前方：${cardName}` : `将第 ${number} 张移到前方`,
  })
  if (isMobile) {
    await side.tap()
  } else {
    // The previous thumbnail overlaps this card. Click the exposed top edge.
    await expect(side).toBeVisible()
    const box = (await side.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.12)
  }
  await expectSnapped(ring)
  await expect(frontCard(ring)).toHaveAccessibleName(frontLabel)
  await expect(page.getByRole("status")).toContainText(`${number} / 24`)
  if (isMobile) await frontCard(ring).tap()
  else await frontCard(ring).click()
  await expect(page.getByRole("img", { name: cardName })).toBeVisible()

  await page.getByRole("button", { name: "返回牌环" }).click()
  await expect(frontCard(ring)).toHaveAccessibleName(frontLabel)
})

test("鼠标从牌面拖动多格，松手只吸附", async ({ page, isMobile }) => {
  test.skip(isMobile, "由手机原生触摸用例覆盖")
  await openGallery(page)
  const ring = page.locator(".card-ring")
  const box = (await frontCard(ring).boundingBox())!
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x - 12, start.y, { steps: 3 })
  await page.mouse.up()
  await expectSnapped(ring)
  await expect(page.getByRole("button", { name: "翻开这张牌" })).toBeVisible()

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x - 275, start.y, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByRole("status")).toHaveText("4 / 24")
  await expectSnapped(ring)
  await expect.poll(() => cardAsset(frontCard(ring).locator("img"))).toBe(CARDS[3].backImagePath)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("img", { name: "春分 · 江堤递线" })).toBeVisible()
})

test("小屏读牌时卡面完整居中，显景后可触控返回", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openGallery(page)
  const confirm = page.getByRole("button", { name: "查看大图", exact: true })
  const ring = page.locator(".card-ring")
  await expect(ring.locator("img")).toHaveCount(5)
  await expect(frontCard(ring)).toBeInViewport()
  await expect(confirm).toBeInViewport()
  if (testInfo.project.name === "mobile") {
    await page.screenshot({ path: testInfo.outputPath("gallery-ring-small.png") })
  }

  await confirm.click()
  const image = page.getByRole("img", { name: "立春 · 掀帘见青", exact: true })
  await expect(image).toBeVisible()
  await expect(image).toHaveCSS("object-fit", "contain")
  await expect(page.locator(".gallery-reveal-faces")).not.toHaveAttribute("data-flip")
  await expect(page.locator(".gallery-reveal-layer")).toHaveAttribute("data-phase", "holding")
  const artwork = (await image.boundingBox())!
  expect(artwork.width).toBeLessThan(320)
  expect(artwork.height).toBeLessThan(568)
  expect(artwork.x + artwork.width / 2).toBeCloseTo(160, 0)
  expect(artwork.y + artwork.height / 2).toBeCloseTo(284, 0)
  await expect(page.getByRole("button", { name: /下一张/ })).toHaveCount(0)
  await expect(page.locator(sceneImage)).toHaveAttribute("data-background-src", CARDS[0].detailBackgroundPath)
  await expect(page.getByRole("button", { name: "返回牌环" })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(568)
})

test("原生触摸滑过多张并在首尾双向吸附", async ({ page, context, isMobile }) => {
  test.skip(!isMobile, "仅验证手机触摸交互")
  await openGallery(page)
  const ring = page.locator(".card-ring")
  const position = page.getByRole("status")
  const box = (await frontCard(ring).boundingBox())!
  const y = box.y + box.height / 2
  const session = await context.newCDPSession(page)

  async function swipe(from: number, to: number) {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] })
    for (let step = 1; step <= 10; step++) {
      const x = from + (to - from) * step / 10
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] })
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expectSnapped(ring)
    await expect(page.getByRole("button", { name: "查看大图", exact: true })).toBeVisible()
  }

  await swipe(50, 140)
  await expect(position).toContainText("24 / 24")
  await expect(page.locator(seasonImage)).toHaveAttribute("data-background-src", /4_winter_background/)
  await page.getByRole("button", { name: "查看大图", exact: true }).tap()
  await expect(page.getByRole("img", { name: "大寒 · 炉边补衣" })).toBeVisible()
  const background = page.locator(sceneImage)
  await expect(background).toHaveAttribute("data-background-src", CARDS[23].detailBackgroundPath)
  await expect(background).toHaveCSS("object-fit", "cover")
  await expect(background).toHaveCSS("object-position", "50% 50%")
  const back = page.getByRole("button", { name: "返回牌环" })
  await expect(back).toBeInViewport()
  await back.tap()
  await expect(background).toHaveCount(0)
  await expect(page.locator(seasonImage)).toHaveAttribute("data-background-src", /4_winter_background/)
  await swipe(340, 70)
  await expect(position).toContainText("3 / 24")
  await session.detach()
})

test("旧入口统一跳转，解读及密钥接口返回 404", async ({ page, request }) => {
  for (const route of ["/cards", "/about"]) {
    await openGallery(page, route)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole("main", { name: "卡片画廊", exact: true })).toBeVisible()
  }
  for (const route of ["/api/reading", "/api/verify-key"]) {
    expect((await request.post(route, { data: {} })).status()).toBe(404)
  }
})
