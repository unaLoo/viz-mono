import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_RCTLPT_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_RCTLPT_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 110], ['match', ['get', 'CATEGORY'], [1, 2], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'RCTLPT52',
			['==', ['get', 'CATEGORY'], 2],
			'RTLDEF51',
			'RCTLPT52',
		],
		'icon-rotate': ['case', ['==', ['get', 'CATEGORY'], 1], ['get', 'VAL1'], ['==', ['get', 'CATEGORY'], 2], 0, 0],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_RCTLPT_SYMBOL]

export default {
	symbols,
}
