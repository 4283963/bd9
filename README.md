# 激流回旋 3D 模拟训练监控系统

国家队皮划艇运动员陆地训练用的激流回旋实景 3D 模拟训练监控系统。

## 项目架构

```
┌─────────────────────────────────────────────────────────────┐
│                        测功仪设备                            │
│  （每隔0.5秒发送左/右桨力度、桨频数据）                        │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTP POST
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                    Go 数据网关 (端口 8080)                   │
│  ┌─────────────────┐  ┌─────────────────┐  ┌───────────────┐ │
│  │  HTTP 接收层    │  │  数据处理层     │  │ WebSocket 推送│ │
│  └─────────────────┘  └────────┬────────┘  └───────┬───────┘ │
│                                │                    │         │
└────────────────────────────────┼────────────────────┼─────────┘
                                 │                    │
                                 ▼                    ▼
┌─────────────────────────────────────────────────────────────┐
│                    Redis 缓存 (端口 6379)                    │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  latest: 最新数据  │  history: 历史记录  │  Pub/Sub     │  │
│  └────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 │ WebSocket (ws://localhost:8080/api/ws)
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                 React 前端 (端口 5173)                       │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Three.js 3D 场景: 峡谷、激流、小艇、水花特效            │  │
│  │  数据面板: 实时显示力度、桨频、速度、阻力                │  │
│  │  物理引擎: 根据桨力计算前进速度和转向                    │  │
│  └────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 技术栈

### 后端
- **Go 1.21+** - 高性能数据网关
- **Echo** - HTTP 框架
- **Gorilla WebSocket** - WebSocket 通信
- **go-redis/v8** - Redis 客户端
- **Redis 7+** - 数据缓存和 Pub/Sub

### 前端
- **React 18** - UI 框架
- **Three.js** - 3D 渲染引擎
- **@react-three/fiber** - Three.js React 渲染器
- **@react-three/drei** - Three.js 常用组件库
- **Zustand** - 状态管理
- **Vite** - 构建工具
- **TypeScript** - 类型安全

## 项目目录结构

```
bd9/
├── backend/                          # Go 后端
│   ├── cmd/
│   │   └── server/
│   │       └── main.go              # 服务入口
│   ├── internal/
│   │   ├── gateway/
│   │   │   ├── hub.go               # WebSocket 集线器
│   │   │   └── handler.go           # HTTP/WebSocket 处理器
│   │   └── models/
│   │       └── paddle.go            # 划桨数据模型
│   ├── pkg/
│   │   └── redis/
│   │       └── client.go            # Redis 客户端
│   ├── Dockerfile
│   ├── go.mod
│   ├── go.sum
│   └── .env
├── frontend/                         # React 前端
│   ├── src/
│   │   ├── components/
│   │   │   ├── DataPanel.tsx        # 数据监控面板
│   │   │   └── ManualControl.tsx    # 手动控制面板
│   │   ├── hooks/
│   │   │   └── useWebSocket.ts      # WebSocket Hook
│   │   ├── store/
│   │   │   └── useSimulationStore.ts # Zustand 状态
│   │   ├── three/
│   │   │   ├── CanyonTerrain.tsx    # 峡谷地形
│   │   │   ├── WaterSurface.tsx     # 激流水面
│   │   │   ├── KayakBoat.tsx        # 皮划艇模型
│   │   │   ├── BoatPhysics.tsx      # 物理运动引擎
│   │   │   └── RaceCourse.tsx       # 赛道主场景
│   │   ├── types/
│   │   │   └── paddle.ts            # 类型定义
│   │   ├── main.tsx                 # 入口文件
│   │   └── vite-env.d.ts
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env
├── scripts/
│   ├── start_all.sh                 # 一键启动脚本
│   └── send_paddle_data.py          # 测试数据模拟器
├── docker-compose.yml               # Docker 编排
└── README.md
```

## 快速开始

### 方式一：Docker 一键启动（推荐）

```bash
# 启动所有服务（Redis + Go网关 + 前端）
./scripts/start_all.sh

# 停止服务
./scripts/start_all.sh --stop

# 查看日志
./scripts/start_all.sh --logs
```

### 方式二：本地开发启动

```bash
# 1. 启动 Redis 和 Go 网关（本地模式）
./scripts/start_all.sh --local --backend &

