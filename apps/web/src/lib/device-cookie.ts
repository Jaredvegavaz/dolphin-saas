import { cookies } from "next/headers";
import {
  DEVICE_COOKIE_MAX_AGE,
  DEVICE_COOKIE_NAME,
  parseDeviceMemory,
  serializeDeviceMemory,
  type DeviceMemory,
} from "./device";

export async function readDeviceMemory(): Promise<DeviceMemory | null> {
  return parseDeviceMemory((await cookies()).get(DEVICE_COOKIE_NAME)?.value);
}

export async function rememberDevice(memory: DeviceMemory): Promise<void> {
  (await cookies()).set(DEVICE_COOKIE_NAME, serializeDeviceMemory(memory), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE,
  });
}

export async function forgetDevice(): Promise<void> {
  (await cookies()).delete(DEVICE_COOKIE_NAME);
}
