/** Media queries as refs, so components can change their layout with the screen. */
import { onBeforeUnmount, ref, type Ref } from 'vue'

/** Phones, and narrow windows: the layout stacks and the tools move to the bottom. */
export const COMPACT_QUERY = '(max-width: 760px)'

export function useMediaQuery(query: string): Ref<boolean> {
  const list = typeof window !== 'undefined' ? window.matchMedia(query) : null
  const matches = ref(list?.matches ?? false)
  const update = (e: MediaQueryListEvent) => (matches.value = e.matches)
  list?.addEventListener('change', update)
  onBeforeUnmount(() => list?.removeEventListener('change', update))
  return matches
}

/** True on phone-sized screens. */
export const useCompactLayout = () => useMediaQuery(COMPACT_QUERY)
