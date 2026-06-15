import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_UWTROC_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_UWTROC_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 153], ['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'DANGER51',
			['==', ['get', 'CATEGORY'], 2],
			'DANGER52',
			['==', ['get', 'CATEGORY'], 3],
			'LNDARE01',
			['==', ['get', 'CATEGORY'], 4],
			'ISODGR51',
			['==', ['get', 'CATEGORY'], 5],
			'UWTROC03',
			['==', ['get', 'CATEGORY'], 6],
			'UWTROC04',
			'DANGER51',
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_UWTROC_SYMBOL]

export default {
	symbols,
}
