import { contextBridge, ipcRenderer } from 'electron';
import type { ServerStatus, NexusEvent } from '@nexus/shared';

type EventCallback = (event: NexusEvent) => void;

contextBridge.exposeInMainWorld('nexusAPI', {
  server: {
    getStatus: (): Promise<ServerStatus> =>
      ipcRenderer.invoke('server:get-status'),
    restart: (): Promise<{ success: boolean; message: string }> =>
      ipcRenderer.invoke('server:restart'),
  },

  events: {
    on: (event: string, callback: EventCallback): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: NexusEvent) => callback(data);
      ipcRenderer.on(event, handler);
      return () => ipcRenderer.removeListener(event, handler);
    },
    onServerStatus: (callback: (status: ServerStatus) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: ServerStatus) => callback(data);
      ipcRenderer.on('server:status', handler);
      return () => ipcRenderer.removeListener('server:status', handler);
    },
    onServerEvent: (callback: EventCallback): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: NexusEvent) => callback(data);
      ipcRenderer.on('server:event', handler);
      return () => ipcRenderer.removeListener('server:event', handler);
    },
    onEngineHealth: (callback: (payload: unknown) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: unknown) => callback(data);
      ipcRenderer.on('engine:health', handler);
      return () => ipcRenderer.removeListener('engine:health', handler);
    },
    onJobUpdate: (callback: (event: NexusEvent) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: NexusEvent) => callback(data);
      ipcRenderer.on('job:update', handler);
      return () => ipcRenderer.removeListener('job:update', handler);
    },
    onNodeResources: (callback: (payload: unknown) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: unknown) => callback(data);
      ipcRenderer.on('node:resources', handler);
      return () => ipcRenderer.removeListener('node:resources', handler);
    },
    onChannelEvent: (callback: (payload: unknown) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, data: unknown) => callback(data);
      ipcRenderer.on('channel:event', handler);
      return () => ipcRenderer.removeListener('channel:event', handler);
    },
  },

  native: {
    openExternal: (url: string): void => {
      ipcRenderer.invoke('native:open-external', url);
    },
    getVersion: (): Promise<string> =>
      ipcRenderer.invoke('native:get-version'),
  },
});

declare global {
  interface Window {
    nexusAPI: {
      server: {
        getStatus(): Promise<ServerStatus>;
        restart(): Promise<{ success: boolean; message: string }>;
      };
      events: {
        on(event: string, callback: EventCallback): () => void;
        onServerStatus(callback: (status: ServerStatus) => void): () => void;
        onServerEvent(callback: EventCallback): () => void;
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
