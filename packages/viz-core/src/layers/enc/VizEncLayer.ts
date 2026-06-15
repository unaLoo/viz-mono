import type { ENCDescription } from '@viz/schema'
import { STYLE_DEFAULTS } from '@viz/schema'
import { EncOverlayCustomLayer } from './index'

export class VizEncLayer extends EncOverlayCustomLayer {
    constructor(desc: ENCDescription, _baseURL: string) {
        const style = { ...STYLE_DEFAULTS.ENC, ...desc.style }

        // ENC 资源是服务地址，不需要相对路径 resolve
        super({
            id: desc.id,
            theme: style.theme,
            showLand: style.showLand,
            showSoundings: style.showSoundings,
            tileJsonUrl: desc.resource.tileJsonUrl,
            iconBaseUrl: desc.resource.iconBaseUrl,
            encLevel: style.encLevel,
        })
    }
}