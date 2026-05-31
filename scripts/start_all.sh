#!/bin/bash

set -e

echo "=========================================="
echo "  激流回旋 3D 模拟训练监控系统 - 启动脚本"
echo "=========================================="
echo ""

check_docker() {
    if ! command -v docker &> /dev/null; then
        echo "❌ Docker 未安装，请先安装 Docker"
        exit 1
    fi
    if ! command -v docker-compose &> /dev/null; then
        echo "❌ Docker Compose 未安装，请先安装 Docker Compose"
        exit 1
    fi
    echo "✅ Docker 环境检查通过"
}

check_go() {
    if ! command -v go &> /dev/null; then
        echo "❌ Go 未安装，请先安装 Go 1.21+"
        exit 1
    fi
    echo "✅ Go 环境检查通过"
}

check_node() {
    if ! command -v node &> /dev/null; then
        echo "❌ Node.js 未安装，请先安装 Node.js 18+"
        exit 1
    fi
    if ! command -v npm &> /dev/null; then
        echo "❌ npm 未安装"
        exit 1
    fi
    echo "✅ Node.js 环境检查通过"
}

start_docker_services() {
    echo ""
    echo "🚀 启动 Redis 和 Go 网关服务..."
    docker-compose up -d --build

    echo ""
    echo "⏳ 等待服务就绪..."
    for i in {1..30}; do
        if curl -s http://localhost:8080/api/health | grep -q "ok"; then
            echo "✅ Go 网关服务已就绪"
            break
        fi
        if [ $i -eq 30 ]; then
            echo "❌ 服务启动超时，请检查日志"
            docker-compose logs
            exit 1
        fi
        sleep 1
    done
}

start_frontend() {
    echo ""
    echo "📦 安装前端依赖..."
    cd frontend
    if [ ! -d "node_modules" ]; then
        npm install
    fi

    echo ""
    echo "🎨 启动前端开发服务器..."
    echo "   前端地址: http://localhost:5173"
    echo ""
    npm run dev
}

start_local_backend() {
    echo ""
    echo "🔧 启动本地 Redis (使用 Docker)..."
    docker-compose up -d redis

    echo ""
    echo "⏳ 等待 Redis 就绪..."
    for i in {1..15}; do
        if docker exec kayak-redis redis-cli ping | grep -q "PONG"; then
            echo "✅ Redis 已就绪"
            break
        fi
        sleep 1
    done

    echo ""
    echo "🚀 启动 Go 网关 (本地)..."
    cd backend
    go mod tidy
    go run ./cmd/server/main.go &
    BACKEND_PID=$!

    echo ""
    echo "⏳ 等待网关就绪..."
    for i in {1..15}; do
        if curl -s http://localhost:8080/api/health | grep -q "ok"; then
            echo "✅ Go 网关已就绪 (PID: $BACKEND_PID)"
            break
        fi
        sleep 1
    done

    cd ..
}

show_help() {
    echo ""
    echo "用法: $0 [选项]"
    echo ""
    echo "选项:"
    echo "  --docker      使用 Docker 启动所有服务 (默认)"
    echo "  --local       本地启动后端服务 (需要 Go 环境)"
    echo "  --backend     仅启动后端服务"
    echo "  --frontend    仅启动前端服务"
    echo "  --stop        停止所有 Docker 服务"
    echo "  --logs        查看服务日志"
    echo "  --help        显示此帮助信息"
    echo ""
}

stop_services() {
    echo ""
    echo "🛑 停止所有 Docker 服务..."
    docker-compose down
    echo "✅ 服务已停止"
    exit 0
}

show_logs() {
    docker-compose logs -f
    exit 0
}

MODE="docker"
ONLY=""

for arg in "$@"; do
    case $arg in
        --docker) MODE="docker" ;;
        --local) MODE="local" ;;
        --backend) ONLY="backend" ;;
        --frontend) ONLY="frontend" ;;
        --stop) stop_services ;;
        --logs) show_logs ;;
        --help) show_help; exit 0 ;;
        *) echo "未知选项: $arg"; show_help; exit 1 ;;
    esac
done

check_docker

if [ "$ONLY" = "frontend" ]; then
    check_node
    start_frontend
    exit 0
fi

if [ "$ONLY" = "backend" ]; then
    if [ "$MODE" = "docker" ]; then
        start_docker_services
        docker-compose logs -f
    else
        check_go
        start_local_backend
        wait
    fi
    exit 0
fi

if [ "$MODE" = "docker" ]; then
    start_docker_services
    check_node
    start_frontend
else
    check_go
    check_node
    start_local_backend
    start_frontend
fi
