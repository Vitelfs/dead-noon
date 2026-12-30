import type { GunId, HeldId, OutlawTeam } from '@dead-noon/shared-types';
import { GUNS } from '@dead-noon/game-core';
import { cn } from '@dead-noon/ui';
import { type CSSProperties, Fragment, type ReactNode, useEffect, useState } from 'react';
import {
  type KillLine,
  outlawElements,
  type OutlawUi,
  type TargetHint,
  useOutlaw,
} from '../stores/outlaw.ts';
import { useMatch } from '../stores/match.ts';
import { usePreferences } from '../stores/settings.ts';
import { CentreDot, CrosshairMark } from './CrosshairMark.tsx';
import { GunPicker } from './GunPicker.tsx';
import { GunStats } from './GunStats.tsx';
import {
  AMMO_NAMES,
  BOT_NAMES,
  GUN_NAMES,
  keyName,
  OUTLAW_MODE_NAMES,
  plural,
  TEAM_NAMES,
  TEAM_TEXT,
  TOOL_NAMES,
} from './labels.ts';

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** True until some time after `key` changes. */
function useFresh(key: unknown, ms: number): boolean {
  const [stale, setStale] = useState<unknown>(null);
  useEffect(() => {
    const timer = setTimeout(() => setStale(key), ms);
    return () => clearTimeout(timer);
  }, [key, ms]);
  return key !== null && stale !== key;
}

function Reticle() {
  const look = usePreferences((s) => s.settings.outlaw.crosshair);
  return (
    <>
      <div
        ref={(el) => void (outlawElements.focus = el)}
        className="focus absolute inset-0 opacity-0"
        aria-hidden
      />
      <div
        ref={(el) => void (outlawElements.crosshair = el)}
        className="absolute top-1/2 left-1/2 opacity-0"
        data-testid="outlaw-crosshair"
      >
        <CrosshairMark look={look} />
      </div>
      <div
        ref={(el) => void (outlawElements.dot = el)}
        className="absolute top-1/2 left-1/2 opacity-0"
        data-testid="aim-dot"
      >
        <div className="reticle" data-outline="true" style={{ '--color': look.color } as CSSProperties}>
          <CentreDot look={look} />
        </div>
      </div>
      <div
        ref={(el) => void (outlawElements.hitmarker = el)}
        className="hitmarker crosshair absolute top-1/2 left-1/2 opacity-0"
        aria-hidden
      >
        <i className="bottom-2 -left-px h-2.5 w-0.5" />
        <i className="top-2 -left-px h-2.5 w-0.5" />
        <i className="-top-px right-2 h-0.5 w-2.5" />
        <i className="-top-px left-2 h-0.5 w-2.5" />
      </div>
      <div
        ref={(el) => void (outlawElements.direction = el)}
        className="absolute top-1/2 left-1/2 size-0 opacity-0"
        aria-hidden
      >
        <svg className="absolute -top-36 -left-16 h-9 w-32 text-ember" viewBox="0 0 128 36">
          <path d="M4 34 Q64 -14 124 34 Q64 6 4 34Z" fill="currentColor" stroke="#1b120d" strokeWidth="1.5" />
        </svg>
      </div>
      <div
        ref={(el) => void (outlawElements.action = el)}
        className="absolute top-1/2 left-1/2 mt-9 h-1.5 w-28 -translate-x-1/2 bg-ink/75 opacity-0"
        aria-hidden
      >
        <div className="h-full origin-left bg-brass" style={{ transform: 'scaleX(var(--k, 0))' }} />
      </div>
    </>
  );
}

/** Name of what is carried, alone or as a pair. */
const nameOf = (gun: GunId, twin: boolean) => (twin ? `Par: ${GUN_NAMES[gun]}` : GUN_NAMES[gun]);

