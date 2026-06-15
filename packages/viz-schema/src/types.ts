// ============================================================
// 公共基础类型
// ============================================================

/** [minLng, minLat, maxLng, maxLat] */
export type Bounds = [number, number, number, number]

/** 所有支持的图层类型枚举 */
export type LayerType = 'SCREEN_FLOW' | 'EULER_FLOW' | 'TILE_TERRAIN' | 'ENC'

// ============================================================
// 各图层 Resource 类型
// ============================================================

export interface ScreenSpaceFlowResource {
    /** 站点信息二进制文件 */
    station: string
    /** UV 速度场二进制文件序列（对应不同时间步） */
    uvs: string[]
    /** 遮罩文件，可选 */
    maskGeojson?: string
}

export type EulerFlowResource = ScreenSpaceFlowResource

export interface TerrainResource {
    tileURL: string        // 如 ./tiles/{z}/{x}/{y}.png
    maskGeojson?: string   // 可选裁剪边界
}

export interface ENCResource {
    tileJsonUrl: string   // mbtiles 服务的 tilejson 接口
    iconBaseUrl: string   // 符号库静态服务根地址
}

// ============================================================
// 各图层 Style 类型
// ============================================================

export interface ScreenSpaceFlowStyle {
    /** 粒子数量，建议 2 的幂次，如 65536 */
    particleNum?: number
    /** 速度缩放系数 */
    velocityFactor?: number
    /** 抗锯齿线宽（像素） */
    aaWidth?: number
    /** 粒子主体线宽（像素） */
    fillWidth?: number
    /** 每帧衰减系数 0~1 */
    fadeFactor?: number
    /** 每步动画帧数 */
    framePerStep?: number
}

export interface EulerFlowStyle {
    gridNumPerRow?: number
    gridNumPerCol?: number
    velocityFactor?: number
    arrowAngle?: number
    arrowLength?: number
    fillWidth?: number
    aaWidth?: number
    arrowColor?: [number, number, number]
    framePerStep?: number
    steady?: boolean
}

export interface TerrainStyle {
    exaggeration?: number
    withContour?: boolean
    withLighting?: boolean
    elevationRange?: [number, number]
    shallowColor?: [number, number, number]
    deepColor?: [number, number, number]
    interval?: number,
    u_contour_factor?: number,

}

export interface ENCStyle {
    theme?: 'DAY_BRIGHT'
    showLand?: boolean
    showSoundings?: boolean
    encLevel: 1 | 2 | 3 | 4 | 5 | 6
}

// ============================================================
// 各图层完整 Description 类型（resource + style 强类型绑定）
// ============================================================

interface BaseDescription {
    /** Schema 版本，当前为 "1.0" */
    version: '1.0'
    /** 唯一标识符，建议 UUID */
    id: string
    /** 人类可读名称 */
    name: string
    /** 资源生产时间，ISO 8601 */
    createdAt?: string
    /** 空间范围 [minLng, minLat, maxLng, maxLat] */
    bounds?: Bounds
}

export interface ScreenSpaceFlowDescription extends BaseDescription {
    type: 'SCREEN_FLOW'
    resource: ScreenSpaceFlowResource
    style: ScreenSpaceFlowStyle
}

export interface EulerFlowDescription extends BaseDescription {
    type: 'EULER_FLOW'
    resource: EulerFlowResource
    style: EulerFlowStyle
}

export interface TerrainDescription extends BaseDescription {
    type: 'TILE_TERRAIN'
    resource: TerrainResource
    style: TerrainStyle
}

export interface ENCDescription extends BaseDescription {
    type: 'ENC'
    resource: ENCResource
    style: ENCStyle
}
/**
 * 联合类型：所有合法的 LayerDescription
 * 使用 type 字段做判别联合（discriminated union），
 * 可在 switch(desc.type) 中自动收窄类型
 */
export type LayerDescription =
    | ScreenSpaceFlowDescription
    | EulerFlowDescription
    | TerrainDescription
    | ENCDescription