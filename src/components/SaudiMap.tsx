import { MAP_WIDTH, MAP_HEIGHT, toXY, fromXY, countryPath, NEIGHBOUR_CODES, radiusPx, pointInMapBounds } from '../lib/saudiMap';
import { SAUDI_CITIES } from '../lib/saudiPlaces';
import { t } from '../lib/i18n';

type Site = { id: string; name: string; lat: number; lng: number };
type Props = { sites: Site[]; pick: { lat: number; lng: number } | null; radiusM?: number; onPick: (lat: number, lng: number) => void };

// Map pin: the tip sits on the coordinate (0,0); the head is a circle above it.
const PIN = 'M0,0 C-4,-7 -9,-12 -9,-19 A9,9 0 1 1 9,-19 C9,-12 4,-7 0,0 Z';

// Click anywhere on the frame to place the site. Outline is real coastline; check the exact spot on a street map.
export default function SaudiMap({ sites, pick, radiusM = 150, onPick }: Props) {
  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
    const { lat, lng } = fromXY(x, y);
    if (pointInMapBounds(lat, lng)) onPick(lat, lng);
  }
  const pickXY = pick ? toXY(pick.lat, pick.lng) : null;
  const r = pick ? radiusPx(radiusM) : 0;
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label={t('Map of Saudi Arabia. Click to place the site.')}
        onClick={handleClick}
        style={{ display: 'block', width: '100%', height: 'auto', cursor: 'crosshair', background: 'var(--map-sea)', borderRadius: 12, border: '1px solid var(--border)' }}
      >
        {NEIGHBOUR_CODES.map(code => (
          <path key={code} d={countryPath(code)} style={{ fill: 'var(--map-neighbour, #e6e8eb)', stroke: 'var(--map-neighbour-line, #c5cdd2)' }} strokeWidth={0.8} strokeLinejoin="round" />
        ))}
        <path d={countryPath('SA')} style={{ fill: 'var(--map-land)', stroke: 'var(--brand)' }} strokeWidth={1.4} strokeLinejoin="round" />
        {SAUDI_CITIES.map(c => {
          const { x, y } = toXY(c.lat, c.lng);
          return <circle key={c.name} cx={x} cy={y} r={3} style={{ fill: 'var(--map-city)' }}><title>{c.name}</title></circle>;
        })}
        {sites.map(s => {
          const { x, y } = toXY(s.lat, s.lng);
          return (
            <g key={s.id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(0.85)`}>
              <path d={PIN} style={{ fill: 'var(--brand)', stroke: '#fff' }} strokeWidth={1.5} strokeLinejoin="round"><title>{s.name}</title></path>
              <circle cx={0} cy={-19} r={3.2} style={{ fill: '#fff' }} />
            </g>
          );
        })}
        {pickXY && (
          <g>
            <circle cx={pickXY.x} cy={pickXY.y} r={r} style={{ fill: 'var(--accent-orange)', fillOpacity: 0.12, stroke: 'var(--accent-orange)' }} strokeWidth={1.5} strokeDasharray="5 4"><title>{t('Check-in radius')}</title></circle>
            <g transform={`translate(${pickXY.x.toFixed(1)} ${pickXY.y.toFixed(1)}) scale(1.3)`}>
              <ellipse cx={0} cy={0.5} rx={5} ry={2} style={{ fill: 'rgb(16 40 70 / .25)' }} />
              <path d={PIN} style={{ fill: 'var(--accent-orange)', stroke: '#fff' }} strokeWidth={1.5} strokeLinejoin="round"><title>{t('Active site')}</title></path>
              <circle cx={0} cy={-19} r={3.2} style={{ fill: '#fff' }} />
            </g>
          </g>
        )}
      </svg>
      <figcaption className="form-note" style={{ marginTop: 6 }}>
        {t('Click the map to place the site. Blue pins are saved sites. The orange pin is the site you are placing or editing, and the dashed circle is its check-in radius.')}
      </figcaption>
    </figure>
  );
}
