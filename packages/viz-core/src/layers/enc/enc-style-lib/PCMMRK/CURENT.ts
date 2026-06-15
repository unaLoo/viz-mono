import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_CURENT_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_CURENT_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 36], ['==', ['get', 'CATEGORY'], 1]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': 'CURENT01',
		'icon-rotate': ['get', 'VAL1'],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_CURENT_SYMBOL]

export default {
	symbols,
}
