import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_CHKPNT_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_CHKPNT_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 28], ['match', ['get', 'CATEGORY'], [1, 2, 3], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BORDER01',
			['==', ['get', 'CATEGORY'], 2],
			'CUSTOM01',
			['==', ['get', 'CATEGORY'], 3],
			'POSGEN04',
			'BORDER01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_CHKPNT_SYMBOL]

export default {
	symbols,
}
