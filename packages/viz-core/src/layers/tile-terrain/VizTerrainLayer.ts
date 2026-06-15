import type { TerrainDescription } from '@viz/schema'
import { STYLE_DEFAULTS } from '@viz/schema'
import { TerrainLayer } from './TerrainLayer'

export class VizTerrainLayer extends TerrainLayer {
  constructor(desc: TerrainDescription, baseURL: string) {
    const style = { ...STYLE_DEFAULTS.TILE_TERRAIN, ...desc.style }

    // 普通资源用 resolve
    const resolve = (rel: string) => new URL(rel, baseURL).href
    
    // tileURL 单独处理：先 resolve 基础路径，再拼模板部分，避免花括号被编码
    const resolveTileURL = (tileURL: string) => {
      const base = baseURL.endsWith('/') ? baseURL : baseURL.substring(0, baseURL.lastIndexOf('/') + 1)
      const rel = tileURL.startsWith('./') ? tileURL.slice(2) : tileURL
      return base + rel
    }
    super({
      id:             desc.id,
      maskURL:        desc.resource.maskGeojson ? resolve(desc.resource.maskGeojson) : undefined,
      terrainTileURL: resolveTileURL(desc.resource.tileURL),
      exaggeration:    style.exaggeration,
      withContour:     style.withContour,
      withLighting:    style.withLighting,
      elevationRange:  style.elevationRange,
      shallowColor:    style.shallowColor,
      deepColor:       style.deepColor,
    })
  }
}