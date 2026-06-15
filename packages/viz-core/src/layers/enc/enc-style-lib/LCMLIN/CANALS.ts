import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createCANALSLines(colors: ColorTableType) {
	const LCMLIN_CANALS_LINE: LineLayerSpecification = {
		id: 'LCMLIN_CANALS_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 23],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHBLK, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_CANALS_LINE] as LineLayerSpecification[] }
}

export default createCANALSLines(ColorTable)
