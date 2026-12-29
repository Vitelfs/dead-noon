import { matchMaker } from '@colyseus/core';
import { LISTED_ROOMS, type RoomListing, ROOMS } from '@dead-noon/protocol';

export type RoomMetadata = Pick<RoomListing, 'title' | 'locked' | 'outlaw'>;
const MAX_LISTED = 60;

/** Every room that people can open, those with a free seat first. Passwords never leave the room. */
export async function listRooms(): Promise<RoomListing[]> {
  const rooms = await matchMaker.query({});
  return rooms
    .flatMap((room) => {
      const kind = LISTED_ROOMS.find((k) => ROOMS[k] === room.name);
      const metadata = room.metadata as RoomMetadata | undefined;
      if (!kind || !metadata?.title || !room.clients) return [];
      const listing: RoomListing = {
        code: room.roomId,
        title: metadata.title,
        kind,
        locked: metadata.locked,
        players: room.clients,
        capacity: room.maxClients,
        open: !room.locked && room.clients < room.maxClients,
        ...(metadata.outlaw && { outlaw: metadata.outlaw }),
      };
      return [listing];
    })
    .sort((a, b) => Number(b.open) - Number(a.open) || a.title.localeCompare(b.title))
    .slice(0, MAX_LISTED);
}
