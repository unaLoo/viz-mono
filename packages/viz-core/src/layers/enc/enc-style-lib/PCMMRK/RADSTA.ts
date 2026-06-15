import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_RADSTA_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_RADSTA_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 102], ['match', ['get', 'CATEGORY'], [1, 2], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'POSGEN01',
			['==', ['get', 'CATEGORY'], 2],
			'RDOSTA02',
			'POSGEN01',
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_RADSTA_SYMBOL]

export default {
	symbols,
}
