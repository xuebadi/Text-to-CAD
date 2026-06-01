#!/bin/bash
# 开发环境快速启动
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

echo "📐 学霸帝 Text-to-CAD - 开发模式"
echo "================================="

# 安装依赖
if [ ! -d "node_modules" ]; then
  echo "📦 安装依赖..."
  npm install
fi

echo "🚀 启动开发服务器..."
echo "   前端: http://localhost:5173"
echo "   按 Ctrl+C 退出"
echo ""

npx concurrently \
  "npx vite" \
  "npx wait-on http://localhost:5173 && npx electron ."
