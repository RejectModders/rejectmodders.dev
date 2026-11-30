// Pixel icons on a 24 by 24 grid. The first group is Pixelarticons by Gerrit
// Halfmann (MIT, see /CREDITS.md); the rest are drawn on the same grid for
// this site. Drawn as paths so they take currentColor in both themes.
import { MARK_CUT } from "./mark"

const paths = {
  // Pixelarticons
  bomb: "M12 6H14V10H16V12H18V18H16V20H14V22H6V20H4V18H2V12H4V10H6V6H10V4H12V6ZM12 16H14V14H12V16ZM10 14H12V12H10V14ZM22 13H20V11H22V13ZM22 10H20V6H22V10ZM20 6H18V4H20V6ZM18 4H12V2H18V4Z",
  briefcase: "M2 8h2v12H2zm18 0h2v12h-2zM4 6h16v2H4zm0 14h16v2H4zM8 4h2v2H8zm2-2h4v2h-4zm4 2h2v2h-2z",
  "chevron-left": "M8 13v-2h2v2H8Zm2-2V9h2v2h-2Zm0 4v-2h2v2h-2Zm2-6V7h2v2h-2Zm0 8v-2h2v2h-2Zm2-10V5h2v2h-2Zm0 12v-2h2v2h-2Z",
  close: "M7 19H5V17H7V19ZM19 19H17V17H19V19ZM9 15V17H7V15H9ZM17 17H15V15H17V17ZM11 15H9V13H11V15ZM15 15H13V13H15V15ZM13 13H11V11H13V13ZM11 11H9V9H11V11ZM15 11H13V9H15V11ZM9 9H7V7H9V9ZM17 9H15V7H17V9ZM7 7H5V5H7V7ZM19 7H17V5H19V7Z",
  code: "M11 18H9v-4h2v4Zm-4-1H5v-2h2v2Zm12-2v2h-2v-2h2ZM5 15H3v-2h2v2Zm16 0h-2v-2h2v2Zm-8-1h-2v-4h2v4ZM3 13H1v-2h2v2Zm20 0h-2v-2h2v2ZM5 11H3V9h2v2Zm16 0h-2V9h2v2Zm-6-1h-2V6h2v4ZM7 9H5V7h2v2Zm12 0h-2V7h2v2Z",
  folder: "M4 4h6v2H4zm0 14h16v2H4zM20 8h2v10h-2zM2 6h2v12H2zm8 0h10v2H10z",
  grid: "M4 2h16v2H4zm0 18h16v2H4zM2 4h2v16H2zm18 0h2v16h-2zM4 8h16v2H4zm0 6h16v2H4zM8 4h2v16H8zm6 0h2v16h-2z",
  home: "M4 20h16v2H4zm16-10h2v10h-2zM2 10h2v10H2zm2-2h2v2H4zm2-2h2v2H6zm2-2h2v2H8zm2-2h4v2h-4zm4 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zM8 14h2v6H8zm2-2h4v2h-4zm4 2h2v6h-2z",
  mail: "M6 8h2v2H6zm2 2h2v2H8zm10-2h-2v2h2zm-2 2h-2v2h2zm-6 2h4v2h-4zM2 6h2v12H2zm18 0h2v12h-2zM4 4h16v2H4zm0 14h16v2H4z",
  power: "M6 20h12v2H6zM18 6h2v2h-2zM4 6h2v2H4zm2-2h2v2H6zm10 0h2v2h-2zM4 18h2v2H4zm14 0h2v2h-2zM2 8h2v10H2zm18 0h2v10h-2zm-9-6h2v9h-2z",
  reload: "M16 4h2v6h-2zm-2-2h2v2h-2zm0 2h2v8h-2zM4 8H2v5h2zM4 6h16v2H4zm4 14H6v-6h2zm2 2H8v-2h2zm0-2H8v-8h2zm10-4h2v-5h-2zM20 18H4v-2h16z",
  snake: "M4 20H20V22H2V18H4V20ZM8 8H12V12H14V4H16V12H18V16H20V8H22V20H20V18H4V14H6V16H16V14H6V12H10V10H6V8H4V6H6V4H8V8ZM4 10H2V8H4V10ZM4 6H2V4H4V6ZM12 6H10V4H8V2H14V4H12V6Z",
  target: "M5 1h14v2H5zM3 3h2v2H3zm0 16h2v2H3zm16 0h2v2h-2zm0-16h2v2h-2zm2 2h2v14h-2zM5 21h14v2H5zM1 5h2v14H1zm8 0h6v2H9zM5 9h2v6H5zm4 8h6v2H9zm8-8h2v6h-2zm-6 0h2v2h-2zM7 7h2v2H7zm0 8h2v2H7zm8 0h2v2h-2zm0-8h2v2h-2zm-6 4h2v2H9zm2 2h2v2h-2zm2-2h2v2h-2z",
  terminal: "M4 2h16v2H4zm0 18h16v2H4zM2 4h2v16H2zm18 0h2v16h-2zM6 16h2v2H6zm2-2h2v2H8zm-2-2h2v2H6z",
  user: "M9 2h6v2H9zm0 8h6v2H9zm6-6h2v6h-2zM7 4h2v6H7zM4 18h2v4H4zm14 0h2v4h-2zM8 14h8v2H8zm-2 2h2v2H6zm10 0h2v2h-2z",
  users: "M5 2h6v2H5zm10 0h4v2h-4zM5 10h6v2H5zm10 0h4v2h-4zm4-6h2v6h-2zm-8 0h2v6h-2zM3 4h2v6H3zM0 18h2v4H0zm14 0h2v4h-2zm8 0h2v4h-2zM4 14h8v2H4zm12 0h4v2h-4zM2 16h2v2H2zm10 0h2v2h-2zm8 0h2v2h-2z",
  // Drawn for RejectOS on the same grid
  columns: "M4 4h16v2H4zm0 14h16v2H4zM4 6h2v12H4zm14 0h2v12h-2zm-7 0h2v12h-2z",
  minus: "M5 11h14v2H5z",
  maximise: "M4 4h16v2H4zm0 4h16v2H4zm0 10h16v2H4zM4 6h2v12H4zm14 0h2v12h-2z",
  restore: "M8 3h12v2H8zm10 2h2v10h-2zM8 5h2v3H8zM4 8h12v2H4zm0 2h2v10H4zm10 0h2v10h-2zM6 18h8v2H6z",
  menu: "M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z",
  search: "M8 3h6v2H8zM6 5h2v2H6zm8 0h2v2h-2zM4 7h2v6H4zm12 0h2v6h-2zM6 13h2v2H6zm8 0h2v2h-2zM8 15h6v2H8zm8 1h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2z",
  sun: "M10 7h4v2h-4zM8 9h2v6H8zm6 0h2v6h-2zm-4 6h4v2h-4zM11 2h2v3h-2zm0 17h2v3h-2zM2 11h3v2H2zm17 0h3v2h-3zM5 5h2v2H5zm12 0h2v2h-2zM5 17h2v2H5zm12 0h2v2h-2z",
  moon: "M9 3h6v2H9zM7 5h2v2H7zM5 7h2v10H5zm2 10h2v2H7zm2 2h6v2H9zm6-2h2v2h-2zm2-2h2v2h-2zM13 7h2v2h-2zm-2 2h2v6h-2zm2 6h4v2h-4z",
  contrast: "M8 2h8v2H8zM6 4h2v2H6zm10 0h2v2h-2zM4 6h2v2H4zm14 0h2v2h-2zM2 8h2v8H2zm18 0h2v8h-2zM4 16h2v2H4zm14 0h2v2h-2zM6 18h2v2H6zm10 0h2v2h-2zM8 20h8v2H8zM11 4h2v16h-2zm2 2h3v2h-3zm0 2h5v8h-5zm0 8h3v2h-3z",
  clock: "M8 2h8v2H8zM6 4h2v2H6zm10 0h2v2h-2zM4 6h2v2H4zm14 0h2v2h-2zM2 8h2v8H2zm18 0h2v8h-2zM4 16h2v2H4zm14 0h2v2h-2zM6 18h2v2H6zm10 0h2v2h-2zM8 20h8v2H8zM11 6h2v6h-2zm2 6h3v2h-3z",
  sliders: "M2 5h8v2H2zm12 0h8v2h-8zM10 3h4v6h-4zM2 11h2v2H2zm8 0h12v2H10zM4 9h6v6H4zM2 17h12v2H2zm16 0h4v2h-4zM14 15h4v6h-4z",
  git: "M5 3h2v12H5zM3 15h6v2H3zm0 2h2v2H3zm4 0h2v2H7zm-4 2h6v2H3zM15 3h6v2h-6zm0 2h2v2h-2zm4 0h2v2h-2zm-4 2h6v2h-6zm2 2h2v3h-2zm-2 3h2v2h-2zm-6 2h6v2H9z",
  chart: "M3 3h2v16H3zm0 16h18v2H3zM7 13h2v4H7zm4-4h2v8h-2zm4-3h2v11h-2zm4 4h2v7h-2z",
  shield: "M11 2h2v2h-2zM7 4h4v2H7zm6 0h4v2h-4zM3 6h4v2H3zm14 0h4v2h-4zM3 8h2v6H3zm16 0h2v6h-2zM5 14h2v2H5zm12 0h2v2h-2zM7 16h2v2H7zm8 0h2v2h-2zM9 18h2v2H9zm4 0h2v2h-2zm-2 2h2v2h-2zM8 11h2v2H8zm2 2h2v2h-2zm2-2h2v2h-2zm2-2h2v2h-2z",
  info: "M4 2h16v2H4zm0 18h16v2H4zM2 4h2v16H2zm18 0h2v16h-2zM11 6h2v2h-2zm-2 4h4v6h2v2H9v-2h2v-4H9z",
  building: "M4 2h16v2H4zM4 4h2v16H4zm14 0h2v16h-2zM2 20h20v2H2zM8 6h2v2H8zm6 0h2v2h-2zM8 10h2v2H8zm6 0h2v2h-2zm-4 5h4v5h-4z",
  gamepad: "M6 6h12v2H6zM4 8h2v2H4zm14 0h2v2h-2zM2 10h2v8H2zm18 0h2v8h-2zM4 18h4v2H4zm12 0h4v2h-4zM8 16h8v2H8zM6 11h4v2H6zm1-1h2v4H7zm8 0h2v2h-2zm2 2h2v2h-2z",
  file: "M5 2h9v2H5zM3 4h2v16H3zm2 16h14v2H5zM19 8h2v12h-2zM14 4h2v2h-2zm2 2h2v2h-2zm-4-2h2v4h6v2h-8zM7 12h8v2H7zm0 4h8v2H7z",
  share: "M11 3h2v12h-2zM9 5h2v2H9zm4 0h2v2h-2zM7 7h2v2H7zm8 0h2v2h-2zM3 11h2v10H3zm16 0h2v10h-2zM5 19h14v2H5zM5 11h3v2H5zm11 0h3v2h-3z",
  external: "M13 3h8v2h-8zm6 2h2v6h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zM3 5h7v2H5v12h12v-5h2v7H3z",
  arrow: "M4 11h12v2H4zm10-4h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2z",
  check: "M18 6h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zM8 14h2v2H8zM6 12h2v2H6zM4 10h2v2H4z",
  keyboard: "M2 5h20v2H2zm0 12h20v2H2zM2 7h2v10H2zm18 0h2v10h-2zM6 9h2v2H6zm4 0h2v2h-2zm4 0h2v2h-2zM7 13h10v2H7z",
  pause: "M7 5h3v14H7zm7 0h3v14h-3z",
  play: "M8 5h2v14H8zm2 2h2v10h-2zm2 2h2v6h-2zm2 2h2v2h-2z",
  document: "M5 2h14v2H5zM3 4h2v16H3zm16 0h2v16h-2zM5 20h14v2H5zM7 7h10v2H7zm0 4h10v2H7zm0 4h6v2H7z",
  music: "M8 4h12v2H8zM8 6h2v12H8zm10 0h2v10h-2zM4 16h4v4H4zm10-2h4v4h-4z",
  heart: "M5 4h4v2H5zm10 0h4v2h-4zM3 6h2v2H3zm6 0h2v2H9zm4 0h2v2h-2zm6 0h2v2h-2zM11 8h2v2h-2zM1 8h2v4H1zm20 0h2v4h-2zM3 12h2v2H3zm16 0h2v2h-2zM5 14h2v2H5zm12 0h2v2h-2zM7 16h2v2H7zm8 0h2v2h-2zM9 18h2v2H9zm4 0h2v2h-2zm-2 2h2v2h-2z",
  server: "M4 3h16v2H4zM2 5h2v4H2zm18 0h2v4h-2zM4 9h16v2H4zm0 4h16v2H4zM2 15h2v4H2zm18 0h2v4h-2zM4 19h16v2H4zM6 6h2v2H6zm0 10h2v2H6z",
  globe: "M8 2h8v2H8zM6 4h2v2H6zm10 0h2v2h-2zM4 6h2v2H4zm14 0h2v2h-2zM2 8h2v8H2zm18 0h2v8h-2zM4 16h2v2H4zm14 0h2v2h-2zM6 18h2v2H6zm10 0h2v2h-2zM8 20h8v2H8zM4 11h16v2H4zm7-7h2v2h-2zM9 6h2v5H9zm4 0h2v5h-2zM9 13h2v5H9zm4 0h2v5h-2zm-2 5h2v2h-2z",
  "chevron-right": "M14 11h2v2h-2zm-2-2h2v2h-2zm0 4h2v2h-2zm-2-6h2v2h-2zm0 8h2v2h-2zM8 5h2v2H8zm0 12h2v2H8z",
  calculator: "M4 2h16v2H4zm0 18h16v2H4zM4 4h2v16H4zm14 0h2v16h-2zM8 6h8v4H8zM8 12h2v2H8zm3 0h2v2h-2zm3 0h2v2h-2zM8 16h2v2H8zm3 0h2v2h-2zm3 0h2v2h-2z",
  note: "M4 2h12v2H4zM2 4h2v16H2zm2 16h14v2H4zm14-8h2v8h-2zM6 7h6v2H6zm0 4h4v2H6zm0 4h8v2H6zm12-13h2v2h-2zm2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2zm0-4h2v2h-2zm2-2h2v2h-2z",
  brush: "M18 2h4v4h-2v2h-2v2h-2v2h-2v2h-2v-2h-2v-2h2V8h2V6h2V4h2zM6 14h4v2h2v4h-2v2H2v-2h2v-4h2z",
  camera: "M2 7h2v12H2zm18 0h2v12h-2zM4 5h4v2H4zm12 0h4v2h-4zM8 3h8v2H8zM4 19h16v2H4zm6-9h4v2h-4zm-2 2h2v4H8zm6 0h2v4h-2zm-4 4h4v2h-4zm7-7h2v2h-2z",
  image: "M3 3h18v2H3zm0 16h18v2H3zM3 5h2v14H3zm16 0h2v14h-2zM7 7h3v3H7zm-2 10h2v-2h2v-2h2v2h2v-2h2v-2h2v2h2v2h-2v-2h-2v2h-2v2h-2v-2H9v2H7v2H5z",
  pulse: "M2 11h5v2H2zm5-4h2v4H7zm2-4h2v4H9zm2 4h2v10h-2zm2 10h2v4h-2zm2-8h2v8h-2zm2 2h5v2h-5z",
  trash: "M9 2h6v2h6v2H3V4h6zM5 8h2v12H5zm12 0h2v12h-2zM7 20h10v2H7zM9 9h2v9H9zm4 0h2v9h-2z",
  computer: "M3 3h18v2H3zm0 10h18v2H3zM3 5h2v8H3zm16 0h2v8h-2zM9 15h6v3H9zm-3 3h12v3H6z",
  bell: "M11 2h2v3h-2zM8 5h8v2H8zM6 7h2v8H6zm10 0h2v8h-2zM4 15h16v3H4zm6 4h4v2h-4z",
  volume: "M3 9h4v6H3zm4-2h2v10H7zm2-2h2v14H9zm5 4h2v6h-2zm3-3h2v2h-2zm0 10h2v2h-2zm2-8h2v8h-2z",
  mute: "M3 9h4v6H3zm4-2h2v10H7zm2-2h2v14H9zm5 4h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm0-4h2v2h-2zm-4 4h2v2h-2z",
  wifi: "M7 4h10v2H7zM4 6h3v2H4zm13 0h3v2h-3zM2 8h2v2H2zm18 0h2v2h-2zM9 9h6v2H9zm-3 2h3v2H6zm9 0h3v2h-3zm-4 3h2v2h-2zm-2 2h6v2H9zm2 2h2v2h-2z",
  lock: "M9 2h6v2H9zM7 4h2v6H7zm8 0h2v6h-2zM5 10h14v2H5zm0 10h14v2H5zm0-8h2v8H5zm12 0h2v8h-2zm-6 2h2v4h-2z",
  flag: "M5 2h2v20H5zm2 1h8v2H7zm8 2h4v2h-4zm-2 2h2v2h-2zm2 2h4v2h-4zm-8 2h8v2H7z",
  noughts: "M3 3h2v2H3zm2 2h2v2H5zm2 2h2v2H7zM7 3h2v2H7zM3 7h2v2H3zm12 8h4v2h-4zm-2 2h2v2h-2zm6 0h2v2h-2zm-4 2h4v2h-4zM11 2h2v20h-2zM2 11h20v2H2z",
  tiles: "M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8zm2 2v4h4v-4z",
  pong: "M3 6h2v8H3zm16 4h2v8h-2zM10 9h4v4h-4zM11 2h2v3h-2zm0 15h2v5h-2z",
  cards: "M3 3h10v2H3zm0 2h2v12H3zm2 10h4v2H5zm6-8h10v2H11zm0 2h2v12h-2zm8 0h2v12h-2zm-6 10h6v2h-6zm2-6h2v2h-2zm-1 2h4v2h-4z",
  pads: "M3 3h8v8H3zm10 0h8v2h-8zm0 2h2v4h-2zm6 0h2v4h-2zm-6 4h8v2h-8zM3 13h8v2H3zm0 2h2v4H3zm6 0h2v4H9zm-6 4h8v2H3zm10-6h8v8h-8z",
  sigma: "M5 3h14v4h-2V5H9v2h2v2h2v6h-2v2H9v2h8v-2h2v4H5v-2h2v-2h2v-2h2V9H9V7H7V5H5z",
  sudoku: "M2 2h20v2H2zm0 18h20v2H2zM2 4h2v16H2zm18 0h2v16h-2zM8 4h2v16H8zm6 0h2v16h-2zM4 8h16v2H4zm0 6h16v2H4z",
  fifteen: "M3 3h5v5H3zm7 0h5v5h-5zm7 0h4v5h-4zM3 10h5v5H3zm7 0h5v5h-5zm7 0h4v5h-4zM3 17h5v4H3zm7 0h5v4h-5z",
  bulb: "M9 2h6v2H9zM7 4h2v2H7zm8 0h2v2h-2zM5 6h2v6H5zm12 0h2v6h-2zM7 12h2v2H7zm8 0h2v2h-2zm-6 2h6v2H9zm0 3h6v2H9zm2 3h2v2h-2z",
  dice: "M4 3h16v2H4zm0 16h16v2H4zM3 4h2v16H3zm16 0h2v16h-2zM7 7h3v3H7zm7 0h3v3h-3zm-7 7h3v3H7zm7 0h3v3h-3z",
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
      shapeRendering="crispEdges"
    >
      <path d={paths[name]} />
    </svg>
  )
}

/** The RejectOS mark: a framed pixel R with a signal notch. */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={className} shapeRendering="crispEdges">
      <path fill="currentColor" d="M0 0h16v16H0z" />
      <path className="mark-cut" d={MARK_CUT} />
    </svg>
  )
}
