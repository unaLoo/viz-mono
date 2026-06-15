# @viz/schema

viz-mono 可视化资源描述规范。

是 `viz-builder`（数据生产侧）与 `viz-browser` / `viz-core`（数据消费侧）共同遵守的契约。

---

## 安装

```bash
pnpm add @viz/schema
```

---

## description.json 结构

每个后台数据处理工具在输出目录下生成一个 `description.json`，结构如下：

```json
{
  "version": "1.0",
  "id": "唯一标识符（建议 UUID）",
  "name": "人类可读名称",
  "type": "ENC | TERRAIN | FLOW | SCREEN_FLOW",
  "createdAt": "2026-05-30T12:00:00Z",
  "bounds": [minLng, minLat, maxLng, maxLat],
  "resource": { ... },
  "style": { ... }
}
```

> **resource 路径约定**：所有路径均相对于 `description.json` 文件本身，消费侧用 `new URL(rel, descriptionURL)` resolve。

---

## 支持的图层类型

### SCREEN_FLOW（屏幕空间流场）

```json
{
  "type": "SCREEN_FLOW",
  "resource": {
    "station": "./station.bin",
    "uvs": ["./uv0.bin", "./uv1.bin", "./uv2.bin", "./uv3.bin"],
    "mask": "./mask.bin"
  },
  "style": {
    "particleNum": 65536,
    "velocityFactor": 10.0,
    "aaWidth": 1.0,
    "fillWidth": 2.0,
    "fadeFactor": 0.97,
    "framePerStep": 120
  }
}
```

---

## TypeScript 用法

### 类型导入

```typescript
import type { LayerDescription, ScreenSpaceFlowDescription } from '@viz/schema'
```

### 运行时校验（fetch 之后使用）

```typescript
import { parseDescription } from '@viz/schema'

const raw = await fetch(url).then(r => r.json())
const desc = parseDescription(raw)  // 校验失败时抛出 DescriptionValidationError
```

### Type Guard（在 switch 之外收窄类型）

```typescript
import { isScreenSpaceFlow } from '@viz/schema'

if (isScreenSpaceFlow(desc)) {
  // desc 此时被自动收窄为 ScreenSpaceFlowDescription
  console.log(desc.resource.station)
}
```

### 获取默认 style 值

```typescript
import { STYLE_DEFAULTS } from '@viz/schema'

const defaults = STYLE_DEFAULTS['SCREEN_FLOW']
// { particleNum: 65536, velocityFactor: 10, ... }
```

---

## 扩展新图层类型

1. 在 `src/types.ts` 中添加 `XxxResource`、`XxxStyle`、`XxxDescription` 三个接口
2. 将新 Description 加入 `LayerDescription` 联合类型
3. 在 `src/validate.ts` 的 `assertDescription` switch 中添加对应校验逻辑
4. 在 `src/defaults.ts` 中添加默认值
5. 在 `schema/examples/` 中添加示例 json
6. 在 `src/index.ts` 中补充导出