function hintText(t: TargetHint, { carried }: OutlawUi): string {
  if (t.kind === 'supply') return 'Segure para abrir a caixa';
  if (t.kind === 'door') return t.open ? 'Fechar' : 'Abrir';
  if (t.kind === 'bandage') return 'Pegar bandagem';
  if (t.kind === 'dynamite') return 'Pegar dinamite';
  if (t.kind === 'ammo') return `${AMMO_NAMES[t.type]} (${t.amount})`;
  const id = t.type as GunId;
  const same = carried.find((c) => c?.id === id);
  if (same)
    return same.twin
      ? `Pegar munição: ${GUN_NAMES[id]}`
      : `${GUN_NAMES[id]}: uma em cada mão, com menos precisão`;
  const replaced = carried.find((c) => c && GUNS[c.id].slot === GUNS[id].slot)?.id;
  const swap = replaced ? `, no lugar de ${GUN_NAMES[replaced]}` : '';
  return `${GUN_NAMES[id]} (${plural(t.amount, 'bala', 'balas')})${swap}`;
}

function Prompt({ ui }: { ui: OutlawUi }) {
  const key = usePreferences((s) => s.settings.outlaw.keys.interact);
  const note = useOutlaw((s) => s.note);
  const fresh = useFresh(note?.id ?? null, 1600);
  return (
    <div className="absolute inset-x-0 top-[60%] flex flex-col items-center gap-2 text-center" role="status">
      {ui.target && (
        <p className="on-scene flex items-center gap-2.5 text-xl font-semibold" data-testid="prompt">
          <kbd className="grid min-w-8 place-items-center border-2 border-bone/80 bg-ink/70 px-1.5 font-sans text-lg leading-7 font-bold">
            {keyName(key)}
          </kbd>
          {hintText(ui.target, ui)}
        </p>
      )}
      {ui.target?.kind === 'weapon' && <GunStats compact gun={ui.target.type as GunId} />}
      {fresh && note && <p className="on-scene text-xl font-semibold text-brass">{note.text}</p>}
    </div>
  );
}

const Name = ({ team, children }: { team: OutlawTeam; children: ReactNode }) => (
  <b className={TEAM_TEXT[team]}>{children}</b>
);

function KillFeed({ kills }: { kills: KillLine[] }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!kills.length) return;
    const timer = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(timer);
  }, [kills]);
  return (
    <ul className="absolute top-5 right-6 flex flex-col items-end gap-1 text-lg" aria-label="Eliminações">
      {kills
        .filter((k) => now - k.at < 7000)
        .map((k) => (
          <li
            key={k.id}
            className={cn('on-scene bg-ink/45 px-2.5 py-0.5', k.mine && 'bg-ink/75 ring-1 ring-brass/70')}
          >
            {k.alone ? (
              <>
                <Name team={k.victimTeam}>{k.victim}</Name> <span className="text-brass">se explodiu</span>
              </>
            ) : (
              <>
                <Name team={k.killerTeam}>{k.killer}</Name>{' '}
                <span className="text-brass">{TOOL_NAMES[k.gun]}</span>
                {k.headshot && <span className="text-ember"> na cabeça</span>}
                {k.backstab && <span className="text-ember"> pelas costas</span>}
                {k.pierced && <span className="text-bone/80"> através da cobertura</span>}{' '}
                <Name team={k.victimTeam}>{k.victim}</Name>
                {k.bounty > 0 && <span className="font-bold text-brass"> +{k.bounty}</span>}
              </>
            )}
          </li>
        ))}
    </ul>
  );
}

function Vitals({ ui }: { ui: OutlawUi }) {
  const heal = usePreferences((s) => s.settings.outlaw.keys.heal);
  return (
    <div className="absolute bottom-6 left-6 w-60">
      <div
        ref={(el) => void (outlawElements.stamina = el)}
        className="stamina mb-1.5 h-1 w-40 bg-ink/70 opacity-0 transition-opacity duration-300"
        aria-hidden
      >
        <div className="h-full origin-left bg-brass" style={{ transform: 'scaleX(var(--k, 1))' }} />
      </div>
      <div className="flex items-end gap-3">
        <span
          className={cn('on-scene font-display text-5xl leading-none', ui.health <= 34 && 'text-ember')}
          data-testid="health"
          aria-label="Vida"
        >
          {ui.health}
        </span>
        <div className="mb-1 h-2.5 flex-1 bg-ink/70 ring-1 ring-ink/70">
          <div
            className={cn('h-full transition-[width] duration-200', ui.health > 34 ? 'bg-bone' : 'bg-ember')}
            style={{ width: `${ui.health}%` }}
          />
        </div>
      </div>
      <p className="on-scene mt-1.5 text-lg" data-testid="bandages">
        {ui.bandages > 0 ? (
          <>
            {plural(ui.bandages, 'bandagem', 'bandagens')}
            {ui.health < 100 && <span className="text-brass"> ({keyName(heal)} para usar)</span>}
          </>
        ) : (
          <span className="text-bone/70">Sem bandagens</span>
        )}
      </p>
    </div>
  );
}

