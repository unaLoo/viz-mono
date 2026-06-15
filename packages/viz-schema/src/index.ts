// 类型导出
export type {
    Bounds,
    LayerType,
    LayerDescription,

    ScreenSpaceFlowDescription,
    ScreenSpaceFlowResource,
    ScreenSpaceFlowStyle,

    EulerFlowDescription,
    EulerFlowResource,
    EulerFlowStyle,

    TerrainDescription,
    TerrainResource,
    TerrainStyle,

    ENCDescription,
    ENCResource,
    ENCStyle,
} from './types'

// 校验工具
export {
    parseDescription,
    assertDescription,
    isScreenSpaceFlow,
    isEulerFlow,
    DescriptionValidationError,
} from './validate'

// 默认值
export {
    STYLE_DEFAULTS,
    SCREEN_SPACE_FLOW_STYLE_DEFAULTS,
    EULER_FLOW_STYLE_DEFAULTS,
    TERRAIN_STYLE_DEFAULTS,
} from './defaults'
