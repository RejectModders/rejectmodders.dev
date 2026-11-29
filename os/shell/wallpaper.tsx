// The desktop's wallpaper. Settings renders the same one small for its previews.

const traces = [
  "M-20 180H360L420 240H760L820 180H1100",
  "M1620 120H1300L1240 180V420L1300 480H1620",
  "M200 1020V760L260 700H640L700 640V520",
  "M1620 760H1180L1120 820V1020",
  "M900 1020V880L960 820H1060",
  "M-20 520H120L180 580V700",
  "M520 -20V80L580 140H980L1040 80V-20",
  "M1400 1020V900L1460 840H1620",
  "M-20 860H80L140 920V1020",
]
const vias: [number, number][] = [[1100, 180], [700, 520], [1060, 820], [180, 700], [1240, 300]]

// The Arcade floor, in percent of the screen: rows spread out towards the viewer
// and rays leave one point on the horizon.
const HORIZON = 66
const rows = [HORIZON, 67.2, 69.1, 71.9, 75.8, 81.2, 88.6, 98.5]
const rays = Array.from({ length: 25 }, (_, i) => 50 + (i - 12) * 14)

export function Wallpaper({ desk }: { desk?: boolean }) {
  return (
    <span className={desk ? "wallpaper desk" : "wallpaper"} aria-hidden="true">
      <svg className="floor" viewBox="0 0 100 100" preserveAspectRatio="none">
        {rows.map((y) => (
          <path key={y} d={`M0 ${y}H100`} />
        ))}
        {rays.map((x) => (
          <path key={x} d={`M50 ${HORIZON}L${x} 100`} />
        ))}
      </svg>
      <svg className="circuit" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <g className="traces">
          {traces.map((d) => (
            <path key={d} d={d} />
          ))}
          {vias.map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="6" />
          ))}
        </g>
        <g className="pulses">
          {traces.slice(0, 5).map((d, i) => (
            <path key={d} d={d} pathLength={100} style={{ animationDelay: `${i * -2.3}s`, animationDuration: `${9 + i * 2}s` }} />
          ))}
        </g>
      </svg>
    </span>
  )
}
