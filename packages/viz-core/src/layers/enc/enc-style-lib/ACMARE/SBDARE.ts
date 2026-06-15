import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createSBDARELayers(colors: ColorTableType) {
	const SBDARE_FILL_0: FillLayerSpecification = {
		id: 'COMARE_SBDARE_FILL_0',
		type: 'fill',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 121], ['==', ['get', 'FillType'], 1]],
		paint: {
			'fill-pattern': 'RCKLDG01',
			'fill-opacity': 1,
		},
	}

	const SBDARE_SYMBOL_0: SymbolLayerSpecification = {
		id: 'COMARE_SBDARE_SYMBOL_0',
		type: 'symbol',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 121], ['==', ['get', 'FillType'], 2]],
		layout: {
			'text-field': ['get', 'OBJNAM'],
			'text-allow-overlap': false,
			'text-font': ['Roboto Medium'],
			'text-size': 13,
		},
		paint: {
			'text-color': colors.CHBLK,
		},
	}

	return {
		fills: [SBDARE_FILL_0] as FillLayerSpecification[],
		lines: [] as LineLayerSpecification[],
		symbols: [] as SymbolLayerSpecification[],
		texts: [SBDARE_SYMBOL_0] as SymbolLayerSpecification[],
	}
}

export default createSBDARELayers(ColorTable)
