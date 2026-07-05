# Agnes AI Canvas

受 Leonardo AI Canvas 与 Miora 启发的 Agnes AI 画布式生成平台。在无限画布上框选区域、输入 Prompt，即可生成图片或视频，并以卡片形式组织和管理生成结果。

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
- 卡片连接：可把已完成的图片卡片连向其他卡片作为参考图

## 环境要求

- Node.js >= 18
- npm 或 pnpm
- 一个有效的 Agnes AI API Key（从 [Agnes AI](https://agnes-ai.com/) 获取）

## 下载与安装

```bash
# 克隆仓库
git clone https://github.com/care-about/Agnes-AI-Canvas.git
cd Agnes-AI-Canvas

# 安装后端依赖
cd backend && npm install

# 安装前端依赖
cd ../frontend && npm install
```

## 环境配置

在后端目录创建 `.env` 文件：

```bash
cd backend
cp .env.example .env
```

编辑 `.env`，填入一个至少 32 字节的 `AGNES_KEY_SECRET`：

```env
PORT=3001
NODE_ENV=development
DATABASE_URL=./data/agnes.db

# 用于加密存储 Agnes API Key，必须 >= 32 字节
AGNES_KEY_SECRET=
```

生成强密钥：

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

把生成的字符串填到 `AGNES_KEY_SECRET=` 后面。**请务必保管好这个密钥**，不要提交到 Git。

## 启动项目

### 方式一：一键脚本

Windows：

```bash
start-dev.bat
```

macOS / Linux / Git Bash：

```bash
./start-dev.sh
```

> 脚本不会帮你设置 `AGNES_KEY_SECRET`，请提前写在 `backend/.env` 里或导出到环境变量。

### 方式二：手动启动

终端 1（后端）：

```bash
cd backend
npm run dev
```

终端 2（前端）：

```bash
cd frontend
npm run dev
```

### 访问地址

- 前端：`http://localhost:5175`
- 后端：`http://localhost:3001`

## 使用教程

### 1. 设置 Agnes API Key

打开前端页面后，点击顶部栏右侧的「设置 Key」，输入你的 Agnes API Key。Key 会在后端使用 `AGNES_KEY_SECRET` 加密后存入 SQLite，前端不会保存真实 Key。

### 2. 创建生成卡片

- 点击左侧工具栏的「框选工具（R）」。
- 在画布上拖拽，画出一个矩形区域，即创建一个生成卡片。
- 也可以直接双击画布空白处，自动创建一个默认大小的卡片。

### 3. 编辑卡片属性

- 单击选中卡片，右侧属性面板会展开。
- 输入 **Prompt** 和可选的 **Negative Prompt**。
- 切换类型：
  - **Image**：选择尺寸（1024×1024、1024×768 等），可上传参考图做图生图。
  - **Video**：选择时长（5 秒 / 10 秒），可上传参考图做图生视频；开启「关键帧模式」后可上传起始关键帧（和可选的结束关键帧）。

### 4. 生成内容

点击右侧属性面板底部的「生成」按钮。卡片边框会变为黄色呼吸效果表示生成中，完成后会显示图片或视频封面。

- 图片生成是同步返回。
- 视频生成是异步任务：后端返回 `video_id` 后自动轮询，卡片状态会自动更新。

### 5. 画布操作

| 操作 | 方式 |
|------|------|
| 平移画布 | 选择左侧「手型工具（H）」后拖拽；或按住 `Ctrl` / `Cmd` 临时拖拽 |
| 缩放 | 鼠标滚轮 |
| 选中卡片 | 单击 |
| 移动卡片 | 拖拽卡片 |
| 调整大小 | 拖拽卡片四角的控制点 |
| 删除卡片 | 选中后按 `Delete` 或点击工具栏删除按钮 |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Y` |

### 6. 卡片连接

- 选择左侧「连接工具」。
- 从一个已完成的图片卡片中心拖拽到另一个卡片，即可建立连接。
- 被指向的卡片生成时，会自动把来源卡片的完成图作为参考图。

### 7. 导出结果

点击顶部栏「导出」，会将所有状态为 `completed` 的图片和视频打包成 ZIP 下载。

### 8. 保存 / 加载项目

- **保存**：点击顶部栏「保存」，当前所有卡片和连接会存入 SQLite。
- **加载**：点击顶部栏「打开」，选择历史项目加载。

## 生产部署（Docker）

```bash
# 设置加密密钥环境变量
export AGNES_KEY_SECRET=你的加密密钥至少32字节长度

# 构建并启动
docker-compose up -d --build
```

访问：`http://localhost:5175`

## 项目结构

```
.
├── backend/
│   ├── src/
│   │   ├── index.ts          # Express 入口
│   │   ├── config.ts         # 环境变量与 AES 加密
│   │   ├── db.ts             # SQLite schema
│   │   ├── agnes.ts          # Agnes API 封装
│   │   ├── videoPoller.ts    # 视频异步轮询
│   │   └── routes/
│   │       ├── projects.ts   # 项目管理
│   │       ├── cards.ts      # 卡片与生成
│   │       ├── connections.ts# 卡片连接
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
├── start-dev.bat
├── start-dev.sh
└── README.md
```

## 核心接口

- `POST /api/projects` - 创建项目
- `GET /api/projects/:id` - 加载项目及卡片
- `PUT /api/projects/:id/api-key` - 设置加密 API Key
- `POST /api/projects/:id/cards` - 创建卡片
- `POST /api/projects/:id/cards/:cardId/generate` - 触发生成
- `GET /api/projects/:id/cards/:cardId/download-image` - 代理下载图片（绕过 CORS）
- `GET /api/projects/:id/cards/:cardId/download-video` - 代理下载视频（绕过 CORS）
- `POST /api/upload` - 上传参考图

## 注意事项

- Agnes API Key 属于敏感信息，请仅通过前端设置面板输入，由后端加密存储。
- `AGNES_KEY_SECRET` 是加密密钥，**永远不要提交到 Git**。已通过 `.gitignore` 忽略 `.env` 文件。
- 如果更换了 `AGNES_KEY_SECRET`，之前保存的 API Key 将无法解密，需要在前端重新设置。
- 视频生成采用异步模式：后端返回 `video_id` 后后台轮询，前端会自动刷新卡片状态。
- 导出 ZIP 包含状态为 `completed` 的图片和视频卡片。
