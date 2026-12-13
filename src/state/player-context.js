import { createContext, useContext } from 'react';

// Everything the views need (engine state + actions) is provided by App via
// this context, so views stay small and free of prop drilling.
export const PlayerContext = createContext(null);

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside <PlayerContext.Provider>');
  return ctx;
}
