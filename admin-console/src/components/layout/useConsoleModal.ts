import { onBeforeUnmount, watch, type Ref } from 'vue'

interface ModalLayer { roots: HTMLElement[] }
const layers: ModalLayer[] = []
const inertBefore = new Map<HTMLElement, string | null>()
let scrollBefore: { body: string; document: string } | undefined

function updateEnvironment() {
  const layer = layers[layers.length - 1]
  const background = new Set<HTMLElement>()
  if (layer) {
    const roots = new Set(layer.roots)
    const ancestors = new Set<HTMLElement>()
    for (const root of roots) {
      let parent = root.parentElement
      while (parent && parent !== document.body) { ancestors.add(parent); parent = parent.parentElement }
    }
    const collect = (parent: HTMLElement) => {
      for (const child of parent.children) {
        if (!(child instanceof HTMLElement) || roots.has(child)) continue
        if (ancestors.has(child)) collect(child)
        else background.add(child)
      }
    }
    collect(document.body)
    if (!scrollBefore) {
      scrollBefore = { body: document.body.style.overflow, document: document.documentElement.style.overflow }
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    }
  }
  for (const [element, previous] of inertBefore) {
    if (background.has(element)) continue
    if (previous === null) element.removeAttribute('inert')
    else element.setAttribute('inert', previous)
    inertBefore.delete(element)
  }
  for (const element of background) {
    if (!inertBefore.has(element)) inertBefore.set(element, element.getAttribute('inert'))
    element.setAttribute('inert', '')
  }
  if (!layer && scrollBefore) {
    document.body.style.overflow = scrollBefore.body
    document.documentElement.style.overflow = scrollBefore.document
    scrollBefore = undefined
  }
}

/** Keep overlapping console modals isolated until the final layer closes. */
export function useConsoleModal(active: Readonly<Ref<boolean>>, roots: Ref<HTMLElement | null>[]) {
  const layer: ModalLayer = { roots: [] }
  function removeLayer() {
    const index = layers.indexOf(layer)
    if (index !== -1) layers.splice(index, 1)
  }
  watch([active, ...roots], () => {
    removeLayer()
    layer.roots = roots.map(root => root.value).filter((root): root is HTMLElement => !!root)
    if (active.value && layer.roots.length) layers.push(layer)
    updateEnvironment()
  }, { immediate: true, flush: 'post' })
  onBeforeUnmount(() => { removeLayer(); updateEnvironment() })
}
