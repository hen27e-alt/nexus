import type { ServerStatus, NexusEvent } from '@nexus/shared';

declare global {
  interface Window {
    nexusAPI: {
      server: {
        getStatus(): Promise<ServerStatus>;
        restart(): Promise<{ success: boolean; message: string }>;
      };
      events: {
        on(event: string, callback: (event: NexusEvent) => void): () => void;
        onServerStatus(callback: (status: ServerStatus) => void): () => void;
        onServerEvent(callback: (event: NexusEvent) => void): () => void;
        onEngineHealth(callback: (payload: unknown) => void): () => void;
        onJobUpdate(callback: (event: NexusEvent) => void): () => void;
        onNodeResources(callback: (payload: unknown) => void): () => void;
        onChannelEvent(callback: (payload: unknown) => void): () => void;
      };
      native: {
        openExternal(url: string): void;
        getVersion(): Promise<string>;
      };
    };
  }
}

export {};
