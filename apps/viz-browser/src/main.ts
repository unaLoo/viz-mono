import mapboxgl from 'mapbox-gl'
import { fromDescription } from '@viz/core'
import { LayerStore } from './components/LayerStore'
import { Sidebar } from './components/Sidebar'
import { BottomPanel } from './components/BottomPanel'
import './styles/main.css'
// @ts-ignore
mapboxgl.accessToken = import.meta.env['VITE_MAPBOX_TOKEN'] ?? ''

// ---- 地图初始化 ----
const map = new mapboxgl.Map({
    container: 'map',
    style: 'mapbox://styles/mapbox/light-v11',
    center: [0, 20],
    projection: 'mercator',
    zoom: 2,
    attributionControl: true,
})
map.addControl(new mapboxgl.NavigationControl(), 'top-right')

// ---- 状态管理 ----
const store = new LayerStore()

// ---- UI 组件 ----
const sidebar = new Sidebar(
    document.getElementById('layer-list')!,
    store,
    (id) => removeLayer(id),
)

const bottomPanel = new BottomPanel(store, async (url) => {
    await loadLayer(url)
})

// store 变化时统一刷新 UI
store.onchange(() => {
    sidebar.render()
    bottomPanel.renderActive()
    syncVisibility()
})

// ---- 加载图层 ----
async function loadLayer(url: string) {
    const desc = await fetch(url).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}：无法获取 ${url}`)
        return r.json()
    })

    const mapLayer = await fromDescription(url) as mapboxgl.CustomLayerInterface

    // 地图准备好后添加
    const doAdd = () => {
        if (map.getLayer(mapLayer.id)) map.removeLayer(mapLayer.id)
        map.addLayer(mapLayer)

        store.add({
            id: mapLayer.id,
            name: desc.name ?? mapLayer.id,
            type: desc.type,
            desc,
            descUrl: url,
            visible: true,
            mapLayer,
        })

        // 飞到数据范围
        if (desc.bounds) {
            map.fitBounds(desc.bounds as [number, number, number, number], {
                padding: 60,
                duration: 800,
            })
        }
    }

    if (map.isStyleLoaded()) doAdd()
    else map.once('load', doAdd)
}

// ---- 移除图层 ----
function removeLayer(id: string) {
    if (map.getLayer(id)) map.removeLayer(id)
    store.remove(id)
}

// ---- 同步可见性 ----
function syncVisibility() {
    store.layers.forEach(entry => {
        if (!map.getLayer(entry.id)) return
        map.setLayoutProperty(
            entry.id,
            'visibility',
            entry.visible ? 'visible' : 'none',
        )
    })
}

// ---- 顶部按钮 ----
document.getElementById('btn-show-all')?.addEventListener('click', () => store.showAll())
document.getElementById('btn-hide-all')?.addEventListener('click', () => store.hideAll())
document.getElementById('btn-clear')?.addEventListener('click', () => {
    store.layers.forEach(l => { if (map.getLayer(l.id)) map.removeLayer(l.id) })
    store.clearAll()
})
document.getElementById('btn-export')?.addEventListener('click', () => {
    const data = store.layers.map(l => ({ url: l.descUrl, name: l.name, type: l.type }))
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(blob),
        download: 'viz-session.json',
    })
    a.click()
})
