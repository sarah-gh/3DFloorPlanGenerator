import { shallowRef } from 'vue'

/** What other parts of the app may ask of the 3D view while it is shown. */
export interface ViewerHandle {
  /** A PNG data URL of the current view, once everything has loaded. */
  capture(): Promise<string>
}

/** The 3D view on screen, or null while it is not shown. */
export const activeViewer = shallowRef<ViewerHandle | null>(null)
