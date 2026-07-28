export interface DeviceCredentials {
  deviceId: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: string;
  /** Gắn với một lần cài trên một máy — tránh dùng chung credentials giữa các máy. */
  installId?: string;
}

export interface Zone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layout {
  id: string;
  name?: string;
  orientation: "LANDSCAPE" | "PORTRAIT";
  width?: number;
  height?: number;
  zonesJson: Zone[];
}

export interface Media {
  id: string;
  fileUrl: string;
  fileType: "IMAGE" | "VIDEO" | "AUDIO" | "STREAM" | "HTML5";
  checksum: string;
}

export interface PlaylistItem {
  id: string;
  mediaId: string;
  zoneId: string;
  sortOrder: number;
  displayDuration: number;
}

export interface ResolvedPlaylistItem {
  id: string;
  zoneId: string;
  sortOrder: number;
  displayDuration: number;
  media: Media;
}

export interface Playlist {
  id: string;
  layoutId: string;
  approvalStatus: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED";
  items: PlaylistItem[];
}

export interface ResolvedPlaylist {
  id: string;
  name?: string;
  layoutId: string;
  approvalStatus: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED";
  items: ResolvedPlaylistItem[];
}

export interface PlaylistTarget {
  id: string;
  playlistId: string;
  targetType: "DEVICE" | "BRANCH" | "DEVICE_GROUP";
  deviceId?: string;
  branchId?: string;
  deviceGroupId?: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  repeatDays: string;
  priority: number;
  isActive: boolean;
}

export interface EmergencyBroadcast {
  id: string;
  mediaId: string;
  targetType: "DEVICE" | "BRANCH" | "DEVICE_GROUP";
  deviceId?: string;
  branchId?: string;
  deviceGroupId?: string;
  message?: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

export interface ResolvedEmergency extends EmergencyBroadcast {
  media?: Media;
}

export type DeviceCommandType =
  | "REBOOT"
  | "SCREENSHOT"
  | "TAKE_SCREENSHOT"
  | "CLEAR_CACHE"
  | "UPDATE_APP"
  | "VOLUME_SET"
  | "POWER_ON"
  | "POWER_OFF"
  | "SYNC_NOW"
  | "SYNC_CONTENT";

export interface DeviceCommand {
  id: string;
  commandType: DeviceCommandType | string;
  /** Server có thể trả jsonb đã parse hoặc chuỗi JSON thô tuỳ cách gửi lệnh. */
  payloadJson?: Record<string, unknown> | string;
  status: "PENDING" | "SENT" | "ACKED" | "FAILED";
  /** Thời điểm admin bấm lệnh, dùng để bỏ qua lệnh đã quá cũ. */
  createdAt?: string;
}

export interface ResolvedContent {
  type: "EMERGENCY" | "PLAYLIST" | "NONE";
  layout?: Layout;
  playlist?: ResolvedPlaylist;
  emergency?: ResolvedEmergency;
}
