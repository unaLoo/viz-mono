import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createLAKSHRLines(colors: ColorTableType) {
	const LCMLIN_LAKSHR_LINE: LineLayerSpecification = {
		id: 'LCMLIN_LAKSHR_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 70],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CSTLN, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_LAKSHR_LINE] as LineLayerSpecification[] }
}

export default createLAKSHRLines(ColorTable)
