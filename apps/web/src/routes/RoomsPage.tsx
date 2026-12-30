import { ROOM_CODE_LENGTH, type RoomListing } from '@dead-noon/protocol';
import { Button, cn, Paged } from '@dead-noon/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { roomsQuery } from '../api.ts';
import { MAP_SIZE_NAMES, MODE_NAMES, OUTLAW_MAPS, OUTLAW_MODE_NAMES } from '../components/labels.ts';
import { MapPicture } from '../components/MapPicture.tsx';
import { Padlock } from '../components/Padlock.tsx';
import { Sheet } from '../components/Sheet.tsx';

function RoomRow({ room, onEnter }: { room: RoomListing; onEnter: () => void }) {
  return (
    <li>
      <button
        type="button"
        disabled={!room.open}
        onClick={onEnter}
        className="flex h-19 w-full items-center gap-4 border-b border-bone/15 px-2 text-left outline-none hover:bg-bone/10 focus-visible:bg-bone/15 disabled:cursor-default disabled:text-bone/55 disabled:hover:bg-transparent"
      >
        {room.outlaw && <MapPicture map={room.outlaw.map} className="w-28 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-xl font-semibold">
            <span className="truncate">{room.title}</span>
            {room.locked && <Padlock label="Privada, pede senha" />}
          </span>
          <span className="block text-lg text-bone/80">
            {room.kind !== 'outlaw'
              ? MODE_NAMES[room.kind]
              : room.outlaw
                ? `${OUTLAW_MODE_NAMES[room.outlaw.mode].name}, ${OUTLAW_MAPS[room.outlaw.map].name} (${MAP_SIZE_NAMES[room.outlaw.size].toLowerCase()})`
                : 'Outlaw'}
          </span>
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

/** Rooms of one of the two games. Each has its own list, because their rules have nothing in common. */
export function RoomsPage({ outlaw = false }: { outlaw?: boolean }) {
  const navigate = useNavigate();
  const { data, isError } = useQuery(roomsQuery);
  const rooms = data?.filter((r) => (r.kind === 'outlaw') === outlaw);
  const [code, setCode] = useState('');
  const enter = (room: string) =>
    void navigate({ to: outlaw ? '/outlaw/$code' : '/duelo/$code', params: { code: room } });

  return (
    <Sheet title={outlaw ? 'Outlaw' : 'Salas'}>
      <div className="mb-4 flex items-stretch justify-between gap-4">
        <Button
          variant="primary"
          onClick={() => navigate({ to: outlaw ? '/outlaw/nova-sala' : '/salas/nova-sala' })}
        >
          Criar sala
        </Button>
        <form
          className="flex items-stretch gap-2"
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
      </div>
      <section aria-label="Salas abertas" className="flex flex-1 flex-col">
        {isError ? (
          <p className="text-xl">O servidor do jogo não respondeu. Tentando de novo…</p>
        ) : !rooms ? (
          <p className="text-xl">Procurando salas…</p>
        ) : rooms.length === 0 ? (
          <p className="text-xl">Nenhuma sala aberta agora. Crie a primeira.</p>
        ) : (
          <Paged items={rooms} rowHeight={76}>
            {(shown) => (
              <ul data-testid="rooms">
                {shown.map((room) => (
                  <RoomRow key={room.code} room={room} onEnter={() => enter(room.code)} />
                ))}
              </ul>
            )}
          </Paged>
        )}
      </section>
    </Sheet>
  );
}
