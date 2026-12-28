import { cosmeticName, WEAPONS } from '@dead-noon/game-core';
import { cn } from '@dead-noon/ui';
import type { ReactNode } from 'react';
import { hudElements, type UiMatch, type UiPlayer, useMatch } from '../stores/match.ts';
import { usePreferences } from '../stores/settings.ts';
import { keyName } from './labels.ts';

function Duelist({ player, side, rounds }: { player: UiPlayer; side: 'left' | 'right'; rounds: number }) {
  const right = side === 'right';
  return (
    <div className={cn('on-scene w-[min(17rem,38vw)]', right && 'text-right')}>
      <div className={cn('flex items-baseline justify-between gap-3', right && 'flex-row-reverse')}>
        <span className="truncate text-2xl font-bold">{player.name}</span>
        <span
          className={cn('flex gap-1.5', right && 'flex-row-reverse')}
          aria-label={`${player.roundsWon} rodadas vencidas`}
        >
          {Array.from({ length: rounds }, (_, i) => (
            <i
              key={i}
              className={cn(
                'h-4 w-2 rounded-t-full border border-brass ring-1 ring-ink/70',
                i < player.roundsWon && 'bg-brass',
              )}
            />
          ))}
        </span>
      </div>
      <div
        className="mt-1 h-2 bg-ink/70 ring-1 ring-ink/70"
        role="meter"
        aria-label={`Vida de ${player.name}`}
        aria-valuenow={player.health}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            'h-full transition-[width] duration-200',
            right && 'ml-auto',
            player.health > 40 ? 'bg-bone' : 'bg-ember',
          )}
          style={{ width: `${player.health}%` }}
        />
      </div>
      {player.disarmed && player.health > 0 && <p className="mt-1 font-semibold text-brass">Desarmado</p>}
      {!player.connected && <p className="mt-1 font-semibold text-brass">Reconectando…</p>}
    </div>
  );
}

function Crosshair() {
  return (
    <div
      ref={(el) => void (hudElements.crosshair = el)}
      className="crosshair absolute top-0 left-0 opacity-0"
      data-testid="crosshair"
    >
      <i className="-top-px -left-px size-0.5" />
      <i className="-left-px h-2.5 w-0.5" style={{ bottom: 'var(--gap)' }} />
      <i className="-left-px h-2.5 w-0.5" style={{ top: 'var(--gap)' }} />
      <i className="-top-px h-0.5 w-2.5" style={{ right: 'var(--gap)' }} />
      <i className="-top-px h-0.5 w-2.5" style={{ left: 'var(--gap)' }} />
    </div>
  );
}

function RoundResult({ match }: { match: UiMatch }) {
  const winner = match.players.find((p) => p.id === match.roundWinnerId);
  const won = match.roundWinnerId === match.localId;
  const me = match.players.find((p) => p.id === match.localId);
  let title = match.spectating ? `${winner?.name} de pé` : won ? 'De pé' : 'Você tombou';
  let detail: ReactNode = `${winner?.name} vence a rodada`;
  switch (match.roundReason) {
    case 'FALSE_START':
      title = won || match.spectating ? 'Saque antecipado' : 'Você sacou cedo';
      break;
    case 'SIMULTANEOUS':
      title = 'Os dois tombaram';
      detail = 'Tiros simultâneos. A rodada será repetida.';
      break;
    case 'DISARMED':
      title = winner
        ? won || match.spectating
          ? 'Os dois desarmados'
          : 'Você sangrou mais'
        : 'Os dois desarmados';
      detail = winner ? `${winner.name} sangrou menos e vence a rodada` : 'A rodada será repetida.';
      break;
    case 'TIME_LIMIT':
      title = winner ? (won ? 'De pé' : 'Tempo esgotado') : 'Ninguém caiu';
      if (!winner) detail = 'A rodada será repetida.';
      break;
    default:
      if (me?.stats.lastReaction)
        detail = `${winner?.name} vence a rodada. Seu saque: ${me.stats.lastReaction} ms`;
  }
  return (
    <div className="absolute inset-x-0 bottom-[13dvh] text-center" role="status">
      <p className="stamp on-scene font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-none">{title}</p>
      <p className="on-scene mt-2 text-xl font-medium">{detail}</p>
    </div>
  );
}