/** The three places, with the one in hand marked. */
function Places({ ui }: { ui: OutlawUi }) {
  const keys = usePreferences((s) => s.settings.outlaw.keys);
  const places: [key: string, id: HeldId | null, twin: boolean][] = [
    [keys.slot1, ui.carried[0]?.id ?? null, ui.carried[0]?.twin ?? false],
    [keys.slot2, ui.carried[1]?.id ?? null, ui.carried[1]?.twin ?? false],
    [keys.slot3, ui.blade, false],
  ];
  return (
    <ul className="mt-1 text-lg leading-snug" aria-label="Armas" data-testid="places">
      {places.map(([key, id, twin], slot) => (
        <li key={slot} className={cn(slot === ui.slot ? 'font-semibold text-brass' : 'text-bone/75')}>
          {id ? (nameOf as (gun: HeldId, twin: boolean) => string)(id, twin) : 'Vazio'}
          <kbd className="ml-2 inline-block w-5 text-center font-sans font-bold">{keyName(key)}</kbd>
        </li>
      ))}
    </ul>
  );
}

function Weapon({ ui }: { ui: OutlawUi }) {
  const throwKey = usePreferences((s) => s.settings.outlaw.keys.dynamite);
  const blade = ui.slot === 2;
  const empty = ui.rounds + ui.reserve === 0;
  const low = ui.rounds <= ui.capacity * 0.2;
  const magazines = Math.ceil(ui.reserve / ui.capacity);
  return (
    <div className="on-scene absolute right-6 bottom-6 text-right">
      <p className="text-xl font-semibold" data-testid="gun">
        {blade ? GUN_NAMES[ui.blade] : nameOf(ui.gun, ui.carried[ui.slot]?.twin ?? false)}
      </p>
      {blade ? (
        <p className="text-lg text-bone/85">Pelas costas, mata com um golpe</p>
      ) : (
        <>
          <div className="mt-1 flex items-end justify-end gap-3">
            <span className="mb-1.5 flex gap-0.5" aria-hidden>
              {Array.from({ length: ui.capacity }, (_, i) => (
                <i
                  key={i}
                  className={cn(
                    'h-4 w-1.5 ring-1 ring-ink/70',
                    i < ui.capacity - ui.rounds ? 'bg-ink/50' : low ? 'bg-ember' : 'bg-brass',
                  )}
                />
              ))}
            </span>
            <span
              className={cn('font-display text-5xl leading-none', empty && 'text-ember')}
              data-testid="ammo"
              aria-label="Munição carregada e na reserva"
            >
              {ui.rounds}
              <span className="text-2xl text-bone/80"> / {ui.reserve}</span>
            </span>
          </div>
          <p className={cn('text-lg', !magazines && 'text-ember')} data-testid="magazines">
            {magazines ? `${plural(magazines, 'pente', 'pentes')} de reserva` : 'Sem pentes de reserva'}
          </p>
        </>
      )}
      <p className="mt-1 flex items-center justify-end gap-2 text-lg" data-testid="dynamite">
        <span className={cn('font-semibold', !ui.dynamite && 'text-bone/70')}>
          {ui.dynamite ? `Dinamite (${keyName(throwKey)})` : 'Sem dinamite'}
        </span>
        {Array.from({ length: ui.dynamite }, (_, i) => (
          <i key={i} className="h-5 w-2 bg-ember ring-1 ring-ink/70" aria-hidden />
        ))}
      </p>
      <Places ui={ui} />
    </div>
  );
}

