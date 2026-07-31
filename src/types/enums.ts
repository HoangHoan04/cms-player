export const EFileType = {
  IMAGE: "IMAGE" as const,
  VIDEO: "VIDEO" as const,
  AUDIO: "AUDIO" as const,
  STREAM: "STREAM" as const,
  HTML5: "HTML5" as const,
};
export type EFileType = (typeof EFileType)[keyof typeof EFileType];

export const EApprovalStatus = {
  DRAFT: "DRAFT" as const,
  PENDING: "PENDING" as const,
  APPROVED: "APPROVED" as const,
  REJECTED: "REJECTED" as const,
};
export type EApprovalStatus =
  (typeof EApprovalStatus)[keyof typeof EApprovalStatus];

export const ETargetType = {
  DEVICE: "DEVICE" as const,
  BRANCH: "BRANCH" as const,
  DEVICE_GROUP: "DEVICE_GROUP" as const,
};
export type ETargetType = (typeof ETargetType)[keyof typeof ETargetType];

export const EContentType = {
  EMERGENCY: "EMERGENCY" as const,
  PLAYLIST: "PLAYLIST" as const,
  NONE: "NONE" as const,
};
export type EContentType = (typeof EContentType)[keyof typeof EContentType];

export const ECommandStatus = {
  PENDING: "PENDING" as const,
  SENT: "SENT" as const,
  ACKED: "ACKED" as const,
  FAILED: "FAILED" as const,
};
export type ECommandStatus =
  (typeof ECommandStatus)[keyof typeof ECommandStatus];

export const EOrientation = {
  LANDSCAPE: "LANDSCAPE" as const,
  PORTRAIT: "PORTRAIT" as const,
};
export type EOrientation = (typeof EOrientation)[keyof typeof EOrientation];

export const EOsType = {
  WINDOWS: "WINDOWS" as const,
  LINUX: "LINUX" as const,
  ANDROID: "ANDROID" as const,
  TIZEN: "TIZEN" as const,
  WEB_OS: "WEB_OS" as const,
  CHROME_OS: "CHROME_OS" as const,
};
export type EOsType = (typeof EOsType)[keyof typeof EOsType];

export const EScreenType = {
  DIGITAL_SIGNAGE: "DIGITAL_SIGNAGE" as const,
  DISPLAY: "DISPLAY" as const,
  TABLET: "TABLET" as const,
};
export type EScreenType = (typeof EScreenType)[keyof typeof EScreenType];

export const ESyncStatus = {
  DOWNLOADING: "DOWNLOADING" as const,
  SYNCED: "SYNCED" as const,
  FAILED: "FAILED" as const,
};
export type ESyncStatus = (typeof ESyncStatus)[keyof typeof ESyncStatus];

export const EPopStatus = {
  SUCCESS: "SUCCESS" as const,
  INTERRUPTED: "INTERRUPTED" as const,
  SKIPPED: "SKIPPED" as const,
};
export type EPopStatus = (typeof EPopStatus)[keyof typeof EPopStatus];

export const EPairingStatus = {
  PENDING: "PENDING" as const,
  USED: "USED" as const,
  EXPIRED: "EXPIRED" as const,
};
export type EPairingStatus =
  (typeof EPairingStatus)[keyof typeof EPairingStatus];
