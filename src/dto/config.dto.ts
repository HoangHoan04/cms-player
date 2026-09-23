export interface RuntimeConfig {
  apiBaseUrl: string;
  deviceName?: string;
  settingsPin: string;
  heartbeatIntervalSec: number;
  contentPollIntervalSec: number;
  commandPollIntervalSec: number;
  updateCheckIntervalHours: number;
}
