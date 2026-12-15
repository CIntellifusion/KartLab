const icons = {
  wheel:
    '<circle cx="12" cy="12" r="9.4"/><circle cx="12" cy="12" r="2"/><path d="M2.8 10Q12 7 21.2 10M3 11.5Q10.5 12.5 10.5 21M21 11.5Q13.5 12.5 13.5 21"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M7.5 3v4M16.5 3v4M4 10h16"/>',
  helmet: '<path d="M3 16c0-7 4-12 10-12s9 5 9 10v2a3 3 0 0 1-3 3H5l-2-3Zm1-5h10l-2 5H3m14-4h.6"/>',
  info: '<circle cx="12" cy="12" r="9.4"/><path d="M12 11v5m0-8v-.5" stroke-width="2.1"/>',
  file: '<path d="M5 3.5C5 2.7 5.6 2 6.4 2H14l5.5 5.5V21H5ZM14 2v6h5m-10 4h6m-6 4h6"/>',
  course:
    '<path d="M3 16.5 12 4c1.4-1.8 3-2.6 5-.9l3.3 3c2.6 2.4.6 5.5-2.6 5.2L12 11c-1.5-.1-2.4 1.4-1.6 2.7l2.1 3.5c1.2 2 .3 4-2.3 4H5.8c-3 0-4-2.7-2.8-4.7Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.6 2.5c-1.4.9-1.6 1.4-1.6 2.2M12 17h.02"/>',
  box: '<path d="M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M8 4l9 5"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',
  cam: '<rect x="2" y="5" width="13" height="14" rx="3"/><path d="m15 10 7-4v12l-7-4Z"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
  center: '<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4"/><circle cx="12" cy="12" r="4.1"/>',
  mouse: '<rect x="5.5" y="2.5" width="13" height="19" rx="6.3"/><path d="M12 6v4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  heading: '<path d="m12 2 8 19-8-5-8 5Z"/>',
  trend: '<path d="M2.5 18 9 11l4 4 8-10M14 5h7v7"/>',
  gauge: '<path d="M3 18a10 10 0 1 1 18 0ZM12 14l5-6M6 12h1m2-5 1 1"/><circle cx="12" cy="14" r="1"/>',
  full: '<path d="M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5"/>',
  restart: '<path d="M5 5v14" stroke-width="2.3"/><path d="M8 12 19 5v14Z" fill="currentColor"/>',
  loop: '<path d="m16 2 4 4-4 4M4 11V9a3 3 0 0 1 3-3h13M8 22l-4-4 4-4m12-1v2a3 3 0 0 1-3 3H4"/>',
  dual: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M12 5v14M5 12h4m6 0h4"/>',
  play: '<path d="M6 4v16l13-8Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3Zm13 1 5 5m0-5-5 5"/>',
  vol: '<path d="M3 9h4l5-5v16l-5-5H3Zm13 0q2.5 3 0 6m3-9q5 6 0 12"/>',
  trophy: '<path d="M6 3h12v4c0 5-2 8-6 8S6 12 6 7Zm0 2H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8"/>',
  flag: '<path d="M4 22V3h16v12H4"/><path d="M4 3h4v4H4zm8 0h4v4h-4zM8 7h4v4H8zm8 0h4v4h-4zM4 11h4v4H4zm8 0h4v4h-4z" fill="currentColor" stroke="none"/>',
}
export const icon = (key) =>
  '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">' + icons[key] + '</svg>'
export function loadIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
}
