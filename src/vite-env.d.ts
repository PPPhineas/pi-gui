/// <reference types="vite/client" />

type PiGuiUnlisten = () => void;

interface PiGuiStartOptions {
  exePath: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
}

interface PiGuiSessionMeta {
  path: string;
  id: string;
  name: string | null;
  preview: string;
  message_count: number;
  modified_ms: number;
}

interface PiGuiDownloadResult {
  canceled: boolean;
  path: string;
}

interface PiGuiWindowBridge {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (maximized: boolean) => void) => PiGuiUnlisten;
}

interface PiGuiBridge {
  startPi: (options: PiGuiStartOptions) => Promise<void>;
  sendRpcLine: (line: string) => Promise<void>;
  stopPi: () => Promise<void>;
  listSessions: (dir: string) => Promise<PiGuiSessionMeta[]>;
  deleteSession: (path: string) => Promise<void>;
  downloadFile: (url: string, suggestedName?: string) => Promise<PiGuiDownloadResult>;
  onPiRpcLine: (callback: (line: string) => void) => PiGuiUnlisten;
  onPiStderr: (callback: (line: string) => void) => PiGuiUnlisten;
  onPiExit: (callback: (code: number | null) => void) => PiGuiUnlisten;
  window: PiGuiWindowBridge;
}

interface Window {
  piGui: PiGuiBridge;
}
