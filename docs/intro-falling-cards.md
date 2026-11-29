# 起始页改造：二十四节气正面落牌

打开页面后，24 张节气插画从屏幕顶部错落落下，停在标题和「开始」按钮四周。每张牌出现一次，落定后可以看清插画。点击「开始」时，正面牌收拢、淡出，再由画廊接手。桌面牌环显示四季牌背，窄屏牌环显示正面缩略图。

## 1. 起始页全程使用正面

修改 [IntroScreen.tsx](../src/components/IntroScreen.tsx)。目前有两处会显示牌背，两处都要调整：

- 在 `generateCards()` 中移除随机选择正反面的 `front`，统一赋值 `src: card.imagePath`。直接复用现有[节气牌数据](../src/data/solarTermCards.ts)。
- 渲染时将 `src={exiting ? card.backImagePath : card.src}` 改成 `src={card.src}`，并移除 `IntroCard` 中的 `backImagePath`。这样点击「开始」的瞬间也不会闪出牌背。改动范围限定在起始页。

## 2. 放大牌面，均匀铺开

在 [globals.css](../src/app/globals.css) 中，桌面端先把 `.intro-card` 的宽度从 `clamp(52px, 8vw, 92px)` 调到 `clamp(104px, 10vw, 180px)`。以 1440px 宽的窗口为例，单张牌宽从 92px 增至 144px。保持图片等比显示，并同步更新 `Image.sizes`，让浏览器按新的显示宽度选图。

把散点落位改为 **6 列 × 4 行**，每格一张。沿用现有以屏幕中心为原点的坐标：第 `col` 列的横向偏移为 `((col + 0.5) / 6 - 0.5) * 100vw`，纵向按 4 行同理计算。每格再用现有的 `seeded()` 加少量固定偏移，最终倾角控制在 ±12°。边缘允许轻微裁切；中间两列靠近标题的牌向外错开半张牌宽，让中央文字留白、四周看起来更满。

## 3. 给落牌和退场各自一层

保留现有外层 `.intro-card` 管理落点、倾角，以及点击后的收拢轨迹。在它和 `Image` 之间增加绝对定位、铺满卡片的 `.intro-card-drop`，由内层负责从顶部落下。这样两段动画可以独立使用 `transform`。

```css
.intro-card-drop {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  animation: intro-drop 780ms cubic-bezier(.22, .75, .28, 1)
    var(--drop-delay, 0ms) both;
}

@keyframes intro-drop {
  from { transform: translateY(-120vh) rotate(-6deg); opacity: 0; }
  20%  { opacity: 1; }
  to   { transform: translateY(0) rotate(0); opacity: 1; }
}
```

把卡片底色和阴影从外层移到内层，让它们随图片落下。**外层保留倾角时，子层的竖直位移也会随之倾斜**；若需要严格从正上方落下，可把静态倾角移到图片层，让外层只定位、内层只做位移。

建议第一张立即出现，其余牌按行错开约 90ms，同一行再错开 0～120ms。最后一张约在 1.2 秒落定。单独设置 `--drop-delay`，现有 `--fly-delay` 仍用于退场。24 张图可使用与展示尺寸匹配的优化缩略图；首次加载时优先保证第一批牌有图可显示。

## 4. 处理提前点击和减少动态效果

沿用[首页](../src/app/page.tsx)的「开始」按钮与退场流程，落牌过程中即可点击。收到 `exiting` 后，尚未落定的内层可从当前动画进度短暂淡出，已落定的牌按原有逻辑收拢。避免直接移除入场动画，使半空中的牌瞬移到最终落点。保留已有的“减少动态效果”入口，开启该偏好的用户直接进入画廊。

## 桌面验收

- 冷启动时可见正面从上方进入。落牌前没有空卡框，入场、停留和退出三个阶段都只展示节气正面。
- 在 1366 × 768 和 1920 × 1080 窗口检查分布，四周有插画、中央标题清晰、「开始」始终可点击。
- 分别在落牌中途和落定后点击「开始」，均只进入一次画廊。画廊牌环随即按季节正确展示牌背。
