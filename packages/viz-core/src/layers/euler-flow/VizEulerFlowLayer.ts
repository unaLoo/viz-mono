// src/layers/euler-flow/VizEulerFlowLayer.ts

import type { EulerFlowDescription } from '@viz/schema'
import { STYLE_DEFAULTS } from '@viz/schema'
// @ts-ignore
import { EulerFlowLayer } from './EulerFlowLayer.js'

export class VizEulerFlowLayer extends EulerFlowLayer {
  constructor(desc: EulerFlowDescription, baseURL: string) {
    const style = { ...STYLE_DEFAULTS.EULER_FLOW, ...desc.style }
    const resolve = (rel: string) => new URL(rel, baseURL).href
    console.log("desc.",desc)
    super({
      id:              desc.id,
      stationUrl:      resolve(desc.resource.station),
      uvUrls:          desc.resource.uvs.map(u => resolve(u)),
      maskPolygonUrl:  desc.resource.maskGeojson ? resolve(desc.resource.maskGeojson) : undefined,

      gridNumPerRow:   style.gridNumPerRow,
      gridNumPerCol:   style.gridNumPerCol,
      velocityFactor:  style.velocityFactor,
      arrowAngle:      style.arrowAngle,
      arrowLength:     style.arrowLength,
      fillWidth:       style.fillWidth,
      aaWidth:         style.aaWidth,
      arrowColor:      style.arrowColor,
      framePerStep:    style.framePerStep,
      steady:          style.steady,
    })
  }
}