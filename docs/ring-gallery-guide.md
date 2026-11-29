# 环形缩略图选牌与大图展示

打开画廊时，缩略图围成一个横向椭圆，正前方是选牌位。左右滑动带动牌环旋转，松手后最近的牌吸附到正前方。点击「翻开这张牌」（窄屏为「查看大图」）或按 Enter 确认，卡面会放大供阅读，随后淡出并显示节气场景。返回牌环时，原选中的牌仍在正前方。

## 1. 把当前牌交给画廊管理

[CardGallery.tsx](../src/components/CardGallery.tsx) 用 `ring` 和 `detail` 区分牌环与揭牌，用连续的 `position` 计算缩略图选中态、页码和当前牌。`position = 2.4` 表示牌环正从第 3 张转向第 4 张。

```ts
const wrap = (n: number, total: number) => ((n % total) + total) % total
const index = wrap(Math.round(position), CARDS.length)
const card = CARDS[index]
```

循环取模只用于查询[节气牌数据](../src/data/solarTermCards.ts)。动画位置可以从 23 走到 24，以一个牌位的距离从大寒转回立春。

## 2. 画出能旋转的缩略图环

[CardRing.tsx](../src/components/CardRing.tsx) 在桌面显示 13 张牌背，窄屏显示 5 张正面，其余牌随旋转从后方依次补入。所有缩略图保持竖直，前排稍大、后排稍小。

以最靠近正前方的整数位置为中心，遍历左右相同数量的牌位。下面的 `slot` 是连续牌位编号，可以为负；`count` 是可见牌位数。容器中心为原点，横纵半径按容器可用宽高计算，并为牌面本身预留边距。

```ts
const theta = (slot - position) * 2 * Math.PI / count
const depth = (Math.cos(theta) + 1) / 2
const x = radiusX * Math.sin(theta)
const y = radiusY * Math.cos(theta)
const scale = 0.55 + depth * 0.45
const thumbnail = CARDS[wrap(slot, CARDS.length)]
```

在 [globals.css](../src/app/globals.css) 中让环容器相对定位，卡片绝对定位在中心，用 `translate(-50%, -50%) translate(x, y) scale(scale)` 排列，按 `depth` 设置层叠顺序。这样正下方是最近的牌，后排经过交叠时会被前排遮住。缩略图的 `Image.sizes` 按实际缩略宽度填写。

## 3. 统一滑动、挥手和选定

| 操作 | 实现 |
| --- | --- |
| 鼠标拖动或手指滑动 | 按下时记录横坐标和起始位置，用 Pointer Events 捕获拖动。令 `position = 起始位置 - 横向位移 / 每牌拖动距离`，可先取 90 像素一张。松手时吸附到最近整数；越过拖动阈值后抑制本次点击，避免松手误开大图。 |
| 触控板横滑 | 累积横向滚动量更新位置，事件停止约 150 毫秒后吸附。只处理以横向为主的输入。 |
| 方向键、按钮或摄像头挥手 | 共用 `step(-1 或 +1)`。以最近一次目标牌位为基准前进或后退一步，便于连续输入。揭牌和显景期间暂停选牌。 |
| 确认与返回 | 点击侧边缩略图先将它转到前方。点击中央牌、确认按钮、按 Enter 或捏合均可揭牌。显景后提供「返回牌环」。按 Esc 可随时返回，焦点回到确认按钮。 |

## 4. 揭牌与验收

`detail` 视图为当前牌执行[放大、停留、消散和显景](card-detail-background-plan.md)。摄像头视频节点全程保留，返回牌环后沿用原会话。启用「减少动态效果」时，选牌立即吸附，揭牌保留静止读牌时间。

- [ ] 桌面和手机都能连续转过全部 24 张牌，大寒与立春双向衔接。
- [ ] 快速滑过多张后，松手只吸附。确认后，竖版卡面和横版场景都对应选中的牌。
- [ ] 取消揭牌或从场景返回后，牌环定位到原选中的牌。
- [ ] 鼠标、触摸、触控板、键盘及现有摄像头挥手都能选到同一张牌。
