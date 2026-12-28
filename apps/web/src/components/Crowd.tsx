import type { CrowdMember } from '@dead-noon/shared-types';
import { Button, cn } from '@dead-noon/ui';
import { useGame } from '../game/useGame.ts';
import type { UiMatch } from '../stores/match.ts';
import { plural } from './labels.ts';

const STATUS: Record<CrowdMember['status'], string> = {
  fighting: 'Duelando',
  waiting: 'Na fila',
  eliminated: 'Eliminado',
  champion: 'Campeão',
};

export function Standings({ match }: { match: UiMatch }) {
  const wanted = match.mode === 'wanted';
  return (
    <ol className="on-scene grid max-w-lg gap-x-8 text-xl sm:grid-cols-2" data-testid="standings">
      {match.crowd.map((m) => (
        <li
          key={m.id}
          className={cn('flex justify-between gap-4', m.status === 'eliminated' && 'text-bone/60')}
        >
          <span className={cn('truncate', m.id === match.localId && 'font-bold')}>{m.name}</span>
          <span className={cn('shrink-0', m.status === 'champion' && 'font-bold text-brass')}>
            {wanted && m.streak > 0 ? `${m.streak} em seguida` : STATUS[m.status]}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Lobby of a crowd room while nobody is on the street. */
export function Crowd({ match }: { match: UiMatch }) {
  const game = useGame();
  const tournament = match.mode === 'tournament';
  const host = match.crowd[0]?.id === match.localId;
  const champion = match.crowd.find((m) => m.status === 'champion');
  const enough = match.crowd.length >= 2;
  return (
    <div className="mx-auto w-full max-w-lg">
      <p className="on-scene font-display text-3xl">
        {champion ? `${champion.name} é campeão` : plural(match.crowd.length, 'pistoleiro', 'pistoleiros')}
      </p>
      <p className="on-scene mt-1 mb-3 text-lg">
        {tournament
          ? 'Quem perde sai. De 2 a 8 participantes.'
          : 'Quem vence fica e enfrenta o próximo da fila. Até 8 participantes.'}
      </p>
      <Standings match={match} />
      {tournament && host && (
        <Button variant="primary" className="mt-5" disabled={!enough} onClick={() => game.startCrowd()}>
          {champion ? 'Novo torneio' : 'Começar torneio'}
        </Button>
      )}
      <p className="on-scene mt-3 text-lg">
        {!enough
          ? 'Mande o código da sala para mais alguém.'
          : tournament && !host && 'Quem criou a sala começa o torneio.'}
      </p>
    </div>
  );
}
