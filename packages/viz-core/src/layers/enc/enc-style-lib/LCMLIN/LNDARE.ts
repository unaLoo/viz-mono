import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createLNDARELines(colors: ColorTableType) {
	const LCMLIN_LNDARE_LINE: LineLayerSpecification = {
		id: 'LCMLIN_LNDARE_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 71],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CSTLN, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_LNDARE_LINE] as LineLayerSpecification[] }
}

export default createLNDARELines(ColorTable)
