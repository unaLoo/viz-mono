import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRDOCALLines(colors: ColorTableType) {
	const LCMLIN_RDOCAL_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RDOCAL_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 104],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.TRFCD, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_RDOCAL_LINE] as LineLayerSpecification[] }
}

export default createRDOCALLines(ColorTable)
