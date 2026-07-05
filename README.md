# Agnes AI Canvas

受 Leonardo AI Canvas 与 Miora 启发的 Agnes AI 画布式生成平台。

## 技术栈

- **前端**: React 18 + TypeScript + Tailwind CSS + shadcn/ui + React-Konva + Zustand
- **后端**: Node.js + Express + SQLite (node-sqlite3-wasm)
- **AI 模型**: Agnes API (`agnes-image-2.1-flash`, `agnes-video-v2.0`)

## 功能特性

- 无限画布：拖拽平移、滚轮缩放（10%-500%）、点阵网格背景
- 左侧工具栏：选择(V)、框选(R)、手型(H)、缩放控制、卡片列表
- 生成卡片：代表一个图/视频生成任务，支持 idle/generating/completed/failed 状态
- 右侧属性面板：Prompt、Negative Prompt、图片/视频参数、参考图、关键帧
- 顶部栏：项目名称、新建/保存项目、导出 ZIP、设置 Agnes API Key
- 后端加密存储 API Key，前端永不接触真实 Key

## 快速开始

### 环境要求

- Node.js >= 18
- npm 或 pnpm

### 安装依赖

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 配置后端

在后端目录创建 `.env`：

```env
PORT=3001
NODE_ENV=development
DATABASE_URL=./data/agnes.db
AGNES_KEY_SECRET=你的加密密钥至少32字节长度
```

生成强密钥：

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 启动开发服务器

```bash
# 终端 1：启动后端
cd backend
npm run dev

# 终端 2：启动前端
cd frontend
npm run dev
```

前端默认地址：`http://localhost:5173`
后端默认地址：`http://localhost:3001`

### 设置 Agnes API Key

打开前端页面后，点击顶部栏「设置 Key」，输入你的 Agnes API Key。Key 会在后端加密后存入 SQLite。

## 生产部署

使用 Docker Compose：

```bash
# 设置加密密钥环境变量
export AGNES_KEY_SECRET=你的加密密钥至少32字节长度

# 构建并启动
docker-compose up -d --build
```

访问：`http://localhost:5173`

## 项目结构

```
.
├── backend/
│   ├── src/
│   │   ├── index.ts          # Express 入口
│   │   ├── config.ts         # 环境变量与 AES 加密
│   │   ├── db.ts             # SQLite  schema
│   │   ├── agnes.ts          # Agnes API 封装
│   │   └── routes/
│   │       ├── projects.ts   # 项目管理
│   │       ├── cards.ts      # 卡片与生成
│   │       └── uploads.ts    # 文件上传
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── store/            # Zustand store
│   │   ├── components/       # UI 组件
│   │   ├── lib/              # API 与工具
│   │   └── hooks/
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── README.md
```

## 核心接口

- `POST /api/projects` - 创建项目
- `GET /api/projects/:id` - 加载项目及卡片
- `PUT /api/projects/:id/api-key` - 设置加密 API Key
- `POST /api/projects/:id/cards` - 创建卡片
- `POST /api/projects/:id/cards/:cardId/generate` - 触发生成
- `POST /api/upload` - 上传参考图

## 注意事项

- Agnes API Key 属于敏感信息，请仅通过前端设置面板输入，由后端加密存储。
- 视频生成采用异步模式：后端返回 video_id 后后台轮询，前端每 3 秒刷新卡片状态。
- 导出 ZIP 仅包含状态为 completed 的图片卡片。
