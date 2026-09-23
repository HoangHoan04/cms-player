export const API_ENDPOINTS = {
  DEVICE: {
    PAIRING_REQUEST: "/player/device/pairing/request",
    PAIRING_STATUS: (pairingCode: string) =>
      `/player/device/pairing/status/${pairingCode}`,
    TOKEN_REFRESH: "/player/device/token/refresh",
    RESOLVE_CONTENT: (deviceId: string) =>
      `/player/device/resolve-content/${deviceId}`,
    COMMANDS: (deviceId: string) => `/player/device/commands/${deviceId}`,
    COMMAND_ACK: (commandId: string) =>
      `/player/device/commands/ack/${commandId}`,
    SCREENSHOTS: "/player/device/screenshots",
    HEARTBEAT: (deviceId: string) => `/player/device/heartbeat/${deviceId}`,
    PROOF_OF_PLAY: "/player/device/proof-of-play",
    CONTENT_SYNC_REPORT: "/player/device/content-sync/report",
    PLAYLIST_TARGET: {
      MOVE: (targetId: string) =>
        `/player/device/playlist-target/${targetId}/move`,
      DELETE: (targetId: string) =>
        `/player/device/playlist-target/${targetId}`,
    },
  },
  APP_UPDATE: {
    CHECK: "/player/app-update/check",
  },
} as const;
