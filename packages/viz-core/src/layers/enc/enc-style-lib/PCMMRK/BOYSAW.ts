import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_BOYSAW_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_BOYSAW_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: [
		'all',
		['==', ['get', 'OBJL'], 18],
		['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], true, false],
	],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BOYGEN03',
			['==', ['get', 'CATEGORY'], 2],
			'BOYCON78',
			['==', ['get', 'CATEGORY'], 3],
			'BOYPIL01',
			['==', ['get', 'CATEGORY'], 4],
			'BOYPIL73',
			['==', ['get', 'CATEGORY'], 5],
			'BOYSPH01',
			['==', ['get', 'CATEGORY'], 6],
			'BOYSPH65',
			['==', ['get', 'CATEGORY'], 7],
			'BOYBAR01',
			['==', ['get', 'CATEGORY'], 8],
			'BOYSPR01',
			['==', ['get', 'CATEGORY'], 9],
			'BOYSPR65',
			['==', ['get', 'CATEGORY'], 10],
			'BOYSUP01',
			'BOYGEN03',
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_BOYSAW_SYMBOL]

export default {
	symbols,
}
