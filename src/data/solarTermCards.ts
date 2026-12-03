export type SolarTermCard = {
  id: string
  season: "春季" | "夏季" | "秋季" | "冬季"
  nameZh: string
  sceneTitle: string
  imagePath: string
  backImagePath: string
  detailBackgroundPath: string
  poemPath: string
  musicPath: string
}

const seasons = [
  {
    season: "春季",
    directory: "01_spring",
    back: "00_春季通用牌背.png",
    fronts: [
      "01_立春_掀帘见青.png",
      "02_雨水_桥头借伞.png",
      "03_惊蛰_檐下初雷.png",
      "04_春分_江堤递线.png",
      "05_清明_柳下缓行.png",
      "06_谷雨_雨后采茶.png",
    ],
  },
  {
    season: "夏季",
    directory: "02_summer",
    back: "00_夏季通用牌背.png",
    fronts: [
      "01_立夏_换帘迎风.png",
      "02_小满_舟过田边.png",
      "03_芒种_田埂递水.png",
      "04_夏至_船边试水.png",
      "05_小暑_树荫午歇.png",
      "06_大暑_雨棚收棋.png",
    ],
  },
  {
    season: "秋季",
    directory: "03_autumn",
    back: "00_秋季通用牌背.png",
    fronts: [
      "01_立秋_驻足拾叶.png",
      "02_处暑_收网归岸.png",
      "03_白露_过苇沾衣.png",
      "04_秋分_窗边分果.png",
      "05_寒露_扣领过桥.png",
      "06_霜降_树下接柿.png",
    ],
  },
  {
    season: "冬季",
    directory: "04_winter",
    back: "00_冬季通用牌背.png",
    fronts: [
      "01_立冬_补窗留暖.png",
      "02_小雪_收衣见雪.png",
      "03_大雪_巷口抖伞.png",
      "04_冬至_围炉换盏.png",
      "05_小寒_渡口候舟.png",
      "06_大寒_炉边补衣.png",
    ],
  },
] as const

export const CARDS: SolarTermCard[] = seasons.flatMap(({ season, directory, back, fronts }, seasonIndex) => {
  const basePath = `/assets/24cards/${directory}`
  const backImagePath = `${basePath}/${back}`

  return fronts.map((filename) => {
    const [number, nameZh, sceneTitle] = filename.slice(0, -4).split("_")
    const detailNumber = String(seasonIndex * 6 + Number(number)).padStart(2, "0")
    const detailBackgroundPath = `/assets/24cards_details/${directory}/${detailNumber}_${nameZh}_${sceneTitle}_16比9_无字.png`
    const poemPath = `/assets/poem/${directory}/${detailNumber}_${nameZh}.txt`
    const musicPath = `/assets/music/${directory}/${number}_${nameZh}.mp3`
    return {
      id: `${directory}-${number}`,
      season,
      nameZh,
      sceneTitle,
      imagePath: `${basePath}/${filename}`,
      backImagePath,
      detailBackgroundPath,
      poemPath,
      musicPath,
    }
  })
})
