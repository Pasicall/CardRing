import { existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { CARDS } from "@/data/solarTermCards"

test("二十四节气按顺序排列，ID 和正面路径各不相同", () => {
  expect(CARDS.map((card) => card.nameZh)).toEqual([
    "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
    "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
    "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
    "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
  ])
  expect(new Set(CARDS.map((card) => card.id)).size).toBe(24)
  expect(new Set(CARDS.map((card) => card.imagePath)).size).toBe(24)
})

test("每季六张牌共用同一张背面，正反面素材均存在", () => {
  const backs = new Map<string, number>()
  for (const [index, card] of CARDS.entries()) {
    const season = ["春季", "夏季", "秋季", "冬季"][Math.floor(index / 6)]
    const directory = ["01_spring", "02_summer", "03_autumn", "04_winter"][Math.floor(index / 6)]
    const number = String(index % 6 + 1).padStart(2, "0")
    expect(card.season).toBe(season)
    expect(card.id).toBe(`${directory}-${number}`)
    expect(card.sceneTitle).toBeTruthy()
    expect(card.imagePath).toBe(`/assets/24cards/${directory}/${number}_${card.nameZh}_${card.sceneTitle}.png`)
    expect(card.backImagePath).toBe(`/assets/24cards/${directory}/00_${season}通用牌背.png`)
    expect(existsSync(join(process.cwd(), "public", card.imagePath))).toBe(true)
    expect(existsSync(join(process.cwd(), "public", card.backImagePath))).toBe(true)
    backs.set(card.backImagePath, (backs.get(card.backImagePath) ?? 0) + 1)
  }
  expect([...backs.values()]).toEqual([6, 6, 6, 6])
})

test("每张牌有唯一的详情背景，素材按全年节气顺序编号", () => {
  const paths = CARDS.map((card) => card.detailBackgroundPath)
  expect(new Set(paths).size).toBe(24)
  for (const path of paths) {
    expect(existsSync(join(process.cwd(), "public", path))).toBe(true)
  }
  expect(paths[6]).toBe("/assets/24cards_details/02_summer/07_立夏_换帘迎风_16比9_无字.png")
  expect(paths[12]).toBe("/assets/24cards_details/03_autumn/13_立秋_驻足拾叶_16比9_无字.png")
  expect(paths[18]).toBe("/assets/24cards_details/04_winter/19_立冬_补窗留暖_16比9_无字.png")
})

test("诗文文件沿用全年节气编号，首行与每张卡的节气名一致", () => {
  for (const [index, card] of CARDS.entries()) {
    const directory = card.id.slice(0, -3)
    const number = String(index + 1).padStart(2, "0")
    expect(card.poemPath).toBe(`/assets/poem/${directory}/${number}_${card.nameZh}.txt`)
    const lines = readFileSync(join(process.cwd(), "public", card.poemPath), "utf8")
      .trim().split(/\r\n?|\n/).filter((line) => line.trim())
    expect(lines[0]).toBe(card.nameZh)
    expect(lines.length).toBeGreaterThanOrEqual(3)
  }
})

test("每张牌有唯一且非空的 MP3，配乐在每季从 01 开始编号", () => {
  expect(new Set(CARDS.map((card) => card.musicPath)).size).toBe(24)
  for (const [index, card] of CARDS.entries()) {
    const directory = card.id.slice(0, -3)
    const number = String(index % 6 + 1).padStart(2, "0")
    expect(card.musicPath).toBe(`/assets/music/${directory}/${number}_${card.nameZh}.mp3`)
    const file = statSync(join(process.cwd(), "public", card.musicPath))
    expect(file.isFile()).toBe(true)
    expect(file.size).toBeGreaterThan(0)
  }
})
