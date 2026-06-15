# viz-mono

团队沉淀的地理可视化工具集，包含数据处理工具集、前端图层 SDK 、资源描述规范三个子包以及一个纯前端的图层资源浏览器应用。

![demo](./archive/image.png "demo")

## 架构

```
viz-mono/
├── packages/
│   ├── viz-schema      # 数据描述规范：负责可视化资源与可视化图层的绑定，包含类型定义、校验、默认值
│   ├── viz-core        # 基于 Mapbox CustomLayer 的前端图层 SDK
│   └── viz-builder/
│       ├── hydro-bin-builder  # 构建流场可视化资源
│       ├── terrain-builder    # 构建TerrainRGB瓦片
│       └── enc-builder        # 构建携带样式信息的电子海图数据库以及矢量瓦片
└── apps/
    └── viz-browser     # 图层资源浏览器，通过 URL 加载图层预览
```

## 工作流

数据处理工具在输出目录生成 `description.json`，前端通过该文件自动加载对应图层：

```
viz-builder（生产数据）
    ↓ 输出 description.json + 资源文件
http-server（原地托管）
    ↓
viz-browser（填入 URL，即时预览）
```

## 目前支持图层

| 类型 | 说明 | 数据来源 |
|------|------|----------|
| `SCREEN_FLOW` | 屏幕空间粒子流场 | hydro-bin-builder |
| `EULER_FLOW`  | 屏幕空间箭头流场  | hydro-bin-builder |
| `TERRAIN`     | TerrainRGB 地形  | terrain-builder   |
| `ENC`         | 相对规范的矢量电子海图  | enc-builder  |

## 技术栈

- 前端：TypeScript / Mapbox GL JS / Vite
- 后端：Python / Docker
- 包管理：pnpm workspaces + Turborepo


## 未来拓展

任意可视化资源构建器 + 对应的前端 customLayer 实现   
经由 schema 扩充，viz-core 工厂函数扩充，即可接入该体系。