/** Rounds won out of the ones needed. */
function Rounds({ won, needed, className }: { won: number; needed: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-1', className)} aria-label={plural(won, 'round', 'rounds')}>
      {Array.from({ length: needed }, (_, i) => (
        <i key={i} className={cn('size-2.5 rotate-45 border border-current', i < won && 'bg-current')} />
      ))}
    </span>
  );
}

function Supply({ ui: { supply } }: { ui: OutlawUi }) {
  if (!supply) return null;
  const { landsIn, by, mine, progress, distance } = supply;
  return (
    <p className="text-lg whitespace-nowrap" data-testid="supply">
      {landsIn > 0
        ? `Suprimentos chegam em ${landsIn}`
        : by
          ? `${mine ? 'Você está' : `${by} está`} abrindo a caixa: ${Math.round(progress * 100)}%`
          : `Suprimentos a ${distance} m`}
    </p>
  );
}

/** News for the whole town, for a few seconds. */
function Headline() {
  const news = useOutlaw((s) => s.news);
  const fresh = useFresh(news?.id ?? null, 4500);
  if (!fresh || !news) return null;
  const text =
    news.kind === 'wanted'
      ? `${news.mine ? 'Você está sendo procurado' : `${news.name} está sendo procurado`}: +${news.bounty}`
      : news.kind === 'supply'
        ? 'Caixa de suprimentos a caminho'
        : `${news.mine ? 'Você abriu' : `${news.name} abriu`} a caixa${news.rare ? ' e achou um Sharps' : ''}`;
  return (
    <p
      key={news.id}
      className="stamp on-scene absolute inset-x-0 top-[25%] text-center font-display text-3xl text-brass"
      role="status"
    >
      {text}
    </p>
  );
}

function Score({ ui }: { ui: OutlawUi }) {
  const place = ui.players.findIndex((p) => p.id === ui.localId);
  const me = ui.players[place];
  const rival = ui.players[place === 0 ? 1 : 0];
  const needed = Math.ceil(ui.settings.rounds / 2);
  const several = ui.settings.rounds > 1;
  const gang = (team: 1 | 2) => (
    <span className={cn('flex items-center gap-2.5', TEAM_TEXT[team], team === 1 && 'flex-row-reverse')}>
      <b className="font-display text-4xl leading-none" data-testid={`team-${team}`}>
        {ui.teamPoints[team - 1]}
      </b>
      {several && <Rounds won={ui.teamRounds[team - 1]!} needed={needed} />}
    </span>
  );
  return (
    <div className="on-scene absolute top-4 left-1/2 -translate-x-1/2 text-center" data-testid="score">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-5">
        {ui.settings.mode === 'tdm' ? gang(1) : <span />}
        <p className={cn('font-display text-4xl leading-none', ui.secondsLeft <= 30 && 'text-ember')}>
          {clock(ui.secondsLeft)}
        </p>
        {ui.settings.mode === 'tdm' ? gang(2) : <span />}
      </div>
      <p className="mt-1 text-lg whitespace-nowrap">
        {several && <span className="text-bone/85">Round {ui.round}. </span>}
        {ui.settings.mode === 'tdm' ? (
          <span className="text-bone/85">Até {ui.settings.pointLimit}</span>
        ) : (
          me && (
            <>
              <b className="text-brass">
                {place + 1}º, {plural(me.roundPoints, 'ponto', 'pontos')}
              </b>
              {rival && (
                <span className="text-bone/85">
                  {' '}
                  contra {rival.roundPoints} de {rival.name}
                </span>
              )}
              {several && <Rounds won={me.roundsWon} needed={needed} className="ml-2.5 text-brass" />}
            </>
          )
        )}
      </p>
      {me && me.bounty > 0 && (
        <p className="text-lg font-semibold whitespace-nowrap text-ember" data-testid="bounty">
          Procurado: sua cabeça vale +{me.bounty}
        </p>
      )}
      <Supply ui={ui} />
    </div>
  );
}

