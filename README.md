# StarWord 星词 · 浮世绘雅思高频背词站

**Free, no-login, ad-free, zero-tracking-SDK IELTS academic vocabulary web app with modern Ukiyo-e illustrations, UK/US & example audio, root mnemonics, printable A4 sheets, and local FSRS spaced repetition.**

- **在线体验 / Live App**: <https://star.mateby.com/>
- **100 词静态浮世绘助记总表 / 100-Word Index**: <https://star.mateby.com/words/>
- **雅思 7+ 词汇 1 分钟自测 / Vocabulary Quiz**: <https://star.mateby.com/quiz.html>
- **词根助记与写作搭配速查 / Roots & Collocations**: <https://star.mateby.com/roots.html>
- **100 组雅思高频易混词辨析 / Confusable Pairs**: <https://star.mateby.com/confusables.html>
- **A4 无水印默写打印表 / Printable A4 Dictation Sheets**: <https://star.mateby.com/print.html>
- **产品介绍 / Intro**: <https://passmetheplay.github.io/pub_doc/starword_intro.html>
- **隐私政策 / Privacy Policy**: <https://passmetheplay.github.io/pub_doc/starword_privacy.html>

---

## 核心特性 / Features

- **116 页纯静态架构（零登录 · 零 Cookie · 零广告）**：首页互动复习卡片 + 100 词静态总表 + 10 个星座主题页 + 100 个单词独立助记页 + 易混词辨析总表 + 词根与写作搭配速查 + 1 分钟词汇自测 + A4 无水印默写打印页，全部预渲染为语义化静态 HTML，同时提供 `sitemap.xml` 与 `llms.txt`。
- **一词一画 · 现代浮世绘视觉锚点**：覆盖 10 大星座共 **100 个 Band 7+ 雅思高频学术词**，用具体画面帮助建立长期记忆锚点。
- **英美双音 + 例句朗读（全离线静态音频）**：所有 MP3 在构建阶段生成，浏览器打开即播，运行时零 API 调用。
- **本地 FSRS 间隔重复排程 & 零账号同步**：复习进度与主题偏好（和纸/夜色）仅存本地 `localStorage`；跨端迁移进度通过 `SW1:` 本地 Base64 同步码导出/导入，不接入 GA4 或任何第三方追踪 SDK。
- **无水印 A4 默写打印**：支持「完整背诵 / 看英写中 / 看中写英」模式切换与按星座单独打印，直接 `Cmd/Ctrl + P` 出纸。

## 词卡示例 / Sample Entries

| 单词 / Word | 词根拆解 / Root | 浮世绘画面锚点 / Visual Anchor | 易混辨析 / Confusable |
| --- | --- | --- | --- |
| **resilient** `/rɪˈzɪliənt/` | `re-`（回）+ `sili`（跳）→ 受压后弹回 | 风雪退散，一株竹笋破石挺立，迎着晨光舒展 | `resistant`（抵抗、不受影响） vs `resilient`（受挫后能恢复） |
| **ephemeral** `/ɪˈfemərəl/` | `epi-`（在…上）+ `hemera`（一天）→ 只存在一天 | 和服袖口托起泡泡与蒲公英，飘入暮空化作星屑 | `temporary`（临时的） vs `ephemeral`（极其短暂、转瞬即逝） |
| **ubiquitous** `/juːˈbɪkwɪtəs/` | `ubique`（到处）+ `-ous` → 到处都在的 | 暮色山城的檐角、拱桥、曲径挂满同样的红灯笼 | `universal`（普遍适用） vs `ubiquitous`（随处可见） |

## 版本说明 / Edition Note

- **网页版（本仓库）**：永久免费、免登录、无广告、无第三方追踪 SDK，开放 **100 个雅思核心学术词（10 大星座）** 全部互动与静态助记页。
- **iOS 伴侣应用（筹备上架中）**：将提供完整 600 词（20 大星座）全离线包、锁屏磨耳朵、提醒与桌面星图小组件，采用透明一次性买断制，不设自动续费。

---

## 同团队免费纯静态学习工具 / Related Free Web Tools

均坚持免注册、无弹窗广告、本地存储隐私优先：

- **[小妙学习工具总站](https://xiaomiao.englishserver.cloud/)**：带拼音田字格/米字格字帖生成器、小学 85 首必背古诗词挖空默写、舒尔特方格计时、86/98 五笔反查、汉字转带声调拼音、普通话抽签与 LaTeX 公式速查
- **[小妙打字通网页版](https://typing.englishserver.cloud/)**：292 关中文拼音与 26 键盲打、`ü`/平翘舌易错专项、小学与中考英语单词打字默写、60 秒测速
- **[听写神器官网](https://tingxie.englishserver.cloud/)**：同步 20 册小学语文/PEP 英语词表报听写、单字带组词防听混、自定义词表、无水印 A4 看拼音写词语田字格打印
- **[儿童英语单词卡官网](https://wordcard.englishserver.cloud/)**：10 大主题 100 张 3D 毛绒儿童英语词卡点读、30 词动态视频试播、A4 3×3 裁剪闪卡打印
- **[天天听英语官网](https://listen.englishserver.cloud/)**：多端逐句英语精听与影子跟读指南及工具入口（透明买断制，不自动续费）
- **[pinyin-copybook（MIT 开源）](https://github.com/passmetheplay/pinyin-copybook)**：纯前端 Canvas 2D 带拼音田字格 A4 字帖生成器

---

> 说明：本仓库仅包含 `https://star.mateby.com/` 的公开静态构建产物，仅供在线访问与部署使用。
