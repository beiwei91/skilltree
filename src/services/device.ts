import { android } from "./files";

let port: MessagePort | undefined,
  reply: ((allowed: boolean) => void) | undefined;
let theme = "",
  reminder = "";
if (android)
  window.addEventListener("message", (e) => {
    if (e.data !== "skilltree-device" || e.source || port || !e.ports[0])
      return;
    port = e.ports[0];
    port.onmessage = (e) => {
      reply?.(e.data === "allowed");
      reply = undefined;
    };
    if (theme) port.postMessage(theme);
    if (reminder) port.postMessage(reminder);
  });
export function deviceSettings(dark: boolean, when: number) {
  if (!android) return;
  const next = dark ? "dark" : "light",
    alarm = "alarm:" + when;
  if (theme !== next) port?.postMessage(next);
  if (reminder !== alarm) port?.postMessage(alarm);
  theme = next;
  reminder = alarm;
}
export function haptic() {
  port?.postMessage("haptic");
}
export async function notifications() {
  if (!android)
    return (
      "Notification" in window &&
      (await Notification.requestPermission()) === "granted"
    );
  if (!port || reply) return false;
  return new Promise<boolean>((resolve) => {
    const timeout = window.setTimeout(() => {
      reply = undefined;
      resolve(false);
    }, 60000);
    reply = (allowed) => {
      clearTimeout(timeout);
      resolve(allowed);
    };
    port?.postMessage("permission");
  });
}
