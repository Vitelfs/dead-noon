import { COSMETICS, type CosmeticItem, DEFAULT_COSMETICS } from '@dead-noon/game-core';
import type { PlayerProfile } from '@dead-noon/protocol';
import type { Cosmetics, CosmeticSlot } from '@dead-noon/shared-types';
import { Button, cn, Fit } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { type PointerEvent, useEffect, useMemo, useState } from 'react';
import { api } from '../api.ts';
import type { Portrait } from '../game/core/Portraits.ts';
import { useGame } from '../game/useGame.ts';
import { usePreferences } from '../stores/settings.ts';
import { Padlock } from './Padlock.tsx';
import { CharacterPicker, Tile, TILES, WeaponDetails, WeaponPicker } from './Customize.tsx';

type Tab = 'character' | 'weapon' | Exclude<CosmeticSlot, 'gun'>;
const TABS: [Tab, string, focus: 'body' | 'head' | 'gun'][] = [
  ['character', 'Personagem', 'body'],
  ['hat', 'Chapéu', 'head'],
  ['face', 'Rosto', 'head'],
  ['outfit', 'Roupa', 'body'],
  ['weapon', 'Arma', 'gun'],
  ['victory', 'Comemoração', 'body'],
  ['finisher', 'Finalização', 'body'],
  ['title', 'Título', 'body'],
];
const DESCRIPTIONS: Record<string, string> = {
  'victory/default': 'Gira a arma, guarda no coldre e agradece com o chapéu.',
  'victory/taunt': 'Chama o próximo para a rua.',
  'victory/salute': 'Um último tiro, para as nuvens.',
  'finisher/pointblank': 'Caminha até o rival, aponta e deixa o silêncio pesar.',
  'finisher/butcher': 'Desmonta o rival a tiros, um pedaço de cada vez.',
  'finisher/overshoulder': 'Passa direto e atira por cima do ombro.',
};
const RADIANS_PER_PIXEL = 0.011;

function Lock({ reputation }: { reputation: number }) {
  return (
    <span className="absolute top-1 right-1 flex items-center gap-1 bg-ink/80 px-1.5 text-base font-semibold">
      <Padlock label="Bloqueado, reputação" />
      {reputation}
    </span>
  );
}

