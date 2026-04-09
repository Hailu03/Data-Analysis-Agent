import { createContext, useContext } from 'react';
import type { SavedConnection } from '../types/datasource';

interface WorkspaceContextValue {
    selectedDs: SavedConnection | null;
}

export const WorkspaceContext = createContext<WorkspaceContextValue>({ selectedDs: null });

export function useWorkspace() {
    return useContext(WorkspaceContext);
}
