/**
 * QA mode: `?qa` in the address of a development server. It keeps progress and settings of its own, so nothing tried
 * there touches the real ones. The simulator runs without a page or Vite, so neither is assumed.
 */
export const QA = !!import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('qa');
