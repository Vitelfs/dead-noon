import { createContext, useContext } from 'react';
import type { GameClient } from './core/GameClient.ts';

export const GameContext = createContext<GameClient | null>(null);

export function useGame(): GameClient {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame must be used inside the game shell');
  return game;
}
