/** Icon paths on a 24×24 grid, drawn with a 1.75 stroke. */
export const ICONS = {
  select: 'M6 3l12 8.5-5.5 1.2L9.8 18z',
  wall: 'M3 9.5h18v5H3z',
  room: 'M4 4h16v16H4zM4 4l4 4M20 4l-4 4M4 20l4-4M20 20l-4-4',
  door: 'M5 21V4h9v17M3 21h18M11.5 12.5v.01',
  window: 'M4 5h16v14H4zM12 5v14M4 12h16',
  arch: 'M5 21V11a7 7 0 0 1 14 0v10M3 21h4M17 21h4',
  measure: 'M3 16.5L16.5 3 21 7.5 7.5 21zM7 12.5l2 2M10 9.5l2 2M13 6.5l2 2',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  trash: 'M4 7h16M9.5 7V4h5v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  folder: 'M3 6h6l2 2h10v11H3z',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  house: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5',
  grid: 'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',
  magnet: 'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4',
  ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4',
  swap: 'M7 7h13l-4-4M17 17H4l4 4',
  flip: 'M12 3v18M8 7l-5 5 5 5M16 7l5 5-5 5',
  close: 'M6 6l12 12M18 6L6 18',
  sample: 'M4 20V10l8-6 8 6v10zM9 20v-6h6v6M4 14h5M15 14h5',
} as const

export type IconName = keyof typeof ICONS