/** Everything about how the duelist looks. Locked items can be tried on, but not equipped. */
export function Wardrobe({ account, onBack }: { account: PlayerProfile | null; onBack: () => void }) {
  const game = useGame();
  const navigate = useNavigate();
  const { profile, setProfile } = usePreferences();
  const { character, weapon } = profile;
  const [tab, setTab] = useState<Tab>('character');
  const [error, setError] = useState('');
  // What is being tried on, over what the account really wears.
  const [tried, setTried] = useState<Partial<Cosmetics>>({});
  const worn = account?.cosmetics ?? DEFAULT_COSMETICS;
  const shown = useMemo(() => ({ ...worn, ...tried }), [worn, tried]);
  const reputation = account?.reputation ?? 0;
  const slot: CosmeticSlot | null = tab === 'character' ? null : tab === 'weapon' ? 'gun' : tab;

  useEffect(() => game.preview({ character, weapon, cosmetics: shown }), [game, character, weapon, shown]);
  const open = (next: Tab) => {
    setTab(next);
    game.focusHero(TABS.find(([id]) => id === next)![2]);
  };

  const choose = async (target: CosmeticSlot, item: CosmeticItem) => {
    setError('');
    setTried({ ...tried, [target]: item.id });
    if (target === 'victory') game.celebrate(item.id);
    if (!account || item.reputation > reputation) return;
    try {
      await api.equip({ ...worn, [target]: item.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar');
    }
  };

  const portrait = (target: CosmeticSlot, id: string): Portrait =>
    target === 'gun'
      ? { kind: 'gun', weapon, finish: id }
      : {
          kind: target === 'outfit' ? 'outfit' : 'head',
          look: { character, weapon, cosmetics: { ...shown, [target]: id } },
        };

  const current = slot && COSMETICS[slot].find((item) => item.id === shown[slot]);
  const trying = slot && current && current.id !== worn[slot];
  const missing = current ? current.reputation - reputation : 0;

  const drag = (e: PointerEvent) => {
    if (e.buttons & 1) game.turnHero(e.movementX * RADIANS_PER_PIXEL);
  };

  return (
    <div className="absolute inset-0 flex portrait:flex-col-reverse">
      <div className="flex h-full w-full max-w-[36rem] flex-col bg-linear-to-r from-ink/90 via-ink/75 via-75% to-ink/0 pr-10 pl-6 sm:pl-12 portrait:h-[60%] portrait:max-w-none portrait:bg-linear-to-t portrait:px-5">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 pt-6">
          <h2 className="on-scene font-display text-4xl">Aparência</h2>
          {account && <p className="on-scene text-lg font-semibold">{reputation} de reputação</p>}
        </header>
        <div className="mt-3 flex flex-wrap gap-x-5" role="group" aria-label="Categoria">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === tab}
              onClick={() => open(id)}
              className="on-scene border-b-2 border-transparent py-0.5 text-xl font-semibold text-bone/75 outline-none hover:text-bone focus-visible:text-brass aria-pressed:border-brass aria-pressed:text-bone"
            >
              {label}
            </button>
          ))}
        </div>

        <Fit keepWidth className="relative inset-auto -mx-1 mt-4 min-h-0 flex-1" inner="px-1 pb-4">
          {tab === 'character' && (
            <>
              {!account && (
                <label className="on-scene mb-4 block text-lg font-semibold">
                  Nome
                  <input
                    value={profile.name}
                    maxLength={16}
                    onChange={(e) => setProfile({ name: e.target.value })}
                    onBlur={() => !profile.name.trim() && setProfile({ name: 'Forasteiro' })}
                    className="mt-1 block w-full max-w-xs border-b-2 border-bone/50 bg-ink/60 px-2 py-1 text-2xl outline-none focus:border-brass"
                  />
                </label>
              )}
              <CharacterPicker value={character} onChange={(id) => setProfile({ character: id })} />
            </>
          )}
          {tab === 'weapon' && (
            <>
              <WeaponPicker value={weapon} finish={shown.gun} onChange={(id) => setProfile({ weapon: id })} />
              <div className="mt-3 mb-4">
                <WeaponDetails id={weapon} />
              </div>
              <h3 className="on-scene mb-2 text-lg font-semibold">Acabamento</h3>
            </>
          )}
          {slot && ['hat', 'face', 'outfit', 'gun'].includes(slot) && (
            <div className={TILES} role="group" aria-label="Opções">
              {COSMETICS[slot].map((item) => (
                <Tile
                  key={item.id}
                  portrait={portrait(slot, item.id)}
                  name={item.name}
                  selected={shown[slot] === item.id}
                  note={item.reputation > reputation && <Lock reputation={item.reputation} />}
                  onClick={() => void choose(slot, item)}
                />
              ))}
            </div>
          )}
          {slot && ['victory', 'finisher', 'title'].includes(slot) && (
            <div className="space-y-2" role="group" aria-label="Opções">
              {COSMETICS[slot].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={shown[slot] === item.id}
                  onClick={() => void choose(slot, item)}
                  className="relative block w-full border-2 border-transparent bg-ink/60 py-2 pr-20 pl-3 text-left outline-none hover:bg-ink/85 focus-visible:border-bone aria-pressed:border-brass aria-pressed:bg-ink/85"
                >
                  <span className="block text-xl font-semibold">{item.name}</span>
                  <span className="block text-base leading-snug text-bone/80">
                    {DESCRIPTIONS[`${slot}/${item.id}`]}
                  </span>
                  {item.reputation > reputation && <Lock reputation={item.reputation} />}
                </button>
              ))}
            </div>
          )}
        </Fit>

        <footer className="flex items-center gap-5 pt-2 pb-6">
          <Button variant="primary" onClick={onBack}>
            Voltar
          </Button>
          <p
            role={error ? 'alert' : 'status'}
            className={cn('on-scene flex-1 text-lg leading-snug font-semibold', error && 'text-brass')}
          >
            {error ||
              (trying &&
                (!account ? (
                  <>
                    Só experimentando.{' '}
                    <button
                      type="button"
                      className="text-brass underline underline-offset-4"
                      onClick={() => navigate({ to: '/conta' })}
                    >
                      Entre em uma conta
                    </button>{' '}
                    para usar nos duelos.
                  </>
                ) : (
                  missing > 0 && `Só experimentando. Faltam ${missing} de reputação para liberar.`
                )))}
          </p>
        </footer>
      </div>
      <div
        className="relative flex-1 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      >
        <p className="on-scene pointer-events-none absolute right-6 bottom-6 text-lg text-bone/85">
          Arraste para girar
        </p>
      </div>
    </div>
  );
}
