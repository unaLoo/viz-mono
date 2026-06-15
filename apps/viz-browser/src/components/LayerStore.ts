import type { LayerDescription } from '@viz/schema'

export interface LayerEntry {
  id: string
  name: string
  type: LayerDescription['type']
  desc: LayerDescription
  descUrl: string       // description.json 的原始 URL，用于生成 SDK 代码
  visible: boolean
  mapLayer: mapboxgl.CustomLayerInterface
}

/**
 * 轻量图层状态管理，不引入任何框架。
 * 通过 onChange 回调驱动 UI 更新。
 */
export class LayerStore {
  private _layers: LayerEntry[] = []
  private _activeId: string | null = null
  private _onChange: (() => void) | null = null

  onchange(cb: () => void) {
    this._onChange = cb
  }

  private _emit() {
    this._onChange?.()
  }

  get layers(): readonly LayerEntry[] {
    return this._layers
  }

  get activeId(): string | null {
    return this._activeId
  }

  get active(): LayerEntry | null {
    return this._layers.find(l => l.id === this._activeId) ?? null
  }

  add(entry: LayerEntry) {
    // 防止重复 id
    this._layers = this._layers.filter(l => l.id !== entry.id)
    this._layers.push(entry)
    this._activeId = entry.id
    this._emit()
  }

  remove(id: string) {
    this._layers = this._layers.filter(l => l.id !== id)
    if (this._activeId === id) {
      this._activeId = this._layers[this._layers.length - 1]?.id ?? null
    }
    this._emit()
  }

  setVisible(id: string, visible: boolean) {
    const entry = this._layers.find(l => l.id === id)
    if (entry) { entry.visible = visible; this._emit() }
  }

  setActive(id: string | null) {
    this._activeId = id
    this._emit()
  }

  showAll()  { this._layers.forEach(l => { l.visible = true  }); this._emit() }
  hideAll()  { this._layers.forEach(l => { l.visible = false }); this._emit() }
  clearAll() { this._layers = []; this._activeId = null; this._emit() }
}
