import { createContext, useContext } from 'react';
import type { SavedConnection } from '../types/datasource';

interface WorkspaceContextValue {
    selectedDs: SavedConnection | null;
    setSelectedDs: (ds: SavedConnection | null) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue>({ 
    selectedDs: null,
    setSelectedDs: () => {} 
});

export function useWorkspace() {
    return useContext(WorkspaceContext);
}
