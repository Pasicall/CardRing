# 旧塔罗牌文件清理审计

按 2026-11-29 本地工作区核对，含尚未提交的节气揭牌改动。**最大的一项是旧牌图目录 `public/assets/cards/`，约 166 MiB。当前画廊已经改用节气素材，可以整组清理旧牌图、压缩脚本和构建钩子。** 单独删图会留下一个读取不存在目录的构建步骤。

审计覆盖页面入口、静态导入、动态拼接的图片 URL、CSS、分享元数据、Jest、Playwright、包脚本、Vercel 配置、本地协作指令和仓库文档。下列判断针对仓库内的当前功能和开发流程。删除已公开的静态资源也会撤下其旧 URL；仓库无法反映外站直链的使用量。

## 一、可以直接清理

| 路径 | 判断依据 |
| --- | --- |
| `visual-check.cjs`、`visual-check-timing.cjs`、`visual-check-beautify.cjs` | 检查旧版开场、洗牌、解读或 `?demo` 流程。包脚本和 Playwright 配置均未调用。 |
| `visual-check-about.cjs`、`visual-debug-overflow.cjs` | 专门截图或排查旧 About 页面；当前该路由只做跳转。 |
| `mobile-audit.cjs`、`readme-shots.cjs` | 依赖旧页面、解读状态和截图流程。当前浏览器回归由 `e2e/` 承担。 |
| `scripts/generate-nebula.py` | 仅生成旧星云底图；当前 CSS 和背景组件使用四季素材。旧输出在工作区已经删除。 |
| `.playwright-cli/` 内当前已跟踪的 8 个文件 | 旧页面快照、截图和控制台日志；当前 Playwright 使用根目录配置和 `e2e/`，不读取这些记录。 |
| `docs/screenshots/` 内 6 张 WebP | 旧开场、解读、卡牌列表和 About 截图。当前 README 未嵌入这些文件；需要保留改版对照时可归档。 |
| `public/assets/main_background.png`、`main_background1.png`、`main_background_light.png`（均在同一目录） | 三个旧背景候选均无当前代码引用。CSS 的兜底图实际是 `/assets/background/1_spring_background.png`。 |
| `public/og-image.webp`、`public/assets/favicon.jpeg` | 当前分享图取自第一张节气牌，图标使用下文列出的 PNG 和 App Router 图标。若仍需要原始设计素材，可移出 public 归档。 |

## 二、必须成组清理

| 清理组 | 一次变更包含哪些内容 | 拆开删除的影响 |
| --- | --- | --- |
| 旧牌图和生产构建 | 删除 `public/assets/cards/`（78 张牌加一张牌背，各有 PNG 和 WebP，共 158 个文件）、`scripts/compress-cards.mjs`，同时移除 `package.json` 的 `scripts.prebuild`。保留现有 build 命令。 | `vercel.json` 使用 `pnpm build`，对应的 prebuild 调用旧脚本。脚本在旧目录缺失时显式退出 1；只删脚本则钩子指向不存在的文件。 |
| 旧牌数据和测试 | 一起删除 `src/data/cards.ts`、`src/types/index.ts`、`__tests__/cards.test.ts`。这三个文件构成旧 CARDS、Card 和 Suit 的引用链。 | 只删数据或类型会留下无法解析的导入。名字相近的 **`__tests__/app/cards.test.tsx` 必须保留**，它测试当前节气画廊和背景交互。 |

清理时更新 README 中的 78 张牌、旧目录树、Sharp 压缩步骤与测试覆盖说明。`docs/card-gallery-plan.md` 和 `docs/desktop-card-reveal-plan.md` 有直接指向旧数据或牌背的链接，可改为节气路径或归档为历史方案。`docs/directory-cleanup-plan.md` 中保留旧牌图的建议对应早期版本，应同步标注。保留 `sharp` 依赖及安装配置，当前 Next Image 仍有生产图片优化用途。

## 三、已删除、可归档或暂缓处理

- **工作区已删除**：旧 PRD、`美化方案.md`、`public/assets/bg-nebula.webp`、`bg-neural-dark.webp`、`og-image.jpeg`（后两项也在 `public/assets/`），以及 `public/assets/beijing/` 中原有的 JPEG。未发现现行页面或构建需要恢复这些文件。旧星云生成脚本、历史设计文档中仍能看到文字引用。
- **设计文档有实际使用方**：`.claude/CLAUDE.md` 明确指定 `design-system/MASTER.md` 和 `design-system/pages/` 为协作入口。若归档旧设计规范，需同时修订该指令并指向新的规范。`docs/ring-gallery-guide.md`、`docs/intro-falling-cards.md` 等虽含旧版牌数，但仍描述现行交互，宜更新对应段落。
- **新素材包单独处理**：`public/assets/廿四有声_诗句版素材与四季示例_v30.zip`（约 123 MiB）及同名解包目录（约 12 MiB）没有当前运行时引用，但包含节气诗句、示例和交接资料，当前均未跟踪。建议保留原件；若只想减小部署体积，可移出 public 归档。两者内容是否完全重复未经验证。
- **开发产物另计**：`.next/`、`.swc/`、`test-results/`、`tsconfig.tsbuildinfo`、依赖目录和缓存不属于旧牌组。清理报告的 166 MiB 只计算旧牌图目录，表示工作树静态文件占用，不代表 Git 历史会等量缩小。

## 四、保留清单

| 路径 | 当前用途 |
| --- | --- |
| `public/assets/24cards/`、`24cards_details/`、`background/`（均位于 `public/assets/`） | 24 张正面和四季牌背、24 张揭牌横图、四季背景。节气卡数据按文件名动态生成 URL。 |
| `src/data/solarTermCards.ts`、`src/components/` 中的画廊、牌环、开场、揭牌、背景和手势组件 | 当前首页的功能链。其中 `CardReveal.tsx` 和横图目录在核查时尚未跟踪。 |
| `src/app/cards/page.tsx`、`src/app/about/page.tsx` | 保证旧入口跳转到首页；删除后已有书签和链接的行为会改变。 |
| `src/app/favicon.ico`、`public/favicon.png`、`public/favicon-16.png`、`public/icon-192.png`、`.env.example` | App Router 图标、显式元数据图标及公开站点 URL 示例。 |
| `public/mediapipe/`、`scripts/sync-mediapipe.mjs`、`src/hooks/useHandSwipe.ts`、`src/lib/` 下的手势逻辑 | 摄像头翻页与捏合揭牌。模型和 WASM 在启用手势时动态加载。 |
| 除旧牌数据测试外的 `__tests__/`、`e2e/`、`scripts/season-image-transformer.mjs` | 当前回归覆盖。最后一个脚本由 Jest 配置直接引用，用于区分四季背景图片。 |

## 五、验证记录

在独立临时副本中排除了上述两组旧代码、图集、旧测试和 prebuild 钩子，使用当前节气素材和现有依赖执行验证。剩余 **5 个 Jest 测试套件、154 个测试全部通过**，TypeScript `tsc --noEmit` 通过。工作区仅新增本审计文档。

本次未执行生产构建和浏览器端到端测试。正式清理后应再运行 `pnpm build`，启动生产服务并运行 `pnpm test:e2e`，重点核对首页选牌、揭牌横图、摄像头手势以及两个旧路由的跳转。
