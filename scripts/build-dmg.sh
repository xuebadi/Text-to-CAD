#!/bin/bash
# ==================== 学霸帝 Text-to-CAD DMG 构建脚本 ====================
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

echo "📐 学霸帝 Text-to-CAD - DMG 构建脚本"
echo "======================================"

# 检查 Node.js
if ! command -v node &>/dev/null; then
  echo "❌ 未找到 Node.js，请先安装 Node.js >= 18"
  exit 1
fi

NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  echo "❌ Node.js 版本过低 (当前: $(node -v))，需要 >= 18"
  exit 1
fi

echo "✅ Node.js $(node -v)"

# 安装依赖
if [ ! -d "node_modules" ]; then
  echo "📦 安装依赖..."
  npm install
fi

# 构建前端
echo "🔨 构建 React 前端..."
npx vite build

# 构建 Electron 应用
echo "📦 构建 Electron DMG..."
npx electron-builder --mac

echo ""
echo "✅ 构建完成！"
echo "📂 DMG 文件位于: $PROJECT_DIR/release/"
echo ""
echo "安装方式："
echo "  1. 双击 DMG 文件"
echo "  2. 将「学霸帝Text-to-CAD」拖入 Applications 文件夹"
echo "  3. 从 Launchpad 或 Applications 启动"
