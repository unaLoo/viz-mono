import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_BOYISD_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_BOYISD_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: [
		'all',
		['==', ['get', 'OBJL'], 16],
		['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], true, false],
	],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BOYBAR01',
			['==', ['get', 'CATEGORY'], 2],
			'BOYCAN01',
			['==', ['get', 'CATEGORY'], 3],
			'BOYCAN76',
			['==', ['get', 'CATEGORY'], 4],
			'BOYCON01',
			['==', ['get', 'CATEGORY'], 5],
			'BOYCON63',
			['==', ['get', 'CATEGORY'], 6],
			'BOYCON77',
			['==', ['get', 'CATEGORY'], 7],
			'BOYGEN03',
			['==', ['get', 'CATEGORY'], 8],
			'BOYPIL01',
			['==', ['get', 'CATEGORY'], 9],
			'BOYPIL72',
			['==', ['get', 'CATEGORY'], 10],
			'BOYSPH01',
			['==', ['get', 'CATEGORY'], 11],
			'BOYSPR01',
			['==', ['get', 'CATEGORY'], 12],
			'BOYSPR72',
			['==', ['get', 'CATEGORY'], 13],
			'BOYSUP01',
			'BOYBAR01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_BOYISD_SYMBOL]

export default {
	symbols,
}
