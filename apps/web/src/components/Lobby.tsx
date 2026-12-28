import { cosmeticName, WEAPONS } from '@dead-noon/game-core';
import { Button, cn } from '@dead-noon/ui';
import { useState } from 'react';
import { useGame } from '../game/useGame.ts';
import { ARENA_IDS } from '@dead-noon/shared-types';
import type { UiMatch, UiPlayer } from '../stores/match.ts';
import { usePreferences } from '../stores/settings.ts';
import { CharacterPicker, WeaponDetails, WeaponPicker } from './Customize.tsx';
import { Crowd } from './Crowd.tsx';
import { ARENA_NAMES, CHARACTER_NAMES, MODE_NAMES } from './labels.ts';

function Slot({
  player,
  local,
  away,
  right,
}: {
  player: UiPlayer | undefined;
  local: boolean;
  away: string;
  right?: boolean;
}) {
  const side = right ? 'text-right landscape:order-3' : 'landscape:order-1';
  if (!player) {
    return <p className={cn('on-scene text-xl text-bone/85', side)}>{away}</p>;
  }
  return (
    <div className={cn('on-scene min-w-0', side)}>
      <p className="truncate font-display text-2xl sm:text-3xl leading-tight">{player.name}</p>
      <p className="text-lg text-brass">{cosmeticName('title', player.cosmetics.title)}</p>
      <p className="text-lg">
        {CHARACTER_NAMES[player.character]}, {WEAPONS[player.weapon].name}
      </p>
      <p className="text-lg text-bone/85">
        {player.connected ? `${player.pingMs} ms` : 'Reconectando…'}
        {local && ' (você)'}
      </p>
      <p className={cn('text-xl font-bold', player.ready ? 'text-brass' : 'text-bone/75')}>
        {player.ready ? 'Pronto' : 'Escolhendo'}
      </p>
    </div>
  );
}

export function Lobby({ match, onLeave }: { match: UiMatch; onLeave: () => void }) {
  const game = useGame();
  const setProfile = usePreferences((s) => s.setProfile);
  const [copied, setCopied] = useState(false);
  const me = match.players.find((p) => p.id === match.localId);
  const crowded = match.mode === 'wanted' || match.mode === 'tournament';
  const ranked = match.mode === 'ranked';
  const away = ranked ? 'O adversário saiu. A sala vai fechar.' : 'Esperando um adversário…';
  const chooser = match.mode === 'private' && me?.slot === 0 && !match.players.some((p) => p.ready);
  const link = `${location.origin}/duelo/${match.roomCode}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Without clipboard permission the code is still on screen to be read out.
    }
  };

  return (
    <div className="absolute inset-0 overflow-y-auto" data-testid="lobby">
      <div className="flex min-h-full flex-col justify-between gap-6">
        <header className="grid grid-cols-2 items-start gap-4 bg-linear-to-b from-ink/85 to-transparent p-6 pb-10 md:grid-cols-[1fr_auto_1fr]">
          <Button className="justify-self-start" onClick={onLeave}>
            Sair da sala
          </Button>
          <div
            className={cn(
              'order-last col-span-2 text-center md:order-none md:col-span-1',
              ranked && 'invisible',
            )}
          >
            <p className="on-scene text-lg">Código da sala</p>
            <p className="on-scene font-display text-5xl tracking-widest select-all" data-testid="room-code">
              {match.roomCode}
            </p>
            <Button variant="ghost" className="on-scene text-bone" onClick={copy}>
              {copied ? 'Link copiado' : 'Copiar link do convite'}
            </Button>
          </div>
          <div className="on-scene text-right text-lg leading-snug">
            <p className="font-bold">{MODE_NAMES[match.mode]}</p>
            <p>{match.roundsToWin === 3 ? 'Melhor de cinco' : 'Melhor de três'}</p>
            {chooser ? (
              <div
                className="mt-1 flex flex-wrap justify-end gap-x-4 [&>button]:whitespace-nowrap"
                role="group"
                aria-label="Cenário"
              >
                {ARENA_IDS.map((arena) => (
                  <button
                    key={arena}
                    type="button"
                    aria-pressed={arena === match.arena}
                    onClick={() => game.send({ type: 'SELECT_ARENA', arena })}
                    className="border-b-2 border-transparent font-semibold text-bone/75 outline-none hover:text-bone focus-visible:text-brass aria-pressed:border-brass aria-pressed:text-bone"
                  >
                    {ARENA_NAMES[arena]}
                  </button>
                ))}
              </div>
            ) : (
              (match.players.length > 0 || !crowded) && <p>{ARENA_NAMES[match.arena]}</p>
            )}
          </div>
        </header>

        <div className="grid grid-cols-2 items-end gap-x-6 gap-y-5 bg-linear-to-t from-ink/85 via-ink/55 to-transparent p-6 pt-8 landscape:grid-cols-[1fr_auto_1fr]">
          {crowded && match.players.length < 2 ? (
            <div className="col-span-full">
              <Crowd match={match} />
            </div>
          ) : (
            <>
              <Slot player={match.players.find((p) => p.slot === 0)} local={me?.slot === 0} away={away} />
              {!me && (
                <p className="on-scene col-span-2 text-center text-xl font-semibold landscape:order-2 landscape:col-span-1">
                  Os duelistas escolhem as armas. {match.secondsLeft}
                </p>
              )}
              {me && (
                <div className="order-last col-span-2 mx-auto flex w-full max-w-[46rem] flex-col items-center gap-2 landscape:order-2 landscape:col-span-1 landscape:w-[46rem] landscape:max-w-[58vw]">
                  <div className="w-full">
                    <CharacterPicker
                      compact
                      value={me.character}
                      disabled={me.ready}
                      onChange={(character) => {
                        setProfile({ character });
                        game.send({ type: 'SELECT_CHARACTER', character });
                      }}
                    />
                  </div>
                  <div className="grid w-full items-center gap-x-6 gap-y-2 sm:grid-cols-2">
                    <WeaponPicker
                      compact
                      finish={me.cosmetics.gun}
                      value={me.weapon}
                      disabled={me.ready}
                      onChange={(weapon) => {
                        setProfile({ weapon });
                        game.send({ type: 'SELECT_WEAPON', weapon });
                      }}
                    />
                    <div className="max-sm:hidden">
                      <WeaponDetails id={me.weapon} />
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    className="mt-1"
                    disabled={match.phase !== 'CHARACTER_SELECTION'}
                    onClick={() => game.send({ type: 'PLAYER_READY', ready: !me.ready })}
                  >
                    {me.ready ? 'Cancelar' : 'Estou pronto'}
                    {match.secondsLeft !== null && ` (${match.secondsLeft})`}
                  </Button>
                </div>
              )}
              <Slot
                right
                player={match.players.find((p) => p.slot === 1)}
                local={me?.slot === 1}
                away={away}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
