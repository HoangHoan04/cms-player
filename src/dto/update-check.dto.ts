export interface UpdateCheckResponse {
  hasUpdate: boolean;
  version?: string;
  versionCode?: number;
  url?: string;
  sha512?: string;
  mandatory?: boolean;
  notes?: string;
}
