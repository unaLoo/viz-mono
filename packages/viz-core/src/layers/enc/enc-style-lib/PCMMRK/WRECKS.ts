import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_WRECKS_SYMBOL: SymbolLayerSpecification = {
    id: 'PCMMRK_WRECKS_SYMBOL',
    type: 'symbol',
    ...SOURCE_DESC,
    filter: [
        'all',
        ['==', ['get', 'OBJL'], 159],
        ['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8], true, false],
    ],
    layout: {
        'icon-allow-overlap': true,
        'icon-image': [
            'case',
            ['==', ['get', 'CATEGORY'], 1],
            'FOULGND1',
            ['==', ['get', 'CATEGORY'], 2],
            'ISODGR51',
            ['==', ['get', 'CATEGORY'], 3],
            'DANGER51',
            ['==', ['get', 'CATEGORY'], 4],
            'DANGER52',
            ['==', ['get', 'CATEGORY'], 5],
            'WRECKS01',
            ['==', ['get', 'CATEGORY'], 6],
            'WRECKS04',
            ['==', ['get', 'CATEGORY'], 7],
            'WRECKS05',
            ['==', ['get', 'CATEGORY'], 8],
            'WRECKS07',
            'FOULGND1',
        ],
    },
    paint: {
        'icon-opacity': 0.0, //temp
    },
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_WRECKS_SYMBOL]

export default {
    symbols,
}
