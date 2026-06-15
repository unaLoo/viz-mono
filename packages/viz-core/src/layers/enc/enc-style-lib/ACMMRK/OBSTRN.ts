import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const ACMMRK_OBSTRN_SYMBOL: SymbolLayerSpecification = {
    id: 'ACMMRK_OBSTRN_SYMBOL',
    type: 'symbol',
    ...SOURCE_DESC,
    filter: [
        'all',
        ['==', ['get', 'OBJL'], 86],
        ['in', ['get', 'MarkerName1'], ['literal', ['FLTHAZ02', 'FOULAR01', 'FOULGND1', 'ACHARE02', 'ISODGR51']]],
    ],
    layout: {
        'icon-allow-overlap': true,
        'icon-ignore-placement': false,
        'icon-image': ['get', 'MarkerName1'],
    },
    paint: {},
}

const ACMMRK_OBSTRN_SYMBOL_DEFAULT: SymbolLayerSpecification = {
    id: 'ACMMRK_OBSTRN_SYMBOL_DEFAULT',
    type: 'symbol',
    ...SOURCE_DESC,
    filter: [
        'all',
        ['==', ['get', 'OBJL'], 86],
        ['==', ['get', 'RCID'], 218],
        ['!', ['in', ['get', 'MarkerName1'], ['literal', ['FLTHAZ02', 'FOULAR01', 'FOULGND1', 'ACHARE02', 'ISODGR51']]]],
    ],
    layout: {
        'icon-allow-overlap': true,
        'icon-ignore-placement': false,
        'icon-image': 'ISODGR51',
    },
    paint: {},
}

const symbols: SymbolLayerSpecification[] = [
    ACMMRK_OBSTRN_SYMBOL,
    ACMMRK_OBSTRN_SYMBOL_DEFAULT
]

export default {
    symbols,
}
