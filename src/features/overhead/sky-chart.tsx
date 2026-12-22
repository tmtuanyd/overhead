import { gstime } from 'satellite.js';
import { useEffect, useMemo, useState } from 'react';

import { compassName, formatDegrees, formatTime } from '@/core/format';
import { createObserver, directionToLookAngle, type LookAngle } from '@/core/frames';
import type { Pass, PassPoint } from '@/core/passes';
import { loadStars, type Star } from '@/core/stars';
import { skyLight, sunElevation } from '@/core/sun';
import type { Vec3 } from '@/core/vec3';
import { SKY_COLORS } from '@/features/time/sky-colors';
import type { Place } from '@/state/store';

const RADIUS = 100;
const FAINTEST = 3.4;

/**
 * Horizon at the edge, straight up in the middle. East is on the left, as on a printed star
 * chart, because the chart is meant to be held overhead.
 */
function project({ azimuth, elevation }: LookAngle): { x: number; y: number } {
  const r = RADIUS * (1 - Math.max(0, elevation) / 90);
  const angle = (azimuth * Math.PI) / 180;
  return { x: -r * Math.sin(angle), y: -r * Math.cos(angle) };
}

const pathData = (points: readonly PassPoint[]): string =>
  points
    .map((point, i) => {
      const { x, y } = project(point);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');

/** Right ascension and declination turned with the Earth to that moment. */
function toEarthFixed(direction: Vec3, siderealTime: number): Vec3 {
  const cos = Math.cos(siderealTime);
  const sin = Math.sin(siderealTime);
  return {
    x: direction.x * cos + direction.y * sin,
    y: direction.y * cos - direction.x * sin,
    z: direction.z,
  };
}

function useBrightStars(): readonly Star[] {
  const [stars, setStars] = useState<readonly Star[]>([]);
  useEffect(() => {
    let current = true;
    loadStars().then(
      (all) => current && setStars(all.filter((star) => star.magnitude < FAINTEST)),
      // The chart is still useful without its stars.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);
  return stars;
}

/** The path of one pass across the sky, with the stars that will be behind it. */
export function SkyChart({ pass, place }: { readonly pass: Pass; readonly place: Place }) {
  const stars = useBrightStars();
  const { peak, visibility } = pass;
  const observer = useMemo(() => createObserver(place.latitude, place.longitude), [place]);
  const light = skyLight(sunElevation(observer, peak.time));
  const backdrop = useMemo(() => {
    if (light === 'day') return [];
    const sidereal = gstime(new Date(peak.time));
    return stars
      .map((star) => ({
        star,
        look: directionToLookAngle(observer, toEarthFixed(star.direction, sidereal)),
      }))
      .filter(({ look }) => look.elevation > 0);
  }, [stars, observer, peak.time, light]);

  const lit =
    visibility.kind === 'visible'
      ? pass.path.filter((p) => p.time >= visibility.from - 15_000 && p.time <= visibility.to + 15_000)
      : [];
  const top = project(peak);
  const marks = [pass.path[0], pass.path[pass.path.length - 1]];
  const onDay = light === 'day';
  const summary =
    `Rises in the ${compassName(marks[0].azimuth)}, peaks at ${formatDegrees(peak.elevation)} ` +
    `in the ${compassName(peak.azimuth)}, sets in the ${compassName(marks[1].azimuth)}.`;

  return (
    <figure>
      <svg viewBox="-122 -116 244 232" role="img" aria-label={summary} className="mx-auto w-full max-w-72">
        <circle r={RADIUS} fill={SKY_COLORS[light]} />
        <g fill="none" stroke={onDay ? '#00000030' : '#ffffff26'} strokeWidth="0.7">
          <circle r={RADIUS * (2 / 3)} />
          <circle r={RADIUS / 3} />
        </g>
        {backdrop.map(({ star, look }) => {
          const { x, y } = project(look);
          return (
            <circle
              key={`${star.direction.x},${star.direction.y}`}
              cx={x}
              cy={y}
              r={Math.max(0.5, 2 - star.magnitude * 0.45)}
              fill="#fff"
              opacity="0.75"
            />
          );
        })}
        <path
          d={pathData(pass.path)}
          fill="none"
          stroke={onDay ? '#0009' : '#fff9'}
          strokeWidth="1.2"
          strokeDasharray="1 3.5"
          strokeLinecap="round"
        />
        {lit.length > 1 && (
          <path d={pathData(lit)} fill="none" stroke="var(--color-sun)" strokeWidth="3" strokeLinecap="round" />
        )}
        <circle cx={top.x} cy={top.y} r="3.4" fill={onDay ? '#000' : '#fff'} />
        {marks.map((mark, i) => {
          const { x, y } = project(mark);
          return <circle key={i} cx={x} cy={y} r="2.4" fill={onDay ? '#000' : '#fff'} />;
        })}
        <g fill="var(--color-dim)" fontSize="11" textAnchor="middle">
          <text y={-RADIUS - 5}>N</text>
          <text y={RADIUS + 13}>S</text>
          <text x={-RADIUS - 11} y="4">
            E
          </text>
          <text x={RADIUS + 12} y="4">
            W
          </text>
        </g>
      </svg>
      <figcaption className="mt-1 text-center text-sm text-dim">
        The sky at {formatTime(peak.time, place.zone)}. Hold it over your head: east is on the left.
      </figcaption>
    </figure>
  );
}
