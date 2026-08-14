import { io, Socket } from "socket.io-client";
import {
  getOrGenerateDeviceHintCode,
  getStoredCredentials,
} from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";

let socket: Socket | null = null;
let newCommandCallback: (() => void) | null = null;
let directCommandCallback: ((command: any) => Promise<void>) | null = null;
let devicePairedCallback: ((credentials: any) => void) | null = null;
let deviceActivatedCallback: (() => void) | null = null;
let contentChangedCallback: (() => void) | null = null;
let socketStatusCallback: ((connected: boolean) => void) | null = null;

function getSocketUrl(apiBaseUrl: string): string {
  return apiBaseUrl.replace(/\/api\/?$/i, "");
}

export function initDeviceSocket(
  onNewCommand: () => void,
  onDirectCommand: (command: any) => Promise<void>,
  onDevicePaired?: (credentials: any) => void,
  onDeviceActivated?: () => void,
  onContentChanged?: () => void,
  onSocketStatus?: (connected: boolean) => void,
) {
  newCommandCallback = onNewCommand;
  directCommandCallback = onDirectCommand;
  if (onDevicePaired) devicePairedCallback = onDevicePaired;
  if (onDeviceActivated) deviceActivatedCallback = onDeviceActivated;
  if (onContentChanged) contentChangedCallback = onContentChanged;
  if (onSocketStatus) socketStatusCallback = onSocketStatus;

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  const deviceHintCode = getOrGenerateDeviceHintCode();

  const query: Record<string, string> = {};
  if (deviceId) {
    query.deviceId = deviceId;
  } else if (deviceHintCode) {
    query.deviceHintCode = deviceHintCode;
  }

  const apiBaseUrl = getRuntimeConfig().apiBaseUrl;
  const socketUrl = getSocketUrl(apiBaseUrl);

  console.log(`[DeviceSocket] Đang kết nối tới ${socketUrl} với query:`, query);

  socket = io(socketUrl, {
    query,
    transports: ["websocket"],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Number.POSITIVE_INFINITY,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () => {
    console.log("[DeviceSocket] Kết nối thành công, ID:", socket?.id);
    socketStatusCallback?.(true);
  });

  socket.on("disconnect", (reason) => {
    console.warn("[DeviceSocket] Mất kết nối socket, lý do:", reason);
    socketStatusCallback?.(false);
  });

  socket.on("connect_error", (error) => {
    console.error("[DeviceSocket] Lỗi kết nối socket:", error.message);
  });

  socket.on("device:newCommand", (data) => {
    console.log("[DeviceSocket] Nhận tín hiệu có lệnh mới từ socket:", data);
    if (data && data.commandType) {
      if (directCommandCallback) {
        void directCommandCallback(data);
      }
    } else if (newCommandCallback) {
      newCommandCallback();
    }
  });

  socket.on("device:paired", (data) => {
    console.log("[DeviceSocket] Nhận sự kiện device:paired:", data);
    if (devicePairedCallback) {
      devicePairedCallback(data);
    }
  });

  socket.on("device:activated", (data) => {
    console.log("[DeviceSocket] Nhận sự kiện device:activated:", data);
    if (deviceActivatedCallback) {
      deviceActivatedCallback();
    }
  });

  socket.on("device:contentChanged", () => {
    console.log("[DeviceSocket] Nội dung playlist đã đổi");
    contentChangedCallback?.();
  });
}

export function disconnectDeviceSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
