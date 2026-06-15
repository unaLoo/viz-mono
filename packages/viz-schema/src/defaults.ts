import type {
    ENCStyle,
    EulerFlowStyle,
    ScreenSpaceFlowStyle,
    TerrainStyle,
} from './types'

/**
 * 各图层 style 字段的默认值。
 * viz-core 在构造 CustomLayer 时用 Object.assign(defaults, userStyle) 合并。
 * viz-builder 在生产 description.json 时也可以引用这里，保持一致。
 */

export const SCREEN_SPACE_FLOW_STYLE_DEFAULTS: Required<ScreenSpaceFlowStyle> = {
    particleNum: 65536,
    velocityFactor: 10.0,
    aaWidth: 1.0,
    fillWidth: 2.0,
    fadeFactor: 0.97,
    framePerStep: 120,
}

export const EULER_FLOW_STYLE_DEFAULTS: Required<EulerFlowStyle> = {
    gridNumPerRow: 50,
    gridNumPerCol: 30,
    velocityFactor: 300.0,
    arrowAngle: 30,
    arrowLength: 7,
    fillWidth: 0.5,
    aaWidth: 2.0,
    arrowColor: [255, 255, 255],
    framePerStep: 120,
    steady: false,
}

export const TERRAIN_STYLE_DEFAULTS: Required<TerrainStyle> = {
  exaggeration:   1.0,
  withContour:    true,
  withLighting:   true,
  elevationRange: [-15.5, 4.4],
  shallowColor:   [182, 153, 124],
  deepColor:      [22, 26, 33],
  interval: 1,
  u_contour_factor: 1,
}

export const ENC_STYLE_DEFAULTS: Required<ENCStyle> = {
  theme:         'DAY_BRIGHT',
  showLand:      true,
  showSoundings: true,
  encLevel:      1,
}
/** 按 type 获取对应默认值的统一入口 */
export const STYLE_DEFAULTS = {
    SCREEN_FLOW: SCREEN_SPACE_FLOW_STYLE_DEFAULTS,
    EULER_FLOW: EULER_FLOW_STYLE_DEFAULTS,
    TILE_TERRAIN: TERRAIN_STYLE_DEFAULTS,
    ENC: ENC_STYLE_DEFAULTS,
} as const
