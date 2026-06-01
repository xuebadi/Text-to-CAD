# 📐 学霸帝 Text-to-CAD

中文版 AI 驱动 CAD 生成工具——从自然语言描述到精确 CAD 模型。

基于 [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) 项目架构改造，
底层使用 **build123d** (Python CAD 库) + **OpenCascade** (WASM 引擎)，
通过 Electron 打包为 macOS DMG 应用。

## ✨ 核心特性

- 🗣️ **中文自然语言 → CAD**: 输入中文描述，AI 自动生成精确 CAD 模型
- ⚡ **WASM 本地渲染**: OpenCascade 内核以 WASM 运行在浏览器中，无需后端服务
- 📦 **多格式导出**: STEP (精确CAD)、STL (3D打印)、GLB (网页预览)
- 🎨 **内置3D查看器**: 实时预览、轨道旋转、多视角切换
- 🤖 **多 AI 后端**: OpenAI / Claude / 本地 Ollama / 离线规则引擎
- 🇨🇳 **全中文界面**: 中文化操作界面和提示
- 🔌 **离线可用**: 核心建模功能完全在本地运行

## 🏗️ 架构

```
┌─────────────────────────────────────────────┐
│              Electron Shell                  │
│  ┌──────────────┐  ┌─────────────────────┐  │
│  │  React UI    │  │  CadViewer (Three.js)│  │
│  │  (中文界面)   │  │  3D实时预览          │  │
│  └──────┬───────┘  └──────────▲───────────┘  │
│         │                     │              │
│  ┌──────▼─────────────────────┴───────────┐  │
│  │           WASM CAD 引擎                 │  │
│  │  ┌─────────────┐  ┌──────────────────┐ │  │
│  │  │  代码生成器  │  │  OpenCascade.js  │ │  │
│  │  │  (AI/规则)  │──│  (WASM BRep 内核) │ │  │
│  │  └─────────────┘  └──────────────────┘ │  │
│  │           Build123d Transpiler          │  │
│  │     (Python代码 → OC.js API 调用)       │  │
│  └────────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
```

### 关键设计决策

| 决策 | 原因 |
|------|------|
| OpenCascade.js (WASM) 而非 Python 后端 | 无需打包 Python 运行时，DMG 体积极小，无需服务进程 |
| build123d 代码转译而非 Pyodide | Pyodide 加载 >50MB，且 OCP (OpenCascade Python 绑定) 无法在 WASM 中运行 |
| 内置规则引擎 + AI API | 离线可用，同时支持远程 LLM 提升生成质量 |
| Electron 而非 Tauri | opencascade.js 需要完整的 WebGL + WASM 支持，Electron 的 Chromium 内核兼容性最佳 |

## 📂 目录结构

```
xuebadi-text-to-cad/
├── electron/           # Electron 主进程
│   ├── main.js         # 窗口管理、IPC、文件系统
│   └── preload.js      # 安全的 IPC 桥接
├── src/
│   ├── cad/
│   │   ├── engine.js   # WASM CAD 引擎 (OpenCascade.js 封装)
│   │   └── generator.js # AI 代码生成器 (OpenAI/Claude/Ollama/离线)
│   ├── components/
│   │   └── CadViewer.jsx # Three.js 3D 查看器
│   ├── App.jsx         # 主界面
│   ├── App.css         # 样式
│   └── main.jsx        # React 入口
├── assets/             # 图标、DMG 背景
├── scripts/
│   ├── build-dmg.sh    # DMG 构建脚本
│   └── dev-start.sh    # 开发启动脚本
├── index.html          # HTML 入口
├── package.json        # 依赖与构建配置
└── vite.config.js      # Vite 构建配置
```

## 🚀 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9
- macOS 12+ (Monterey 及以上)

### 安装依赖

```bash
cd xuebadi-text-to-cad
npm install
```

### 开发模式

```bash
# 方式1：使用脚本
./scripts/dev-start.sh

# 方式2：手动启动
npm run dev
```

访问 http://localhost:5173 即可使用。

### 构建 DMG

```bash
./scripts/build-dmg.sh
```

DMG 文件输出到 `release/` 目录。

## 🤖 AI 配置

### 离线模式（默认）
无需任何配置，使用内置规则引擎，支持基础几何体（方块、圆柱、球体）和布尔运算。

### OpenAI / 兼容 API
在设置中填入：
- API 密钥
- 模型名 (gpt-4 / deepseek-chat 等)
- API 地址 (支持自定义)

### Claude
- Anthropic API 密钥
- 模型名 (claude-sonnet-4-20250514)

### 本地 LLM (Ollama)
```bash
# 安装 Ollama
brew install ollama

# 拉取模型
ollama pull qwen2.5-coder:7b

# 启动服务
ollama serve
```

## 🔧 技术栈

| 组件 | 技术 | 版本 |
|------|------|------|
| 桌面框架 | Electron | 33+ |
| 前端框架 | React | 18+ |
| 构建工具 | Vite | 5+ |
| CAD 内核 | OpenCascade.js (WASM) | 2.0 beta |
| 3D 渲染 | Three.js | 0.170+ |
| 代码生成 | OpenAI / Claude / Ollama | - |

## ⚠️ 已知限制

1. **build123d 代码转译器**目前只支持基础 API（Box, Cylinder, Sphere, Cone, 布尔运算, Pos 平移），
   不支持 Builder Mode、草图、高级特征操作
2. **OpenCascade.js** WASM 包约 15-30MB，首次加载需要几秒钟
3. **复杂模型**的 WASM 执行性能约为原生 Python 的 60-80%
4. **DMG 签名**需要 Apple Developer ID（未签名版本可正常运行但会触发 Gatekeeper 警告）

## 🙏 致谢

- [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) - 原始项目架构和 CAD Agent Skills 设计
- [gumyr/build123d](https://github.com/gumyr/build123d) - Python CAD 建模库
- [OpenCascade.js](https://ocjs.org/) - OpenCascade WASM 编译版
- [Three.js](https://threejs.org/) - WebGL 3D 渲染引擎

## 📄 许可证

MIT License