function Intro({ match }: { match: UiMatch }) {
  const [a, b] = match.players;
  return (
    <div className="letterbox absolute inset-0">
      <div className="absolute inset-x-6 bottom-[11dvh] flex items-end justify-between gap-6">
        {[a, b].map(
          (p, i) =>
            p && (
              <div key={p.id} className={cn('on-scene', i === 1 && 'text-right')}>
                <p className="font-display text-[clamp(1.6rem,4vw,3.2rem)] leading-tight">{p.name}</p>
                <p className="text-xl text-brass">{cosmeticName('title', p.cosmetics.title)}</p>
                <p className="text-lg">{WEAPONS[p.weapon].name}</p>
              </div>
            ),
        )}
      </div>
      {!match.spectating && (
        <p className="absolute right-6 bottom-[2.5dvh] z-10 text-base text-bone/70">Enter para pular</p>
      )}
    </div>
  );
}

function Finisher({ match, finishKey }: { match: UiMatch; finishKey: string }) {
  const mine = match.roundWinnerId === match.localId;
  const winner = match.players.find((p) => p.id === match.roundWinnerId);
  return (
    <div className="letterbox absolute inset-0">
      {match.phase === 'FINISHER' && (
        <div className="absolute inset-x-0 bottom-[12dvh] text-center" role="status">
          {mine ? (
            <>
              <p className="stamp on-scene font-display text-[clamp(2.4rem,6.5vw,5rem)] leading-none text-ember">
                Acabe com isso
              </p>
              <p className="on-scene mt-3 text-2xl font-semibold">
                <b className="text-brass">{finishKey}</b> finaliza. {match.secondsLeft}
              </p>
            </>
          ) : (
            <p className="on-scene text-2xl font-semibold">
              {winner?.name} decide o fim. {match.secondsLeft}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function Hud({ match }: { match: UiMatch }) {
  const feedback = useMatch((s) => s.feedback);
  const locked = useMatch((s) => s.pointerLocked);
  const keys = usePreferences((s) => s.settings.keys);
  const me = match.players.find((p) => p.id === match.localId);
  // The crowd sees the first duelist on the left.
  const left = me ?? match.players[0];
  const other = match.players.find((p) => p !== left);
  const { phase, count } = match;
  const finishing = phase === 'FINISHER' || phase === 'EXECUTION';
  const fighting = match.signalled && phase !== 'ROUND_END';
  const opponentAway =
    phase === 'COUNTDOWN' && count === null && !match.signalled && other && !other.connected;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-testid="hud"
      data-phase={phase}
      data-signalled={match.signalled}
    >
      <div ref={(el) => void (hudElements.flash = el)} className="absolute inset-0 bg-[#ffe9c0] opacity-0" />
      <div
        ref={(el) => void (hudElements.hurt = el)}
        className="absolute inset-0 opacity-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 35%, rgb(150 25 10 / 0.75))' }}
      />
      {phase === 'INTRO' && <Intro match={match} />}

      {finishing && <Finisher match={match} finishKey={keyName(keys.finish)} />}

      {phase !== 'INTRO' && phase !== 'LOADING' && !finishing && (
        <div className="absolute inset-x-6 top-5 flex justify-between">
          {left && <Duelist player={left} side="left" rounds={match.roundsToWin} />}
          {other && <Duelist player={other} side="right" rounds={match.roundsToWin} />}
        </div>
      )}

      {phase === 'COUNTDOWN' && !match.signalled && (
        <div className="absolute inset-x-0 top-[7dvh] text-center" role="status">
          {count ? (
            <p
              key={count}
              className="stamp on-scene font-display text-[clamp(5rem,13vw,10rem)] leading-none"
              data-testid="count"
            >
              {count}
            </p>
          ) : count === 0 ? (
            <p className="on-scene font-display text-4xl text-bone/90">Espere o sino</p>
          ) : (
            opponentAway && (
              <p className="on-scene text-2xl font-semibold">Aguardando {other.name} reconectar</p>
            )
          )}
          {me && count !== null && !locked && count > 0 && (
            <p className="on-scene mt-3 text-xl font-medium">Clique na tela para prender o mouse</p>
          )}
        </div>
      )}

      {fighting && me && match.weaponState === 'HOLSTERED' && me.health > 0 && (
        <p
          className="stamp on-scene absolute inset-x-0 bottom-[10dvh] text-center font-display text-[clamp(4rem,10vw,8rem)] leading-none text-brass"
          role="status"
        >
          Saque!
        </p>
      )}

      {fighting && me && me.health > 0 && (me.disarmed || other?.disarmed) && (
        <p
          className="on-scene absolute inset-x-0 bottom-[10dvh] text-center text-2xl font-semibold"
          role="status"
        >
          {me.disarmed ? (
            'Sua arma está no chão. Reze.'
          ) : (
            <>
              Ele está desarmado. Atire ou <b className="text-brass">{keyName(keys.finish)}</b> para finalizar
            </>
          )}
        </p>
      )}

      <Crosshair />

      {me && !me.disarmed && (fighting || phase === 'COUNTDOWN') && (
        <div className="on-scene absolute right-6 bottom-6 flex flex-col items-end gap-2">
          <div
            ref={(el) => void (hudElements.reload = el)}
            className="flex items-center gap-3 opacity-0 transition-opacity"
          >
            <span className="font-semibold">Recarregando</span>
            <span className="h-1 w-28 bg-ink/60">
              <span
                className="block h-full origin-left bg-brass"
                style={{ transform: 'scaleX(var(--level, 0))' }}
              />
            </span>
          </div>
          <div
            className="flex gap-1.5"
            role="img"
            aria-label={`${match.ammo} balas`}
            data-testid="ammo"
            data-ammo={match.ammo}
          >
            {Array.from({ length: WEAPONS[me.weapon].magazineCapacity }, (_, i) => (
              <i
                key={i}
                className={cn(
                  'h-8 w-2.5 rounded-t-full border border-brass ring-1 ring-ink/80',
                  i < match.ammo ? 'bg-brass' : 'bg-ink/50',
                )}
              />
            ))}
          </div>
          <p className="text-base">
            {WEAPONS[me.weapon].name}
            {match.ammo === 0 && fighting && match.weaponState === 'READY' && (
              <b className="ml-2 text-brass">{keyName(keys.reload)} para recarregar</b>
            )}
          </p>
        </div>
      )}
      <div
        ref={(el) => void (hudElements.breath = el)}
        className="absolute bottom-10 left-1/2 w-40 -translate-x-1/2 opacity-0 transition-opacity"
      >
        <div className="h-1 bg-ink/60">
          <div className="mx-auto h-full bg-bone" style={{ width: 'calc(var(--level, 1) * 100%)' }} />
        </div>
        <p className="on-scene mt-1 text-center text-base">Fôlego</p>
      </div>

      {me && phase === 'COUNTDOWN' && match.round === 1 && (
        <p className="on-scene absolute bottom-6 left-6 text-lg leading-snug">
          <b>{keyName(keys.draw)}</b> saca, <b>mouse</b> mira
          <br />
          <b>Clique</b> dispara, <b>botão direito</b> firma a mira
        </p>
      )}

      {feedback && phase !== 'ROUND_END' && (
        <p
          key={feedback.id}
          className={cn(
            'feedback on-scene absolute inset-x-0 bottom-[24dvh] text-center text-3xl font-bold',
            feedback.tone === 'hit' ? 'text-bone' : 'text-brass',
          )}
        >
          {feedback.text}
        </p>
      )}
      {phase === 'ROUND_END' && <RoundResult match={match} />}
      {match.spectating && phase !== 'INTRO' && !finishing && (
        <p className="on-scene absolute inset-x-0 top-5 text-center text-lg font-semibold">Na plateia</p>
      )}
    </div>
  );
}
