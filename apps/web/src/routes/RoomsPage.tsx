import {
  OPEN_ROOMS,
  ROOM_CODE_LENGTH,
  ROOM_PASSWORD_LENGTH,
  ROOM_TITLE_LENGTH,
  type RoomKind,
  type RoomListing,
} from '@dead-noon/protocol';
import { Button, cn } from '@dead-noon/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { roomsQuery } from '../api.ts';
import { MODE_NAMES } from '../components/labels.ts';
import { Padlock } from '../components/Padlock.tsx';
import { Sheet } from '../components/Sheet.tsx';
import { useGame } from '../game/useGame.ts';

const HINTS: Record<RoomKind, string> = {
  private: 'Um contra um, melhor de cinco.',
  wanted: 'Até 8 pessoas. Quem vence fica e enfrenta o próximo.',
  tournament: 'De 2 a 8 pessoas. Quem perde sai.',
};
const FIELD =
  'mt-1 block w-full border-b-2 border-bone/50 bg-ink/60 px-2 py-1 text-xl font-medium outline-none focus:border-brass';

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex">
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          onClick={() => onChange(id)}
          className="flex-1 border border-bone/30 bg-ink/50 px-2 py-1.5 text-lg font-semibold text-bone/80 outline-none not-first:border-l-0 hover:text-bone focus-visible:text-brass aria-pressed:bg-brass aria-pressed:text-ink"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function CreateRoom() {
  const game = useGame();
  const navigate = useNavigate();
  const [kind, setKind] = useState<RoomKind>('private');
  const [access, setAccess] = useState<'public' | 'locked'>('public');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const code = await game.createRoom(kind, {
        title: String(data.get('title')),
        ...(access === 'locked' && { password: String(data.get('password')) }),
      });
      await navigate({ to: '/duelo/$code', params: { code } });
    } catch (failure) {
      console.error(failure);
      setError('O servidor de duelos não respondeu. Confira se ele está ligado e tente de novo.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={create} className="space-y-4">
      <h2 className="font-display text-3xl">Nova sala</h2>
      <div>
        <Choice
          label="Modo"
          value={kind}
          options={OPEN_ROOMS.map((k) => [k, MODE_NAMES[k]])}
          onChange={setKind}
        />
        <p className="mt-1.5 text-lg text-bone/85">{HINTS[kind]}</p>
      </div>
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
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? 'Abrindo a sala…' : 'Criar sala'}
      </Button>
      {error && (
        <p role="alert" className="text-lg font-semibold text-brass">
          {error}
        </p>
      )}
    </form>
  );
}

function RoomRow({ room, onEnter }: { room: RoomListing; onEnter: () => void }) {
  return (
    <li>
      <button
        type="button"
        disabled={!room.open}
        onClick={onEnter}
        className="flex w-full items-center gap-3 border-b border-bone/15 px-2 py-2.5 text-left outline-none hover:bg-bone/10 focus-visible:bg-bone/15 disabled:cursor-default disabled:text-bone/55 disabled:hover:bg-transparent"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-xl font-semibold">
            <span className="truncate">{room.title}</span>
            {room.locked && <Padlock label="Privada, pede senha" />}
          </span>
          <span className="block text-lg text-bone/80">{MODE_NAMES[room.kind]}</span>
        </span>
        <span className="text-lg font-semibold tabular-nums">
          {room.players}/{room.capacity}
        </span>
        <span className={cn('w-20 text-right text-lg font-semibold', room.open && 'text-brass')}>
          {room.open ? 'Entrar' : room.players >= room.capacity ? 'Cheia' : 'Em jogo'}
        </span>
      </button>
    </li>
  );
}

export function RoomsPage() {
  const navigate = useNavigate();
  const { data: rooms, isError } = useQuery(roomsQuery);
  const [code, setCode] = useState('');
  const enter = (room: string) => void navigate({ to: '/duelo/$code', params: { code: room } });

  return (
    <Sheet title="Salas">
      <div className="grid gap-x-14 gap-y-10 md:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Salas abertas" className="min-w-0">
          {isError ? (
            <p className="text-xl">O servidor de duelos não respondeu. Tentando de novo…</p>
          ) : !rooms ? (
            <p className="text-xl">Procurando salas…</p>
          ) : rooms.length === 0 ? (
            <p className="text-xl">Nenhuma sala aberta agora. Crie a primeira.</p>
          ) : (
            <ul className="border-t border-bone/15" data-testid="rooms">
              {rooms.map((room) => (
                <RoomRow key={room.code} room={room} onEnter={() => enter(room.code)} />
              ))}
            </ul>
          )}
          <form
            className="mt-6 flex flex-wrap items-stretch gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === ROOM_CODE_LENGTH) enter(code);
            }}
          >
            <input
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z]/g, '')
                    .slice(0, ROOM_CODE_LENGTH),
                )
              }
              placeholder="Código"
              aria-label="Código da sala"
              autoComplete="off"
              spellCheck={false}
              className="w-32 border border-bone/40 bg-ink/50 px-3 text-xl font-semibold tracking-widest outline-none placeholder:tracking-normal placeholder:text-bone/70 focus:border-brass"
            />
            <Button type="submit" disabled={code.length !== ROOM_CODE_LENGTH}>
              Entrar com código
            </Button>
          </form>
        </section>
        <CreateRoom />
      </div>
    </Sheet>
  );
}
