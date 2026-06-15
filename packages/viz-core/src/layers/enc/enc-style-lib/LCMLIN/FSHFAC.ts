import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createFSHFACLines(colors: ColorTableType) {
	const LCMLIN_FSHFAC_LINE_0: LineLayerSpecification = {
		id: 'LCMLIN_FSHFAC_LINE_0',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 55], ['==', ['get', 'LineType'], 1]],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHBLK, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	const LCMLIN_FSHFAC_LINE_1: LineLayerSpecification = {
		id: 'LCMLIN_FSHFAC_LINE_1',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 55], ['==', ['get', 'LineType'], 2]],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRD, 'line-width': 2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_FSHFAC_LINE_0, LCMLIN_FSHFAC_LINE_1] as LineLayerSpecification[] }
}

export default createFSHFACLines(ColorTable)
