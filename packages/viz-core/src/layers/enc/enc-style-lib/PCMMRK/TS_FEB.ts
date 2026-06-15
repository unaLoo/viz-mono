import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_TS_FEB_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_TS_FEB_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 160], ['match', ['get', 'CATEGORY'], [1, 2, 3, 4], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'CURDEF01',
			['==', ['get', 'CATEGORY'], 2],
			'CURENT01',
			['==', ['get', 'CATEGORY'], 3],
			'EBBSTR01',
			['==', ['get', 'CATEGORY'], 4],
			'FLDSTR01',
			'CURDEF01',
		],
		'icon-rotate': [
			'case',
			['==', ['get', 'CATEGORY'], 2],
			['get', 'VAL1'],
			['==', ['get', 'CATEGORY'], 3],
			['get', 'VAL1'],
			['==', ['get', 'CATEGORY'], 4],
			['get', 'VAL1'],
			0,
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_TS_FEB_SYMBOL]

export default {
	symbols,
}
