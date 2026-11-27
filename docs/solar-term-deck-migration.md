# 将画廊替换为二十四节气卡组

把画廊的数据源切换为 [24cards](../public/assets/24cards)。目录里有 **24 张正面和 4 张季节牌背**。牌环中的每个牌位按该张牌所属的季节展示背面，揭牌时显示对应正面。例如第 6 张「谷雨」和第 7 张「立夏」并排时，前者用春季牌背，后者用夏季牌背。

## 1. 建立节气牌清单

在 `src/data/solarTermCards.ts` 建议按下面四行定义季节、目录及六张正面的文件名，再按顺序展开为一个 `CARDS` 数组。每组只登记一次牌背路径。

| 序号 | 季节目录 | 共用牌背 | 正面顺序 |
| --- | --- | --- | --- |
| 1–6 | `01_spring` | `00_春季通用牌背.png` | 立春、雨水、惊蛰、春分、清明、谷雨 |
| 7–12 | `02_summer` | `00_夏季通用牌背.png` | 立夏、小满、芒种、夏至、小暑、大暑 |
| 13–18 | `03_autumn` | `00_秋季通用牌背.png` | 立秋、处暑、白露、秋分、寒露、霜降 |
| 19–24 | `04_winter` | `00_冬季通用牌背.png` | 立冬、小雪、大雪、冬至、小寒、大寒 |

正面文件名采用 `组内编号_节气_画面标题.png`。按文件名提取编号和两段文字，用“目录 + 组内编号”生成唯一 ID。以夏季第一张为例，展开后的记录如下：

```ts
{
  id: "02_summer-01",
  season: "夏季",
  nameZh: "立夏",
  sceneTitle: "换帘迎风",
  imagePath: "/assets/24cards/02_summer/01_立夏_换帘迎风.png",
  backImagePath: "/assets/24cards/02_summer/00_夏季通用牌背.png",
}
```

网页路径从 `/assets/24cards/` 开始。用现有中文文件名即可；如果用脚本生成清单，只取编号 `01` 至 `06` 的 PNG 作为正面，排除牌背和隐藏文件。单独定义节气牌类型，直接使用季节与画面标题，省去塔罗花色、英文牌名和释义字段。

## 2. 让三个展示入口读取同一份清单

| 位置 | 修改方式 |
| --- | --- |
| [CardRing.tsx](../src/components/CardRing.tsx) | 将 `CARDS` 的导入指向节气牌清单，移除固定的 `CARD_BACK_IMAGE`。遍历牌位时，先通过 `wrapCardIndex(slot)` 找到该位置的 `card`，图片使用 `showBacks ? card.backImagePath : card.imagePath`。按每个牌位取背面，才能在同一圈同时出现不同季节的牌背。显示牌名的读屏标签改用节气和画面标题。 |
| [CardGallery.tsx](../src/components/CardGallery.tsx) | 切换 `CARDS` 导入，移除 `SUIT_NAMES`。大图继续读取 `currentCard.imagePath`；说明依次显示 `season`、`nameZh`、`sceneTitle`。同步修改图片说明、读屏播报及中文画面标题的语言标记。页码、滑块上限和循环定位继续从 `CARDS.length` 取值。 |
| [IntroScreen.tsx](../src/components/IntroScreen.tsx) | 切换 `CARDS` 导入，给 `IntroCard` 增加 `backImagePath`，在 `generateCards()` 中从源记录复制。开场使用 `front ? card.imagePath : card.backImagePath`；退场飞入牌环时使用 `exiting ? card.backImagePath : card.src`。这两处都引用本张牌的季节牌背。 |

牌环的可见牌位数与牌组总数分别控制布局和循环范围。此次替换让索引按 24 张循环；挥手、捏合、拖动和键盘仍走原有选牌与揭牌入口。

## 3. 更新文字和分享预览

- 将入场副标题改为「二十四节气 · 四季漫游」，画廊的无障碍名称改为「二十四节气卡片画廊」。桌面牌背浏览时继续只播报序号，揭开后再公布节气与画面标题。
- 在 [layout.tsx](../src/app/layout.tsx) 更新页面标题、描述、关键词、Open Graph 和 Twitter 分享图。可以使用首张「立春 · 掀帘见青」作封面，图片说明与尺寸按新素材填写。

## 4. 验收

- **清单完整**：检查 24 个唯一 ID、24 个正面路径和 4 个不同的背面路径。每种背面恰好被 6 张牌引用，所有路径均能在 `public` 下找到。
- **跨季揭牌**：从第 6 张滑到第 7 张，再分别检查第 12 → 13、18 → 19、24 → 1 张。牌背随牌位变化，揭出的标题与正面一致。按 End 应到「大寒 · 炉边补衣」，再前进一张应回到「立春 · 掀帘见青」。
- **入口一致**：从入场动画进入画廊，观察退场牌背；拖动进度轨、挥手翻页、捏合揭牌，确认计数均为 `当前序号 / 24`。
- **同步测试**：为节气清单添加数量、顺序和共用牌背断言。更新[画廊组件测试](../__tests__/app/cards.test.tsx)及[浏览器测试](../e2e)中的旧数据导入、固定牌名、牌背路径和 `/ 78` 预期。执行 `pnpm test --runInBand`、`pnpm build` 和 `pnpm test:e2e`。
