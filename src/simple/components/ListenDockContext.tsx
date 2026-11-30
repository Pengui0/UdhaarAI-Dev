import React, { createContext, useContext } from 'react';

export interface ListenDockState {
  isSpeaking: boolean;
  listenLabel: string;
  stopLabel: string;
  hintLabel?: string;
  onToggleSpeak: () => void;
  onLongPressSlow: () => void;
}

const ListenDockContext = createContext<ListenDockState | null>(null);

export const ListenDockProvider: React.FC<{
  value: ListenDockState | null;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <ListenDockContext.Provider value={value}>{children}</ListenDockContext.Provider>
);

export function useListenDock(): ListenDockState | null {
  return useContext(ListenDockContext);
}
