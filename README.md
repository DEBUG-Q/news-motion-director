# News Motion Director · 一口气生成口播资讯视频

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Agent Skills](https://img.shields.io/badge/Agent_Skill-Cross--Platform-059669.svg)](#二安装方式兼容主流-agent)
[![Remotion](https://img.shields.io/badge/Renderer-Remotion_9:16-163A5F.svg)](#三核心特性)

**一套面向 9:16 竖屏口播资讯短视频（财经、楼市、宏观、科技、政策解读）的跨 Agent 动效导演 Skill。**

告别深紫霓虹的“AI 幻灯片感”和生硬的 PPT 翻页——基于 **极简冷灰白财经报刊美学 + 同一空间连续演进导演思维 + 真实音频时间戳锚定 + 强制关键帧视觉自检闭环**，让 AI 真正像专业财经视频编导一样，把你的口播音频、研报图表、片区地图和政策公告一口气渲染成 `1080×1920` 高清动效短视频。

---

## 一、核心设计哲学

- **80% 极简财经报刊骨架**：冷灰白纸面（`#F5F8FA → #EBEEF2`）、左对齐大号矢量汉字、极简 hairline 分割线、原件证据图自然融合（默认保留机构水印与极简署名）。
- **20% 点睛手绘与钞票体感**：每屏克制使用亮黄手绘 SVG 批注（下划线 / 椭圆 / 删除线），把冰冷的百分比翻译成大众秒懂的真金白银（如“挂价 300 万，平均直接砍掉 30 万”）。
- **同一空间连续演进（拒绝 PPT 翻页）**：讲过的数据不凭空消失，而是压暗退后成为参照；原图在同框内平滑摇镜、收束为证据条；焦点转移始终唯一。
- **严守商业交付洁癖红线**：
  - 严禁用 AI 生图生成汉字（强制加载本机 **阿里巴巴普惠体 3.0** / **思源黑体** 等免费商用矢量字体）；
  - 默认零内嵌字幕（方便进剪映二创或叠平台字幕）、零生硬英文副标、零顶部进度条与多余角标；
  - 渲染全片前必须先导出关键帧 PNG 做视觉自检（查红框对齐、撞字、视觉重心、地图白边）。

---

## 二、安装方式（兼容主流 Agent）

本 Skill 遵循通用 Agent Skills 目录规范，无任何平台专有工具硬编码，原生兼容 **Codex、Claude Code、WorkBuddy、Antigravity、DeepSeek Harness** 等主流 Agent。

### 方式 1：全局安装到 `~/.agents/skills/`（推荐）
```bash
git clone https://github.com/debug-q/news-motion-director.git ~/.agents/skills/news-motion-director
```

### 方式 2：同步给 Claude Code（软链复用同一份源码）
```bash
mkdir -p ~/.claude/skills
ln -s ~/.agents/skills/news-motion-director ~/.claude/skills/news-motion-director
```

### 方式 3：前置环境依赖
- **Node.js**（`>= 20`）与 **FFmpeg**（用于音频时长检测与 Remotion 视频编码）；
- **免费商用中文字体**：推荐本机安装 [阿里巴巴普惠体 3.0](https://fonts.alibabagroup.com/) 或 思源黑体（Noto Sans SC）。

---

## 三、内置 6 大通用动效母版（0.1 Beta）

| 编号 | 母版名称 | 典型适用场景 |
| :---: | :--- | :--- |
| **01** | **巨型单色结论字 + 反向标尺** | 开场 3 秒反常识钩子、核心观点直给 |
| **02** | **原表精准红框 + 局部抽离大字 + 体感换算** | 研报/统计表格关键行框选、金额体感翻译 |
| **03** | **原图向上摇镜 + 极简红点时间轴** | 多月/多年连续走势变化、拐点揭示 |
| **04** | **原表证据条 + 纵向哑铃分化图 + 极简算式** | 两类对象反向分化（一缩一扩）、公式推导 |
| **05** | **无白边雷达扫光 + 点按涟漪片区地图** | 城市片区热力图、多区域涨跌巡检 |
| **06** | **双官方公告红框 & 实景/成交双层卡** | 政策解读、旧改土拍公告、个盘成交复盘 |

---

## 四、使用方式（3 种入口）

直接向你的 Agent 发起指令即可自动触发：

1. **只有主题/草稿**：
   > “用 `news-motion-director` 帮我把这段财经资讯草稿按口播爆款结构润色，先给我纯文本提词器稿子。”
2. **已有音频 + 字幕 + 原图（一步出片）**：
   > “用 `news-motion-director` 制作一条 9:16 竖屏资讯视频：音频 `/path/to/voice.mp3`，字幕 `/path/to/voice.srt`，图表素材 `/path/to/chart1.png`、`/path/to/map.png`。”
3. **可选高级参数**：
   - 画幅切换：默认 `1080×1920`（`30fps`），可指定 `864×1536`；
   - 透明通道导出：可指定输出 `ProRes 4444` 透明 `.mov` 进剪映叠真人出镜；
   - 个人 IP 圆框：提供头像图或口播小视频路径则自动启用左上角圆形 PiP，不提供则隐藏。

---

## 五、目录结构

```text
news-motion-director/
├── SKILL.md                           # 核心跨 Agent 导演工作流与强制红线
├── README.md                          # 中文使用说明
├── LICENSE                            # MIT 开源协议
├── references/
│   ├── director-rules.md              # 连续空间、焦点转移、语义→动效映射规则
│   ├── visual-spec.md                 # 冷灰白极简报刊色板、光学重心与字体回退规范
│   └── visual-qa-checklist.md         # 渲染前 6 项强制样帧视觉自检清单
└── templates/
    ├── design-tokens.ts               # Remotion 通用色板与舞台常量
    ├── primitives.tsx                 # 6 大通用动效原语组件库
    └── storyboard.example.json        # 脱敏分镜 JSON 示例
```

---

## 六、合规与免责声明

- 本项目采用 [MIT License](LICENSE) 开源，仅提供通用口播资讯视频的导演方法论与 Remotion 动效组件规范；
- 严禁使用本工具伪造任何机构数据或篡改官方公告；引用第三方研报、数据图表时默认保留原机构署名与水印；
- 使用者应自行确保所加载字体、背景音乐、肖像及新闻素材具备合法使用权。
