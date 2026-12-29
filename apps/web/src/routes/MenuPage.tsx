import type { BotDifficulty } from '@dead-noon/shared-types';
import { Button, cn } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { type ComponentProps, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountQuery } from '../api.ts';
import { Wardrobe } from '../components/Wardrobe.tsx';
import { DIFFICULTIES } from '../components/labels.ts';
import { Logo } from '../components/Logo.tsx';
import { useGame } from '../game/useGame.ts';
import { usePreferences } from '../stores/settings.ts';

type Section = 'play' | 'training' | null;

function MenuItem({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'on-scene group flex items-center font-display text-[clamp(1.35rem,min(3vw,4.8dvh),2.3rem)] leading-tight text-bone outline-none hover:text-brass focus-visible:text-brass aria-expanded:text-brass',
        className,
      )}
      {...props}
    >
      {/* Cartridge that slides in next to the chosen line */}
      <i className="mr-0 h-2.5 w-0 rounded-r-full bg-brass transition-all duration-150 group-hover:mr-3 group-hover:w-6 group-focus-visible:mr-3 group-focus-visible:w-6 group-aria-expanded:mr-3 group-aria-expanded:w-6" />
      {props.children}
    </button>
  );
}

export function MenuPage() {
  const game = useGame();
  const navigate = useNavigate();
  const setProfile = usePreferences((s) => s.setProfile);
  const [section, setSection] = useState<Section>(null);
  const [customizing, setCustomizing] = useState(false);
  const [error, setError] = useState('');

  const [searching, setSearching] = useState(false);
  const account = useQuery(accountQuery).data;

  // The hero wears what the account has equipped, which may arrive after the menu.
  const worn = customizing ? null : account?.cosmetics;
  useEffect(() => game.showMenu(customizing), [game, customizing, worn]);
  useEffect(() => () => game.cancelSearch(), [game]);

  const search = async () => {
    setSearching(true);
    setError('');
    try {
      const roomCode = await game.findRanked();
      if (roomCode) return await navigate({ to: '/duelo/$code', params: { code: roomCode } });
    } catch (e) {
      console.error(e);
      setError('Não foi possível entrar na fila. Confira a conexão e tente de novo.');
    }
    setSearching(false);
  };

  const toggle = (s: Section) => setSection(section === s ? null : s);

  if (customizing) return <Wardrobe account={account ?? null} onBack={() => setCustomizing(false)} />;

  return (
    <div className="absolute inset-0 overflow-y-auto bg-linear-to-r from-ink/75 via-ink/20 to-transparent to-65%">
      <div className="flex min-h-full flex-col justify-center gap-[clamp(0.75rem,4dvh,2.25rem)] px-6 py-1 sm:pl-14">
        <Logo />
        <nav className="flex flex-col items-start gap-1.5">
          <MenuItem aria-expanded={section === 'play'} onClick={() => toggle('play')}>
            Jogar
          </MenuItem>
          {section === 'play' && (
            <div className="mb-3 ml-9 flex flex-wrap items-start gap-x-10 gap-y-3">
              <section className="flex flex-col items-start gap-2" aria-label="Duelo clássico">
                <h2 className="on-scene text-xl font-bold">Duelo clássico</h2>
                {searching ? (
                  <div className="flex items-center gap-4" role="status">
                    <span className="on-scene text-xl font-semibold">Procurando adversário…</span>
                    <Button onClick={() => game.cancelSearch()}>Cancelar</Button>
                  </div>
                ) : (
                  <Button
                    onClick={() => (account ? void search() : void navigate({ to: '/conta' }))}
                    className="flex-col items-start"
                  >
                    Duelo ranqueado
                    <span className="text-base font-medium text-bone/80">
                      {account ? `Seu ranking: ${account.rating}` : 'Precisa de uma conta'}
                    </span>
                  </Button>
                )}
                <Button
                  disabled={searching}
                  onClick={() => navigate({ to: '/salas' })}
                  className="flex-col items-start"
                >
                  Salas
                  <span className="text-base font-medium text-bone/80">
                    Públicas, com senha ou por código
                  </span>
                </Button>
                {error && (
                  <p role="alert" className="on-scene max-w-sm font-semibold">
                    {error}
                  </p>
                )}
              </section>
              <section className="flex flex-col items-start gap-2" aria-label="Outlaw">
                <h2 className="on-scene text-xl font-bold">Outlaw</h2>
                <Button
                  disabled={searching}
                  onClick={() => navigate({ to: '/outlaw' })}
                  className="flex-col items-start"
                >
                  Entrar numa cidade
                  <span className="text-base font-medium text-bone/80">
                    Primeira pessoa, sozinho ou em bando
                  </span>
                </Button>
              </section>
            </div>
          )}
          <MenuItem aria-expanded={section === 'training'} onClick={() => toggle('training')}>
            Treinamento
          </MenuItem>
          {section === 'training' && (
            <div className="mb-3 ml-9 flex flex-wrap gap-2">
              {(Object.keys(DIFFICULTIES) as BotDifficulty[]).map((difficulty) => (
                <Button
                  key={difficulty}
                  className="flex-col items-start"
                  onClick={() => {
                    setProfile({ difficulty });
                    void navigate({ to: '/treino' });
                  }}
                >
                  {DIFFICULTIES[difficulty].name}
                  <span className="text-base font-medium text-bone/80">{DIFFICULTIES[difficulty].hint}</span>
                </Button>
              ))}
            </div>
          )}
          <MenuItem onClick={() => setCustomizing(true)}>Aparência</MenuItem>
          <MenuItem onClick={() => navigate({ to: '/conta' })}>
            {account ? account.username : 'Conta'}
          </MenuItem>
          <MenuItem onClick={() => navigate({ to: '/ranking' })}>Ranking</MenuItem>
          <MenuItem onClick={() => game.openSettings(true)}>Configurações</MenuItem>
        </nav>
      </div>
    </div>
  );
}
