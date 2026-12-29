import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { matchMaker, ServerError } from '@colyseus/core';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, roomOptionsSchema, WRONG_PASSWORD } from '@dead-noon/protocol';
import { RateLimiter } from './rateLimiter.ts';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Password of a room, kept only as a hash. */
export class RoomLock {
  #password: Buffer | null = null;
  /** Shared by everyone who tries, so that a password cannot be guessed by insisting. */
  #guesses = new RateLimiter(0.5, 10);

  get locked(): boolean {
    return this.#password !== null;
  }

  set(password: string | undefined): void {
    if (password) this.#password = digest(password);
  }

  /** Lets in whoever knows the password, and throws for the others. */
  open(options: unknown): true {
    if (!this.#password) return true;
    const { password = '' } = roomOptionsSchema.catch({}).parse(options);
    if (this.#guesses.take(performance.now()) && timingSafeEqual(digest(password), this.#password))
      return true;
    throw new ServerError(WRONG_PASSWORD, 'Senha incorreta');
  }
}

export async function uniqueRoomCode(): Promise<string> {
  for (;;) {
    const code = Array.from(
      { length: ROOM_CODE_LENGTH },
      () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
    ).join('');
    if ((await matchMaker.query({ roomId: code })).length === 0) return code;
  }
}
