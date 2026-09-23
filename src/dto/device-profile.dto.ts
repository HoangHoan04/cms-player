export interface NavigatorUAData {
  brands?: Array<{ brand: string; version: string }>;
  platform?: string;
  getHighEntropyValues?: (
    hints: string[],
  ) => Promise<Record<string, string | undefined>>;
}

export interface ParsedUserAgent {
  manufacturer?: string;
  brand?: string;
  model?: string;
  osVersion?: string;
  osSdk?: string;
}

export interface DeviceProfilePayload {
  screenName?: string;
  macAddress?: string;
  language?: string;
  screenWidth?: number;
  screenHeight?: number;
  screenResolution?: string;
  orientation?: string;
  storageTotalMb?: number;
  storageFreeMb?: number;
  osVersion?: string;
  osSdk?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  timezone?: string;
  screenType?: string;
  customId?: string;
  currentLayoutId?: string;
  currentLayoutName?: string;
  osType?: string;
  cpuUsage?: number;
  ramUsage?: number;
  temperature?: number;
}
