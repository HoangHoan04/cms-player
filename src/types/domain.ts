import {
  EApprovalStatus,
  ECommandStatus,
  EContentType,
  EFileType,
  EOrientation,
  ETargetType,
} from "./enums";

export interface DeviceCredentials {
  deviceId: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: string;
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
  orientation: EOrientation;
  width?: number;
  height?: number;
  zonesJson: Zone[];
}

export interface Media {
  id: string;
  fileUrl: string;
  cloudinaryUrl?: string;
  fileType: EFileType;
  checksum?: string | null;
  fileName?: string;
  mimeType?: string;
  size?: number;
  /** Duration in seconds (VIDEO/AUDIO). */
  duration?: number;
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
  approvalStatus: EApprovalStatus;
  items: PlaylistItem[];
}

export interface ResolvedPlaylist {
  id: string;
  name?: string;
  layoutId: string;
  approvalStatus: EApprovalStatus;
  items: ResolvedPlaylistItem[];
}

export interface PlaylistTarget {
  id: string;
  playlistId: string;
  targetType: ETargetType;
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
  targetType: ETargetType;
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
  payloadJson?: Record<string, unknown> | string;
  status: ECommandStatus;
  createdAt?: string;
}

export interface ResolvedContent {
  type: EContentType;
  layout?: Layout;
  playlist?: ResolvedPlaylist;
  emergency?: ResolvedEmergency;
  /** ISO timestamp when this resolve result should be rechecked (timeslot end / TTL). */
  validUntil?: string;
  queue?: Array<{
    id: string;
    playlistId: string;
    playlistName: string;
    priority: number;
    timeSlotName: string;
    isActive: boolean;
    startDate: string;
    endDate: string;
  }>;
}
