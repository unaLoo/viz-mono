import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createFLODOCLines(colors: ColorTableType) {
	const LCMLIN_FLODOC_LINE: LineLayerSpecification = {
		id: 'LCMLIN_FLODOC_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 57],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CSTLN, 'line-width': 3 },
	}
	return { lines: [LCMLIN_FLODOC_LINE] as LineLayerSpecification[] }
}

export default createFLODOCLines(ColorTable)
