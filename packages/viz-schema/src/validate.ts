import type { LayerDescription, LayerType } from './types'

// ============================================================
// Type Guards：在运行时安全收窄联合类型
// ============================================================

import type {
    ScreenSpaceFlowDescription,
    EulerFlowDescription
} from './types'

export function isScreenSpaceFlow(desc: LayerDescription): desc is ScreenSpaceFlowDescription {
    return desc.type === 'SCREEN_FLOW'
}

export function isEulerFlow(desc: LayerDescription): desc is EulerFlowDescription {
    return desc.type === 'EULER_FLOW'
}

// ============================================================
// 运行时校验：解析外部 JSON 时使用，给出明确的错误信息
// ============================================================

const SUPPORTED_TYPES: LayerType[] = ['SCREEN_FLOW', 'EULER_FLOW', 'TILE_TERRAIN', 'ENC']

export class DescriptionValidationError extends Error {
    constructor(message: string) {
        super(`[viz-schema] ${message}`)
        this.name = 'DescriptionValidationError'
    }
}

/**
 * 校验并断言一个未知对象符合 LayerDescription 结构。
 * 通常用于 fetch(url).then(r => r.json()) 之后。
 *
 * @throws DescriptionValidationError
 */
export function assertDescription(raw: unknown): asserts raw is LayerDescription {
    if (typeof raw !== 'object' || raw === null) {
        throw new DescriptionValidationError('description must be a JSON object')
    }

    const obj = raw as Record<string, unknown>

    if (obj['version'] !== '1.0') {
        throw new DescriptionValidationError(
            `unsupported version "${obj['version']}", expected "1.0"`
        )
    }

    if (typeof obj['id'] !== 'string' || !obj['id']) {
        throw new DescriptionValidationError('"id" must be a non-empty string')
    }

    if (typeof obj['name'] !== 'string' || !obj['name']) {
        throw new DescriptionValidationError('"name" must be a non-empty string')
    }

    if (!SUPPORTED_TYPES.includes(obj['type'] as LayerType)) {
        throw new DescriptionValidationError(
            `"type" must be one of: ${SUPPORTED_TYPES.join(', ')}, got "${obj['type']}"`
        )
    }

    if (typeof obj['resource'] !== 'object' || obj['resource'] === null) {
        throw new DescriptionValidationError('"resource" must be an object')
    }

    // 各 type 的 resource 必填字段校验
    const resource = obj['resource'] as Record<string, unknown>

    switch (obj['type'] as LayerType) {
        case 'SCREEN_FLOW':
        case 'EULER_FLOW':  // 合并，共享同一套校验
            if (typeof resource['station'] !== 'string') {
                throw new DescriptionValidationError('resource.station is required')
            }
            if (!Array.isArray(resource['uvs']) || resource['uvs'].length === 0) {
                throw new DescriptionValidationError('resource.uvs must be a non-empty array')
            }
            break
        case 'TILE_TERRAIN':
            if (typeof resource['tileURL'] !== 'string') {
                throw new DescriptionValidationError('resource.tileURL is required')
            }
            break
        case 'ENC':
            if (typeof resource['tileJsonUrl'] !== 'string') {
                throw new DescriptionValidationError('resource.tileJsonUrl is required for ENC')
            }
            if (typeof resource['iconBaseUrl'] !== 'string') {
                throw new DescriptionValidationError('resource.iconBaseUrl is required for ENC')
            }
            break
    }
}

/**
 * 解析并校验 LayerDescription，返回强类型结果。
 * 是 assertDescription 的函数式封装。
 */
export function parseDescription(raw: unknown): LayerDescription {
    assertDescription(raw)
    return raw
}
