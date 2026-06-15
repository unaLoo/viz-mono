import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRCRTCLLines(colors: ColorTableType) {
	const LCMLIN_RCRTCL_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RCRTCL_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 108],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRD, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_RCRTCL_LINE] as LineLayerSpecification[] }
}

export default createRCRTCLLines(ColorTable)
