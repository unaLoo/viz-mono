// VizScreenSpaceFlowLayer.ts
import type { ScreenSpaceFlowDescription } from '@viz/schema'
import { STYLE_DEFAULTS } from '@viz/schema'
// @ts-ignore
import { ScreenSpaceFlowLayer } from './ScreenSpaceFlowLayer.js'

export class VizScreenSpaceFlowLayer extends ScreenSpaceFlowLayer {
  constructor(desc: ScreenSpaceFlowDescription, baseURL: string) {
    const style = { ...STYLE_DEFAULTS.SCREEN_FLOW, ...desc.style }
    const resolve = (rel: string) => new URL(rel, baseURL).href

    // super 必须第一行，把翻译好的参数传给父类构造函数
    super({
      id:              desc.id,
      geojsonUrl:      desc.resource.maskGeojson ? resolve(desc.resource.maskGeojson) : null,
      stationUrl:      resolve(desc.resource.station),
      uvUrls:          desc.resource.uvs.map(u => resolve(u)),
      binPrefix:       '',
      particleNum:     style.particleNum,
      velocityFactor:  style.velocityFactor,
      aaWidth:         style.aaWidth,
      fillWidth:       style.fillWidth,
      fadeFactor:      style.fadeFactor,
      framePerStep:    style.framePerStep,
    })

    // console.log("hello viz screen space flow layer", desc)
  }
}