# 四季背景切换：牌环与详情共用一幅风景

从「谷雨」滑到「立夏」时，让春景逐渐过渡到夏景。揭开「立夏」或返回牌环时，同一幅夏景持续显示。在详情里翻到「立秋」，背景随新牌过渡到秋景。

## 1. 建立季节与图片的映射

建议新增 `src/components/SeasonBackground.tsx`，用节气牌已有的 `season` 字段选择图片。四张图片均已位于[背景素材目录](../public/assets/background)，网页资源路径如下：

```ts
import type { SolarTermCard } from "@/data/solarTermCards"

const backgrounds: Record<SolarTermCard["season"], string> = {
  春季: "/assets/background/1_spring_background.png",
  夏季: "/assets/background/2_summer_background.png",
  秋季: "/assets/background/3_autumn_background.png",
  冬季: "/assets/background/4_winter_background.png",
}
```

## 2. 在画廊外层挂载一次

在 [CardGallery.tsx](../src/components/CardGallery.tsx) 的 `<main className="card-gallery">` 内，把背景组件放在标题、牌环与详情内容之前。沿用现有的两个季节来源：

```tsx
const backgroundSeason = showBacks ? displaySeason : currentCard.season

// 作为 main 的第一个子元素，跨视图保持挂载。
<SeasonBackground season={backgroundSeason} />
```

- **桌面牌环**使用 `displaySeason`。已有逻辑会在牌环停稳后确认季节，拖动途经某张牌时不会立刻换景。
- **详情**使用 `currentCard.season`。即使在牌环停稳判定完成前揭牌，大图也会立即请求对应背景。渲染时保持组件实例稳定，切换视图或浏览同季的六张牌都不会重播渐变。
- **花瓣、雨雪**继续由现有 `SeasonEffects` 控制。进入详情时粒子淡出，风景保留。

## 3. 用两层图片完成渐变

在[页面样式](../src/app/globals.css)中让背景层铺满画廊，两张图片采用相同的 `object-fit: cover` 和 `object-position: center`。将层级从后向前排为全局底图、季节风景、天气粒子、卡片与控件。背景容器设置 `aria-hidden="true"` 和 `pointer-events: none`。

1. **准备新图。** 底层持续显示当前风景。目标季节变化后，加载并解码目标图片；成功后才开始过渡。首次加载时可显示现有的全局底图，加载失败则保留可见背景。
2. **叠化约 650 毫秒。** 新图放在上层，初始透明度为 0，在下一绘制帧过渡到 1。底层保持不透明。动画结束后将新图作为当前背景，释放旧图。若用户启用“减少动态效果”，新图就绪后直接切换并完成状态更新。
3. **处理快速操作。** 以季节作为切换依据：同一目标仍在加载或叠化时，揭牌和返回都沿用这次过渡。异步加载使用请求编号，忽略过期结果；叠化中又选到第三季时，只记住最新目标，当前叠化完成后再衔接。组件卸载时清理动画回调。

## 验收

- 在牌环中从「立夏」滑到「小满」，夏景持续显示；从「谷雨」滑到「立夏」才发生春夏渐变。
- 从「谷雨」滑到「立夏」后立即揭牌，在渐变途中返回。整个过程只出现一次春夏过渡，无空白帧、重播或春景回闪。
- 在详情中从「大暑」翻到「立秋」，背景切到秋景；从「大寒」前进一张，冬景切到春景，返回牌环后仍是春景。
- 在慢速网络下快速跨季跳转，等待加载结束，最终风景与当前卡片一致。四季背景下标题、牌名和工具栏均清晰可辨。
