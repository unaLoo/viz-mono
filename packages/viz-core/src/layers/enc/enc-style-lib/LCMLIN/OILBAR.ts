import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createOILBARLines(colors: ColorTableType) {
	const LCMLIN_OILBAR_LINE: LineLayerSpecification = {
		id: 'LCMLIN_OILBAR_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 89],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHBLK, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_OILBAR_LINE] as LineLayerSpecification[] }
}

export default createOILBARLines(ColorTable)