# 2. 启动前端
cd frontend
npm install
npm run dev
```

### 方式三：仅启动前端（使用内置模拟）

```bash
cd frontend
npm install
npm run dev
```

然后在前端页面右上角启用"手动控制"，即可模拟划桨数据。

## API 接口

### 发送划桨数据

```http
POST /api/paddle
Content-Type: application/json

{
  "left_force": 35.5,
  "right_force": 34.8,
  "frequency": 2.5,
  "athlete_id": "athlete_001"
}
```

**响应:**
```json
{
  "status": "ok",
  "metric": {
    "left_force": 35.5,
    "right_force": 34.8,
    "frequency": 2.5,
    "average_force": 35.15,
    "force_balance": 0.98,
    "velocity": 5.27,
    "angular_velocity": 0.056,
    "water_resistance": 69.6,
    "timestamp": 1717209600000,
    "athlete_id": "athlete_001"
  }
}
```

### 获取最新数据

```http
GET /api/paddle/:athleteId
```

### WebSocket 实时推送

```
ws://localhost:8080/api/ws
```

推送数据格式与上述 `metric` 字段相同。

### 健康检查

```http
GET /api/health
```

## 测试数据模拟

使用 Python 脚本发送模拟数据：

```bash
# 持续发送随机数据（每0.5秒一次）
python3 scripts/send_paddle_data.py

# 持续发送 60 秒
python3 scripts/send_paddle_data.py --duration 60

# 发送单条指定数据
python3 scripts/send_paddle_data.py --single --left 50 --right 20 --freq 3

# 指定运动员ID
python3 scripts/send_paddle_data.py --athlete athlete_001
```

## 功能特性

### 3D 场景
- ✅ 程序化生成的峡谷地形（500米长赛道）
- ✅ 动态激流水面（波浪、泡沫、流向线）
- ✅ 皮划艇模型（船体、船桨、座位）
- ✅ 20个赛道门标（顺流/逆流）
- ✅ 实时水花粒子特效
- ✅ 跟随摄像机
- ✅ 真实物理光照和阴影

### 物理运动
- ✅ 根据左右桨力度差计算转向
- ✅ 根据平均力度计算前进速度
- ✅ 水流阻力计算
- ✅ 船体倾斜（侧倾、俯仰）
- ✅ 惯性和阻尼效果
- ✅ 河岸碰撞检测

### 水花颜色系统
- 阻力 < 100N：蓝色水花（低阻力）
- 阻力 100-300N：蓝绿色渐变（中等阻力）
- 阻力 > 300N：绿色水花（高阻力）
- 水花喷射强度与阻力成正比

### 数据监控
- ✅ 实时左/右桨力度显示
- ✅ 桨频（Hz）显示
- ✅ 力量平衡指数
- ✅ 船速（km/h）显示
- ✅ 水流阻力数值（带颜色指示）
- ✅ 位置坐标和航向角
- ✅ WebSocket 连接状态
- ✅ 水花颜色强度指示条

## 数据流转说明

1. **数据采集**: 测功仪每 500ms 发送一次 HTTP POST 请求到 `/api/paddle`
2. **数据处理**: Go 网关计算速度、角速度、阻力等物理指标
3. **数据存储**: 通过 Redis 事务管道原子写入：
   - `paddle:latest:{athlete_id}` - 最新数据（5分钟过期）
   - `paddle:history:{athlete_id}` - 最近1000条历史
   - `PUBLISH paddle_updates` - 发布更新通知
4. **实时推送**: 
   - HTTP 处理器直接通过 WebSocket 推送给前端
   - Redis 订阅者监听 Pub/Sub，确保多实例部署时数据同步
5. **前端渲染**: 
   - WebSocket 接收数据更新状态
   - 物理引擎每帧更新小艇位置和姿态
   - Three.js 渲染 3D 场景和水花特效

## 环境变量

### 后端 (.env)
```env
REDIS_ADDR=localhost:6379
REDIS_PASSWORD=
REDIS_DB=0
SERVER_PORT=8080
```

### 前端 (.env)
```env
VITE_WS_URL=ws://localhost:8080/api/ws
VITE_API_URL=http://localhost:8080/api
```

## 系统要求

- Docker 20.10+
- Docker Compose 2.0+
- Go 1.21+（本地开发）
- Node.js 18+（本地开发）
- Python 3.8+（测试脚本）

## 端口说明

| 服务 | 端口 | 说明 |
|------|------|------|
| Redis | 6379 | 数据缓存 |
| Go Gateway | 8080 | HTTP API + WebSocket |
| Frontend | 5173 | React 前端 |

## License

MIT
