# 学霸帝 Text-to-CAD 项目任务清单

## 项目信息
- **项目名称**: 学霸帝 Text-to-CAD
- **基于项目**: earthtojake/text-to-cad
- **目标平台**: macOS (DMG)
- **核心技术**: Electron, React, Python, build123d, OpenCascade, WASM

## 完成进度

### 第一阶段：项目规划与架构设计 ✅
- [x] 研究参考项目 (earthtojake/text-to-cad)
- [x] 确定技术栈和架构
- [x] 创建项目目录结构
- [x] 编写项目 README

### 第二阶段：基础框架搭建 🔄
- [x] 创建 Electron 主进程 (electron/main.js)
- [x] 创建预加载脚本 (electron/preload.js)
- [x] 配置 package.json (依赖、构建脚本、electron-builder 配置)
- [x] 配置 Vite (vite.config.js)
- [x] 创建 HTML 入口 (index.html)
- [ ] 创建应用图标 (assets/icon.{icns,png})
- [ ] 配置 Python 虚拟环境

### 第三阶段：Python CAD 服务端开发 🔄
- [x] 创建 Flask 服务框架 (python-server/main.py)
- [x] 实现 AI 代码生成接口 (`/api/generate`)
- [x] 实现模型列表接口 (`/api/models`)
- [x] 实现模型导出接口 (`/api/export`)
- [x] 编写 requirements.txt
- [ ] 集成真实 LLM API (OpenAI/Claude)
- [ ] 实现 build123d 代码执行器
- [ ] 实现 STEP/STL/GLB 导出功能
- [ ] 添加错误处理和日志

### 第四阶段：CAD Viewer 中文改造 🔄
- [x] 复制原版 Viewer 代码
- [ ] 翻译界面文字为中⽂
- [ ] 修改标题和 Logo
- [ ] 适配中文路径和文件名
- [ ] 测试 Viewer 功能

### 第五阶段：React 前端开发 🔄
- [x] 创建 React 入口 (src/main.jsx)
- [x] 创建 App 组件 (src/App.jsx)
- [x] 编写全局样式 (src/index.css, src/App.css)
- [x] 创建 CadGeneration 组件
- [x] 创建 ModelViewer 组件
- [x] 创建 ModelList 组件
- [x] 创建 Header 组件
- [x] 实现 useElectronAPI Hook
- [x] 编写 CAD 工具函数 (src/utils/cadUtils.js)
- [x] 编写通用工具函数 (src/utils/helpers.js)
- [ ] 实现模型预览功能
- [ ] 添加加载动画和错误提示
- [ ] 实现文件导出功能
- [ ] 添加设置页面

### 第六阶段：Electron 功能完善 🔄
- [ ] 实现 IPC 通信（前端 <-> 主进程）
- [ ] 添加系统托盘功能
- [ ] 实现文件保存对话框
- [ ] 添加自动更新功能
- [ ] 实现离线模式检测

### 第七阶段：DMG 打包与分发 🔄
- [x] 编写 DMG 构建脚本 (scripts/build-dmg.sh)
- [x] 配置 electron-builder
- [ ] 创建应用图标（icns 格式）
- [ ] 创建 DMG 背景图
- [ ] 签名和公证（Apple Developer ID）
- [ ] 测试 DMG 安装
- [ ] 编写用户手册

### 第八阶段：测试与优化 ⏳
- [ ] 单元测试
- [ ] 集成测试
- [ ] 性能优化
- [ ] UI/UX 优化
- [ ] 文档完善

## 当前任务
**正在执行**: 第四阶段 - CAD Viewer 中文改造
**下一步**: 
1. 翻译 Viewer 界面为中文
2. 测试 Python 服务端
3. 完善前端组件功能

## 技术难点
1. **Python CAD 库集成**: build123d 和 OCP 的依赖较为复杂
2. **WASM 编译**: OpenCascade.js 的编译和集成
3. **DMG 打包**: Python 环境的打包（PyInstaller）
4. **AI 集成**: 自然语言到 build123d 代码的转换精度

## 相关文档
- [项目 README](./README.md)
- [参考项目](https://github.com/earthtojake/text-to-cad)
- [build123d 文档](https://build123d.readthedocs.io/)
- [Electron 文档](https://www.electronjs.org/docs)

## 更新日志
- **2026-06-01**: 初始化项目，完成基础框架搭建