export function Scoreboard({ ui, title }: { ui: OutlawUi; title?: string }) {
  const teams = ui.settings.mode === 'tdm';
  const several = ui.settings.rounds > 1;
  const whole = ui.phase === 'ENDED';
  const head = 'pl-5 text-right font-medium';
  const crowded = ui.players.length > 8;
  return (
    <table
      className={cn('on-scene w-full tabular-nums', crowded ? 'text-lg leading-tight' : 'text-xl')}
      data-testid="scoreboard"
    >
      {title && <caption className="mb-2 text-left font-display text-3xl">{title}</caption>}
      <thead>
        <tr className="border-b border-bone/40 text-lg text-bone/80">
          <th scope="col" className="py-1 text-left font-medium">
            Pistoleiro
          </th>
          {several && !teams && (
            <th scope="col" className={head}>
              Rounds
            </th>
          )}
          {!whole && (
            <th scope="col" className={head}>
              Pontos
            </th>
          )}
          <th scope="col" className={head}>
            Eliminações
          </th>
          <th scope="col" className={head}>
            Mortes
          </th>
          <th scope="col" className={head}>
            Atraso
          </th>
        </tr>
      </thead>
      <tbody>
        {ui.players.map((p, i) => (
          <Fragment key={p.id}>
            {teams && p.team !== ui.players[i - 1]?.team && p.team > 0 && (
              <tr className={cn('text-lg font-bold', TEAM_TEXT[p.team])}>
                <th scope="rowgroup" className="pt-3 text-left">
                  {TEAM_NAMES[p.team]}
                </th>
                <td className="pt-3 text-right">{whole && several ? '' : ui.teamPoints[p.team - 1]}</td>
                <td colSpan={whole ? 2 : 3} className="pt-3 text-right">
                  {several && plural(ui.teamRounds[p.team - 1]!, 'round', 'rounds')}
                </td>
              </tr>
            )}
            <tr className={cn(p.id === ui.localId && 'text-brass')}>
              <th scope="row" className={cn('max-w-52 truncate text-left font-semibold', !crowded && 'py-1')}>
                {p.name}
                {p.bot && <span className="text-lg font-medium text-bone/70"> (bot)</span>}
                {!whole && p.bounty > 0 && (
                  <span className="text-lg text-ember"> procurado, +{p.bounty}</span>
                )}
              </th>
              {several && !teams && <td className="text-right">{p.roundsWon}</td>}
              {!whole && <td className="text-right font-bold">{p.roundPoints}</td>}
              <td className={cn('text-right', whole && 'font-bold')}>{whole ? p.kills : p.roundKills}</td>
              <td className="text-right">{p.deaths}</td>
              <td className="text-right text-lg text-bone/75">
                {p.bot ? BOT_NAMES[p.bot] : p.connected ? `${p.pingMs} ms` : 'caiu'}
              </td>
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

/** Who won, in words. `own` is true when it was the local player or their gang. */
export function verdict(ui: OutlawUi): { text: string; own: boolean } {
  const me = ui.players.find((p) => p.id === ui.localId);
  if (ui.settings.mode === 'tdm') {
    if (!ui.winnerTeam) return { text: 'Empate', own: false };
    return { text: `${TEAM_NAMES[ui.winnerTeam]} venceu`, own: ui.winnerTeam === me?.team };
  }
  const winner = ui.players.find((p) => p.id === ui.winnerId);
  return { text: winner ? `${winner.name} venceu` : 'Empate', own: winner !== undefined && winner === me };
}

function RoundEnd({ ui }: { ui: OutlawUi }) {
  const { text, own } = verdict(ui);
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink/70" role="status" data-testid="round-end">
      <div className="w-full max-w-2xl p-6 text-center">
        <p className="on-scene text-2xl">Fim do round {ui.round}</p>
        <p
          className={cn(
            'stamp on-scene mb-6 font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-none',
            own && 'text-brass',
          )}
        >
          {own ? (ui.settings.mode === 'tdm' ? 'O round é do seu bando' : 'O round é seu') : text}
        </p>
        <Scoreboard ui={ui} />
        <p className="on-scene mt-5 text-xl">Próximo round em {ui.secondsLeft}</p>
      </div>
    </div>
  );
}

function Fallen({ ui }: { ui: OutlawUi }) {
  const nemesis = useOutlaw((s) => s.nemesis);
  const me = ui.players.find((p) => p.id === ui.localId);
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-end bg-linear-to-t from-ink/85 via-ink/25 to-transparent pb-[7dvh] text-center"
      role="status"
      data-testid="fallen"
    >
      <p className="stamp on-scene font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-none">Você tombou</p>
      {nemesis && (
        <p className="on-scene mt-3 text-2xl">
          {nemesis.self ? (
            'Pela própria explosão'
          ) : (
            <>
              <b>{nemesis.name}</b>, {TOOL_NAMES[nemesis.gun]}
              {nemesis.headshot && ', na cabeça'}
              {nemesis.backstab && ', pelas costas'}
            </>
          )}
        </p>
      )}
      <p className="on-scene mt-1 text-xl text-bone/85">
        {me &&
          `${plural(me.roundKills, 'eliminação', 'eliminações')}, ${plural(me.deaths, 'morte', 'mortes')}. `}
        {ui.respawnIn > 0 ? `De volta em ${ui.respawnIn}` : 'Voltando…'}
      </p>
      <p className="on-scene mt-4 mb-2 text-lg">Voltar com quais armas?</p>
      <GunPicker value={ui.loadout} blade={ui.nextBlade} className="px-6" />
    </div>
  );
}

export function OutlawHud({ ui }: { ui: OutlawUi }) {
  const { kills, scores } = useOutlaw();
  const { pointerLocked, settingsOpen } = useMatch();
  const countdown = ui.phase === 'COUNTDOWN';
  const over = ui.phase === 'ROUND_END';
  const { settings } = ui;
  const team = ui.players.find((p) => p.id === ui.localId)?.team ?? 0;
  return (
    <div
      className="pointer-events-none absolute inset-0 select-none"
      data-testid="outlaw-hud"
      data-phase={ui.phase}
    >
      <div
        ref={(el) => void (outlawElements.hurt = el)}
        className="hurt absolute inset-0 opacity-0"
        aria-hidden
      />
      <Reticle />
      {ui.alive && (
        <>
          <Vitals ui={ui} />
          <Weapon ui={ui} />
          <Prompt ui={ui} />
          {ui.shielded && !countdown && (
            <p className="on-scene absolute inset-x-0 bottom-[22%] text-center text-lg font-semibold text-brass">
              Protegido até atirar
            </p>
          )}
        </>
      )}
      {!countdown && <Score ui={ui} />}
      <Headline />
      <KillFeed kills={kills} />
      {countdown && (
        <div className="absolute inset-x-0 top-[14%] text-center" role="status">
          <p className="on-scene text-2xl">
            {settings.rounds > 1 && `Round ${ui.round} de ${settings.rounds}. `}
            {OUTLAW_MODE_NAMES[settings.mode].name} até {settings.pointLimit} pontos
          </p>
          {team > 0 && (
            <p className={cn('on-scene text-2xl font-bold', TEAM_TEXT[team])}>Você é do {TEAM_NAMES[team]}</p>
          )}
          <p key={ui.secondsLeft} className="stamp on-scene mt-2 font-display text-8xl leading-none">
            {ui.secondsLeft}
          </p>
          <GunPicker value={ui.loadout} blade={ui.nextBlade} className="mt-4 px-6" />
        </div>
      )}
      {!ui.alive && !countdown && !over && <Fallen ui={ui} />}
      {over && <RoundEnd ui={ui} />}
      {scores && !over && (
        <div className="absolute inset-0 grid place-items-center bg-ink/70">
          <div className="w-full max-w-2xl p-6">
            <Scoreboard ui={ui} title={`Até ${settings.pointLimit} pontos`} />
          </div>
        </div>
      )}
      {!pointerLocked && !settingsOpen && (
        <p
          className={cn(
            'on-scene absolute inset-x-0 text-center text-2xl font-semibold',
            countdown ? 'top-[86%]' : 'top-[44%]',
          )}
          role="status"
        >
          Clique para controlar a mira
        </p>
      )}
    </div>
  );
}
