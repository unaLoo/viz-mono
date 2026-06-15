// # fromDescription 工厂函数

import { parseDescription } from '@viz/schema'
import { VizScreenSpaceFlowLayer } from './layers/screen-space-flow/VizScreenSpaceFlowLayer'
import { VizEulerFlowLayer } from './layers/euler-flow/VizEulerFlowLayer'
import { VizTerrainLayer } from './layers/tile-terrain/VizTerrainLayer'
import { VizEncLayer } from './layers/enc/VizEncLayer'

export async function fromDescription(url: string) {
    const raw = await fetch(url).then(r => r.json())
    const desc = parseDescription(raw)   // 校验 + 类型收窄

    // baseURL 用于 resolve 相对路径，取 json 文件本身的 URL
    const baseURL = url

    switch (desc.type) {
        case 'SCREEN_FLOW':
            return new VizScreenSpaceFlowLayer(desc, baseURL)
        case 'EULER_FLOW':
            return new VizEulerFlowLayer(desc, baseURL)
        case 'TILE_TERRAIN':
            return new VizTerrainLayer(desc, baseURL)
        case 'ENC':
            return new VizEncLayer(desc, baseURL)

        // // 后续迁入时逐步添加
        // case 'ENC':
        // case 'TERRAIN':
        // case 'FLOW':
        //     throw new Error(`Layer type "${desc.type}" not yet implemented in viz-core`)

        default:
            throw new Error(`Unknown layer type`)
    }
}