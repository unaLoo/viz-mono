import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRIVERSLines(colors: ColorTableType) {
	const LCMLIN_RIVERS_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RIVERS_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 114],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHBLK, 'line-width': 0.5 },
	}
	return { lines: [LCMLIN_RIVERS_LINE] as LineLayerSpecification[] }
}

export default createRIVERSLines(ColorTable)
