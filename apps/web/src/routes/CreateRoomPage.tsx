import { defaultSettings } from '@dead-noon/game-core';
import { OPEN_ROOMS, ROOM_PASSWORD_LENGTH, ROOM_TITLE_LENGTH, type RoomKind } from '@dead-noon/protocol';
import { Button, cn } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { Choice } from '../components/Choice.tsx';
import { MODE_NAMES } from '../components/labels.ts';
import { MatchSettingsForm } from '../components/MatchSettingsForm.tsx';
import { Sheet } from '../components/Sheet.tsx';
import { useGame } from '../game/useGame.ts';

const HINTS: Record<RoomKind, string> = {
  private: 'Um contra um, melhor de cinco.',
  wanted: 'Até 8 pessoas. Quem vence fica e enfrenta o próximo.',
  tournament: 'De 2 a 8 pessoas. Quem perde sai.',
};
const FIELD =
  'mt-1 block w-full border-b-2 border-bone/50 bg-ink/60 px-2 py-1 text-xl font-medium outline-none focus:border-brass';

/** What is played goes on the left, and how people get in on the right. */
export function CreateRoomPage({ outlaw = false }: { outlaw?: boolean }) {
  const game = useGame();
  const navigate = useNavigate();
  const [kind, setKind] = useState<RoomKind>('private');
  const [match, setMatch] = useState(() => defaultSettings());
  const [access, setAccess] = useState<'public' | 'locked'>('public');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const room = {
      title: String(data.get('title')),
      ...(outlaw && { outlaw: match }),
      ...(access === 'locked' && { password: String(data.get('password')) }),
    };
    try {
      const code = await (outlaw ? game.createTown(room) : game.createRoom(kind, room));
      await navigate({ to: outlaw ? '/outlaw/$code' : '/duelo/$code', params: { code } });
    } catch (failure) {
      console.error(failure);
      setError('O servidor do jogo não respondeu. Confira se ele está ligado e tente de novo.');
      setBusy(false);
    }
  };

  const door = (
    <>
      <label className="block text-lg font-semibold">
        Nome da sala
        <input
          name="title"
          maxLength={ROOM_TITLE_LENGTH}
          autoComplete="off"
          placeholder="Opcional"
          className={cn(FIELD, 'placeholder:text-bone/60')}
        />
      </label>
      <Choice
        label="Acesso"
        value={access}
        options={[
          ['public', 'Pública'],
          ['locked', 'Privada'],
        ]}
        onChange={setAccess}
      />
      {access === 'locked' && (
        <label className="block text-lg font-semibold">
          Senha da sala
          <input
            name="password"
            required
            maxLength={ROOM_PASSWORD_LENGTH}
            autoComplete="off"
            spellCheck={false}
            className={FIELD}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-lg font-semibold text-brass">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" className="mt-auto py-3" disabled={busy}>
        {busy ? 'Abrindo a sala…' : 'Criar sala'}
      </Button>
    </>
  );

  return (
    <Sheet title="Nova sala" back={{ to: outlaw ? '/outlaw' : '/salas', label: 'Voltar às salas' }}>
      <form onSubmit={create} className="flex flex-1 flex-col">
        {outlaw ? (
          <MatchSettingsForm value={match} onChange={setMatch}>
            {door}
          </MatchSettingsForm>
        ) : (
          <div className="grid flex-1 grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)] gap-8">
            <div role="group" aria-label="Modo" className="flex flex-col gap-3">
              {OPEN_ROOMS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={k === kind}
                  onClick={() => setKind(k)}
                  className={cn(
                    'flex-1 border-2 px-6 py-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brass',
                    k === kind ? 'border-brass bg-brass/20' : 'border-bone/25 bg-ink/50 hover:border-bone/70',
                  )}
                >
                  <span className="block font-display text-3xl">{MODE_NAMES[k]}</span>
                  <span className="mt-1 block text-xl text-bone/85">{HINTS[k]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-3">{door}</div>
          </div>
        )}
      </form>
    </Sheet>
  );
}
