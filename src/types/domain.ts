export interface DeviceCredentials {
  deviceId: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: string;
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

export interface DeviceCommand {
  id: string;
  commandType:
    | "REBOOT"
    | "TAKE_SCREENSHOT"
    | "CLEAR_CACHE"
    | "UPDATE_APP"
    | "SYNC_CONTENT";
  payloadJson?: Record<string, unknown>;
  status: "PENDING" | "SENT" | "ACKED" | "FAILED";
}

export interface ResolvedContent {
  type: "EMERGENCY" | "PLAYLIST" | "NONE";
  layout?: Layout;
  playlist?: ResolvedPlaylist;
  emergency?: ResolvedEmergency;
}
