import { io, Socket } from "socket.io-client";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";

let socket: Socket | null = null;
let newCommandCallback: (() => void) | null = null;
let directCommandCallback: ((command: any) => Promise<void>) | null = null;

function getSocketUrl(apiBaseUrl: string): string {
  return apiBaseUrl.replace(/\/api\/?$/i, "");
}

export function initDeviceSocket(
  onNewCommand: () => void,
  onDirectCommand: (command: any) => Promise<void>
) {
  newCommandCallback = onNewCommand;
  directCommandCallback = onDirectCommand;
  
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.warn("[DeviceSocket] Không thể kết nối socket vì thiếu deviceId");
    return;
  }

  const apiBaseUrl = getRuntimeConfig().apiBaseUrl;
  const socketUrl = getSocketUrl(apiBaseUrl);

  console.log(`[DeviceSocket] Đang kết nối tới ${socketUrl} với deviceId=${deviceId}`);

  socket = io(socketUrl, {
    query: { deviceId },
    transports: ["websocket"],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Number.POSITIVE_INFINITY,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () => {
    console.log("[DeviceSocket] Kết nối thành công, ID:", socket?.id);
  });

  socket.on("disconnect", (reason) => {
    console.warn("[DeviceSocket] Mất kết nối socket, lý do:", reason);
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
}

export function disconnectDeviceSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
