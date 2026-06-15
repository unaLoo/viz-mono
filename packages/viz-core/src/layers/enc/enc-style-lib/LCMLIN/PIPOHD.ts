import { LineLayerSpecification, SymbolLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createPIPOHDLines(colors: ColorTableType) {
	const LCMLIN_PIPOHD_LINE: LineLayerSpecification = {
		id: 'LCMLIN_PIPOHD_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 93],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRD, 'line-width': 3 },
	}
	const LCMLIN_PIPOHD_TEXT: SymbolLayerSpecification = {
		id: 'LCMLIN_PIPOHD_TEXT',
		type: 'symbol',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 93],
		layout: {
			'symbol-placement': 'line',
			'text-field': ['get', 'OBJNAM'],
			'text-allow-overlap': false,
			'text-font': ['Roboto Medium'],
			'text-size': 14,
		},
		paint: { 'text-color': colors.CHBLK },
	}
	return {
		lines: [LCMLIN_PIPOHD_LINE] as LineLayerSpecification[],
		symbols: [] as SymbolLayerSpecification[],
		texts: [LCMLIN_PIPOHD_TEXT] as SymbolLayerSpecification[],
	}
}

export default createPIPOHDLines(ColorTable)
