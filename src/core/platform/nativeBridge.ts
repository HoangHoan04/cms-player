export interface NativeDeviceInfo {
  screenName?: string;
  macAddress?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  osVersion?: string;
  osSdk?: string;
  osType?: string;
}

type AndroidBridge = {
  getMacAddress?: () => string;
  getDeviceModel?: () => string;
  getManufacturer?: () => string;
  getBrand?: () => string;
  getOsVersion?: () => string;
  getSdkVersion?: () => string;
  getScreenName?: () => string;
};

declare global {
  interface Window {
    Android?: AndroidBridge;
    webOS?: {
      deviceInfo?: (cb: (info: { modelName?: string; platformVersion?: string }) => void) => void;
    };
  }
}

function readAndroidBridge(): NativeDeviceInfo | null {
  const bridge = window.Android;
  if (!bridge) return null;

  return {
    screenName: bridge.getScreenName?.(),
    macAddress: bridge.getMacAddress?.(),
    manufacturer: bridge.getManufacturer?.(),
    brand: bridge.getBrand?.(),
    model: bridge.getDeviceModel?.(),
    osVersion: bridge.getOsVersion?.(),
    osSdk: bridge.getSdkVersion?.(),
    osType: "ANDROID",
  };
}

export function readNativeDeviceInfo(): NativeDeviceInfo | null {
  const android = readAndroidBridge();
  if (android && Object.values(android).some(Boolean)) {
    return android;
  }
  return null;
}

export async function readNativeDeviceInfoAsync(): Promise<NativeDeviceInfo | null> {
  const sync = readNativeDeviceInfo();
  if (sync) return sync;

  if (window.webOS?.deviceInfo) {
    return new Promise((resolve) => {
      try {
        window.webOS!.deviceInfo!((info) => {
          resolve({
            model: info.modelName,
            osVersion: info.platformVersion,
            osType: "WEB_OS",
            brand: "LG",
          });
        });
      } catch {
        resolve(null);
      }
    });
  }

  return null;
}
