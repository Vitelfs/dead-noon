import type { CSSProperties } from 'react';
import type { Crosshair } from '../stores/settings.ts';

/** The mark itself, around the point where it is placed. `--gap` comes from whoever shows it. */
export function CrosshairMark({ look }: { look: Crosshair }) {
  const { shape, thickness: t, size } = look;
  const long = Math.round(8 * size);
  const half = t / 2;
  const gap = 'var(--gap)';
  const bar = (style: CSSProperties) => <i style={style} />;
  const across = { height: t, top: -half, width: long };
  const down = { width: t, left: -half, height: long };
  const corner = Math.round(5 * size);
  return (
    <div
      className="reticle"
      data-outline={look.outline}
      style={{ '--color': look.color, opacity: look.opacity } as CSSProperties}
    >
      {(shape === 'cross' || shape === 'tee') && (
        <>
          {shape === 'cross' && bar({ ...down, bottom: gap })}
          {bar({ ...down, top: gap })}
          {bar({ ...across, right: gap })}
          {bar({ ...across, left: gap })}
        </>
      )}
      {shape === 'circle' && (
        <b
          style={{
            borderWidth: t,
            width: `calc((${gap} + ${long / 2}px) * 2)`,
            height: `calc((${gap} + ${long / 2}px) * 2)`,
          }}
        />
      )}
      {shape === 'brackets' &&
        ([-1, 1] as const).map((s) => {
          const side = s < 0 ? 'right' : 'left';
          return (
            <span key={s}>
              {bar({ width: t, height: long * 2, top: -long, [side]: `calc(${gap} + ${corner}px)` })}
              {bar({ width: corner, height: t, top: -long, [side]: gap })}
              {bar({ width: corner, height: t, top: long - t, [side]: gap })}
            </span>
          );
        })}
      {(look.dot || shape === 'dot') && <CentreDot look={look} />}
    </div>
  );
}

/** Also what is left on the screen while aiming. */
export function CentreDot({ look }: { look: Crosshair }) {
  const d = Math.max(3, Math.round((look.shape === 'dot' ? 3 : 1.5) * look.size + look.thickness / 2));
  return <i className="rounded-full" style={{ width: d, height: d, left: -d / 2, top: -d / 2 }} />;
}
