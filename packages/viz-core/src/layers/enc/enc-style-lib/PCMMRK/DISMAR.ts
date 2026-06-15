import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_DISMAR_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_DISMAR_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 44], ['match', ['get', 'CATEGORY'], [1, 2], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'HECMTR01',
			['==', ['get', 'CATEGORY'], 2],
			'HECMTR02',
			'HECMTR01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_DISMAR_SYMBOL]

export default {
	symbols,
}
