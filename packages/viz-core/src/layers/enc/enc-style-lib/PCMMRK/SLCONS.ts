import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_SLCONS_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_SLCONS_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 122], ['match', ['get', 'CATEGORY'], [1, 4], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'MORFAC03',
			['==', ['get', 'CATEGORY'], 4],
			'PIER0001',
			'MORFAC03',
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_SLCONS_SYMBOL]

export default {
	symbols,
}
