/**
 * Small imperative bridge so chrome components (bottom bar, panels) can ask
 * the stage to fit-to-screen or learn where the visible page centre is,
 * without routing DOM measurements through the store.
 */
export const stageApi = {
  fit: () => {},
  /** Zoom keeping the point at the centre of the viewport fixed. */
  zoomTo: ((zoom: number) => void zoom) as (zoom: number) => void,
  /** Visible centre of the current page in logical page units. */
  visibleCenter: (): [number, number] | null => null,
};
