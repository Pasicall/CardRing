import { expect, test } from "@playwright/test"
import { CARDS } from "../src/data/solarTermCards"
import { openGallery } from "./gallery"

test("减少动态效果时横图完全可见才起播，自动播放受限可手动开启", async ({ page, isMobile }) => {
  const playAttempts: { opacity: string | null; active: boolean }[] = []
  await page.exposeBinding("recordSceneAudioAttempt", (_source, attempt) => { playAttempts.push(attempt) })
  await page.addInitScript(() => {
    const nativePlay = HTMLMediaElement.prototype.play
    let blockAutoPlay = true
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement) {
        const scene = document.querySelector('[data-background-kind="scene"] img')
        const record = (window as unknown as {
          recordSceneAudioAttempt: (attempt: { opacity: string | null; active: boolean }) => Promise<void>
        }).recordSceneAudioAttempt
        void record({ opacity: scene && getComputedStyle(scene).opacity, active: navigator.userActivation.isActive })
        if (blockAutoPlay) {
          blockAutoPlay = false
          return Promise.reject(new DOMException("Autoplay is disabled", "NotAllowedError"))
        }
      }
      return nativePlay.call(this)
    }
  })

  await page.emulateMedia({ reducedMotion: "reduce" })
  await openGallery(page)
  const audio = page.locator("audio")
  await expect(audio).not.toHaveAttribute("src")
  const reveal = page.getByRole("button", { name: isMobile ? "查看大图" : "翻开这张牌", exact: true })
  if (isMobile) await reveal.tap()
  else await page.getByRole("region", { name: "二十四节气卡片画廊" }).press("Enter")

  await expect(audio).toHaveAttribute("src", CARDS[0].musicPath)
  await expect.poll(() => playAttempts.length).toBe(1)
  expect(playAttempts[0].opacity).toBe("1")
  const play = page.getByRole("button", { name: "播放配乐" })
  if (isMobile) await play.tap()
  else await play.press("Enter")
  await expect.poll(() => playAttempts.length).toBe(2)
  expect(playAttempts[1].active).toBe(true)
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0)

  const back = page.getByRole("button", { name: "返回牌环" })
  if (isMobile) await back.tap()
  else await back.click()
  await expect(audio).not.toHaveAttribute("src")
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true)
})
