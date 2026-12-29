import { Button, cn, Dialog } from '@dead-noon/ui';
import { OUTLAW_MAX_PLAYERS } from '@dead-noon/game-core';
import { BOT_LEVELS, type OutlawMatchSettings } from '@dead-noon/shared-types';
import { Fragment, useState } from 'react';
import { useGame } from '../game/useGame.ts';
import type { OutlawUi } from '../stores/outlaw.ts';
import { usePreferences } from '../stores/settings.ts';
import { CharacterPicker } from './Customize.tsx';
import { GunPicker } from './GunPicker.tsx';
import {
  BOT_NAMES,
  CHARACTER_NAMES,
  keyName,
  OUTLAW_MAPS,
  OUTLAW_MODE_NAMES,
  plural,
  TEAM_NAMES,
  TEAM_TEXT,
} from './labels.ts';
import { MatchSettingsForm } from './MatchSettingsForm.tsx';
import { Scoreboard, verdict } from './OutlawHud.tsx';

function Controls() {
  const { keys } = usePreferences((s) => s.settings.outlaw);
  const rows: [string, string][] = [
    [[keys.forward, keys.left, keys.back, keys.right].map(keyName).join(' '), 'Andar'],
    [keyName(keys.run), 'Correr'],
    [keyName(keys.jump), 'Pular e escalar janelas'],
    [`${keyName(keys.crouch)} ou C`, 'Agachar'],
    [keyName(keys.roll), 'Rolar'],
    [keyName(keys.interact), 'Pegar itens e abrir portas'],
    [keyName(keys.reload), 'Recarregar'],
    [keyName(keys.dynamite), 'Jogar dinamite'],
    [keyName(keys.heal), 'Usar bandagem'],
    [`${keyName(keys.slot1)} e ${keyName(keys.slot2)}`, 'Trocar de arma'],
    [keyName(keys.drop), 'Largar arma'],
    [keyName(keys.scores), 'Placar'],
  ];
  return (
    <dl className="on-scene grid grid-cols-[auto_1fr] gap-x-4 text-lg leading-snug max-lg:hidden">
      {rows.map(([key, text]) => (
        <div key={text} className="contents">
          <dt className="text-right font-bold text-brass">{key}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function OutlawLobby({ ui, onLeave }: { ui: OutlawUi; onLeave: () => void }) {
  const game = useGame();
  const setProfile = usePreferences((s) => s.setProfile);
  const [copied, setCopied] = useState(false);
  const me = ui.players.find((p) => p.id === ui.localId);
  const { settings } = ui;
  const host = ui.hostId === ui.localId;
  /** Draft of the host, sent all at once. */
  const [editing, setEditing] = useState<OutlawMatchSettings | null>(null);
  const roster = ui.players.toSorted((a, b) => a.team - b.team);
  const sides = new Set(roster.map((p) => p.team)).size;
  const alone = ui.players.filter((p) => p.connected).length < 2;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/outlaw/${ui.roomCode}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Without clipboard permission the code is still on screen to be read out.
    }
  };

  return (
    <div className="absolute inset-0 overflow-y-auto" data-testid="outlaw-lobby">
      <Dialog open={editing !== null} onOpenChange={() => setEditing(null)} title="Partida">
        {editing && (
          <>
            <MatchSettingsForm value={editing} onChange={setEditing} />
            <div className="mt-6 flex justify-between">
              <Button onClick={() => setEditing(null)}>Cancelar</Button>
              <Button
                variant="primary"
                onClick={() => {
                  game.outlaw?.changeSettings(editing);
                  setEditing(null);
                }}
              >
                Aplicar
              </Button>
            </div>
          </>
        )}
      </Dialog>
      <div className="flex min-h-full flex-col justify-between gap-6">
        <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-4 bg-linear-to-b from-ink/85 to-transparent p-6 pb-10">
          <Button className="justify-self-start" onClick={onLeave}>
            Sair da cidade
          </Button>
          <div className="text-center">
            <p className="on-scene text-lg">Código da sala</p>
            <p className="on-scene font-display text-5xl tracking-widest select-all" data-testid="room-code">
              {ui.roomCode}
            </p>
            <Button variant="ghost" className="on-scene text-bone" onClick={copy}>
              {copied ? 'Link copiado' : 'Copiar link do convite'}
            </Button>
          </div>
          <div className="on-scene text-right text-lg leading-snug" data-testid="rules">
            <p className="text-xl font-bold">{OUTLAW_MAPS[settings.map].name}</p>
            <p>{OUTLAW_MODE_NAMES[settings.mode].name}</p>
            <p>{settings.rounds === 1 ? 'Round único' : `Melhor de ${settings.rounds} rounds`}</p>
            <p>
              Até {settings.killLimit} eliminações ou {plural(settings.minutes, 'minuto', 'minutos')}
            </p>
            {host ? (
              <Button className="mt-2 py-1" onClick={() => setEditing(settings)}>
                Mudar partida
              </Button>
            ) : (
              <p className="text-bone/75">
                Quem decide é {ui.players.find((p) => p.id === ui.hostId)?.name ?? 'quem criou a sala'}
              </p>
            )}
          </div>
        </header>

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-x-8 gap-y-5 bg-linear-to-t from-ink/90 via-ink/60 to-transparent p-6 pt-10">
          <ul className="on-scene min-w-0 text-xl" aria-label="Pistoleiros na sala">
            {roster.map((p, i) => (
              <Fragment key={p.id}>
                {p.team > 0 && p.team !== roster[i - 1]?.team && (
                  <li className={cn('pt-2 text-lg font-bold first:pt-0', TEAM_TEXT[p.team])}>
                    {TEAM_NAMES[p.team]}
                  </li>
                )}
                <li className="flex items-baseline gap-3 py-0.5">
                  <span className="min-w-0 truncate font-bold">
                    {p.name}
                    {p.id === ui.localId && <span className="font-medium text-bone/80"> (você)</span>}
                  </span>
                  <span className="text-lg text-bone/80 max-md:hidden">{CHARACTER_NAMES[p.character]}</span>
                  {p.bot ? (
                    <span className="ml-auto flex items-baseline gap-2 text-lg font-bold whitespace-nowrap text-brass">
                      Bot {BOT_NAMES[p.bot].toLowerCase()}
                      {host && (
                        <button
                          type="button"
                          aria-label={`Tirar ${p.name}`}
                          className="px-1.5 text-xl leading-none text-bone/80 hover:text-ember"
                          onClick={() => game.outlaw?.removeBot(p.id)}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ) : (
                    <span
                      className={cn('ml-auto text-lg font-bold', p.ready ? 'text-brass' : 'text-bone/70')}
                    >
                      {!p.connected ? 'Reconectando…' : p.ready ? 'Pronto' : 'Escolhendo'}
                    </span>
                  )}
                </li>
              </Fragment>
            ))}
            {me && me.team > 0 && !me.ready && (
              <li className="pt-2">
                <Button className="py-1" onClick={() => game.outlaw?.team(me.team === 1 ? 2 : 1)}>
                  Ir para o {TEAM_NAMES[me.team === 1 ? 2 : 1]}
                </Button>
              </li>
            )}
            <li className="pt-1 text-lg text-bone/80">
              {ui.players.length} de {OUTLAW_MAX_PLAYERS}
            </li>
            {host && (
              <li className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Adicionar bot">
                <span className="text-lg">Adicionar bot</span>
                {BOT_LEVELS.map((level) => (
                  <Button
                    key={level}
                    className="px-3 py-0.5"
                    disabled={ui.players.length >= OUTLAW_MAX_PLAYERS}
                    onClick={() => game.outlaw?.addBot(level)}
                  >
                    {BOT_NAMES[level]}
                  </Button>
                ))}
              </li>
            )}
          </ul>
          {me && (
            <div className="flex w-[min(40rem,46vw)] flex-col items-center gap-3">
              <CharacterPicker
                compact
                value={me.character}
                disabled={me.ready}
                onChange={(character) => {
                  setProfile({ character });
                  game.outlaw?.character(character);
                }}
              />
              <GunPicker value={ui.loadout} />
              <Button
                variant="primary"
                onClick={() => {
                  // This click is the last gesture before the match, and full screen needs one.
                  if (!me.ready) game.fillScreen();
                  game.outlaw?.ready(!me.ready);
                }}
              >
                {me.ready ? 'Cancelar' : 'Estou pronto'}
              </Button>
              <p className="on-scene text-lg">
                {alone
                  ? host
                    ? 'Chame alguém ou adicione um bot para começar.'
                    : 'É preciso mais alguém para começar.'
                  : settings.mode === 'tdm' && sides < 2
                    ? 'Falta alguém no outro bando.'
                    : 'A partida começa quando todos estiverem prontos.'}
              </p>
            </div>
          )}
          <div className="justify-self-end">
            <Controls />
          </div>
        </div>
      </div>
    </div>
  );
}

export function OutlawResults({ ui, onLeave }: { ui: OutlawUi; onLeave: () => void }) {
  const winner = ui.players.find((p) => p.id === ui.winnerId);
  const { text, own } = verdict(ui);
  const teams = ui.settings.mode === 'tdm';
  return (
    <div
      className="absolute inset-0 overflow-y-auto bg-linear-to-r from-ink/90 via-ink/50 to-transparent"
      data-testid="outlaw-results"
    >
      <div className="flex min-h-full max-w-2xl flex-col justify-center p-8 sm:pl-14">
        <h2 className="on-scene font-display text-[clamp(2.6rem,7vw,5.5rem)] leading-none">
          {own ? (teams ? 'A cidade é de vocês' : 'A cidade é sua') : text}
        </h2>
        <p className="on-scene mt-2 mb-6 text-xl">
          {teams
            ? ui.settings.rounds > 1 && ui.winnerTeam
              ? `${plural(Math.max(...ui.teamRounds), 'round', 'rounds')} a ${Math.min(...ui.teamRounds)}.`
              : `${ui.teamKills[0]} a ${ui.teamKills[1]}.`
            : winner
              ? `Procurado por ${plural(winner.kills, 'morte', 'mortes')}.`
              : 'Ninguém ficou com a cidade.'}
        </p>
        <Scoreboard ui={ui} />
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Button onClick={onLeave}>Sair da cidade</Button>
          <p className="on-scene text-lg">De volta à sala em {ui.secondsLeft}</p>
        </div>
      </div>
    </div>
  );
}
