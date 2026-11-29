# 廿四有声

一个可直接浏览的二十四节气卡片画廊。每个节气都有竖版卡面与横版场景，打开首页即可浏览，无需登录或配置密钥。

## 功能

- 按立春至大寒的顺序浏览 24 张节气牌。开场展示全部正面，牌环随季节切换背景。桌面同时显示 13 张牌背，窄屏显示 5 张正面缩略图。
- 拖动、滑动或触控板横滑后，最近的牌会吸附到正前方。也可点击侧边牌、使用「上一张」「下一张」或按方向键选牌。大寒与立春双向相连，Home 和 End 分别跳到首张和末张。
- 点击中央牌、使用「翻开这张牌」（窄屏为「查看大图」）或按 Enter 即可揭牌。竖版卡面放大后在中央停留约 2 秒，再推近、淡出并切换到横版场景。按 Esc 可取消，显景后可点击「返回牌环」，保留原选中的牌。
- 电脑端在「手势设置」中开启摄像头，左挥选下一张，右挥选上一张。手势默认「单次翻页」。使用「停留连翻」时，有效挥手后在侧边停留 450 毫秒可翻第二张，随后每 650 毫秒翻一张。手移回中央、丢手、切到后台或切换手势模式时停止连翻。
- 牌环停稳后，拇指与食指轻捏约 250 毫秒可揭牌。场景出现后松开再捏可返回原选中的牌。揭牌时暂停选牌并保留摄像头会话，关闭摄像头、取消开启或离开页面时释放摄像头。
- `/cards` 和 `/about` 自动跳转到首页。

## 本地启动

需要 Node.js 20.9 或以上版本及 pnpm。

```bash
pnpm install
pnpm dev
```

打开 [localhost:3000](http://localhost:3000)。如需指定分享链接的站点地址，可参考 `.env.example` 设置 `NEXT_PUBLIC_APP_URL`。留空时优先使用 Vercel 提供的生产域名。

```bash
pnpm test --runInBand  # 节气数据、画廊动效、手势与入口跳转
pnpm lint             # 代码检查
pnpm build            # 生产构建
pnpm start            # 启动生产版本
```

浏览器回归测试覆盖桌面和手机、24 张节气牌的加载和首尾循环、原生滑动吸附、揭牌至显景的时序、摄像头会话以及旧入口跳转。首次运行需安装 Chromium。在一个终端运行 `pnpm build && pnpm start`，再在另一个终端运行以下命令。

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

手势开关仅在宽度至少 768px 且支持精确指针的电脑端显示。摄像头需要 HTTPS 或 localhost；首次打开页面不会请求权限，只有点击开关后才加载识别器。识别画面在浏览器本机处理，不上传；拒绝授权或识别失败时仍可用原有按钮、键盘翻页。

`public/mediapipe/` 已包含模型和配套 WASM，无需运行时访问外部 CDN。升级 `@mediapipe/tasks-vision` 后运行 `pnpm mediapipe:sync`，并一起提交依赖锁文件与更新后的 WASM。资源来源和校验值见 [MediaPipe 资源说明](public/mediapipe/README.md)。

## 技术与结构

使用 Next.js 16 App Router、React 19、TypeScript 和 Tailwind CSS v4。缩略图按连续牌位沿椭圆排列，手势翻页通过 MediaPipe Hand Landmarker 在本地识别。

```text
src/
├── app/
│   ├── page.tsx              # 首页画廊
│   ├── layout.tsx            # 全局布局及分享元数据
│   ├── globals.css           # 自适应布局与画廊样式
│   ├── cards/page.tsx        # 跳转至首页
│   └── about/page.tsx        # 跳转至首页
├── components/
│   ├── CardGallery.tsx       # 选牌、吸附与揭牌状态
│   ├── CardRing.tsx          # 缩略图环、拖动与横向滚轮事件
│   ├── CardReveal.tsx        # 翻面、放大和消散图层
│   └── SeasonBackground.tsx  # 四季背景与横版场景
├── hooks/useHandSwipe.ts     # 摄像头与识别器生命周期、15fps 视频采样
├── lib/handSwipe.ts          # 镜像掌心、挥手判定与回中解锁
├── lib/pinch.ts              # 指尖比例、捏合计时与松手锁定
└── data/solarTermCards.ts    # 24 张节气牌和素材路径
public/assets/24cards/        # 竖版牌面与四季牌背
public/assets/24cards_details/ # 24 张横版节气场景
public/assets/background/     # 四季背景
public/mediapipe/             # 手势识别模型和 WASM
__tests__/                    # 单元与画廊交互测试
e2e/                          # 浏览器回归测试
```

生产环境由 Next Image 使用 Sharp 按需优化图片。

## 许可证

MIT
