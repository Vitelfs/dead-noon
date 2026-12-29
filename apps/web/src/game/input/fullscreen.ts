/** Only Chromium has it: keys that the browser hands over to the page while it is in full screen. */
interface KeyboardLock {
  lock(codes?: string[]): Promise<void>;
  unlock(): void;
}
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/**
 * Everything that the browser or the system would take while Ctrl, Tab or Windows are held. Escape is
 * left out on purpose: it always has to be a way out.
 */
const CAPTURED = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `Key${c}`),
  ...'0123456789'.split('').map((c) => `Digit${c}`),
  ...['Tab', 'MetaLeft', 'MetaRight', 'AltLeft', 'ControlLeft', 'ControlRight', 'F4', 'F5', 'F11'],
];

/** Whether Ctrl+W and the like can be taken from this browser. */
export const canCaptureKeys = () => keyboard() !== undefined;

/** Has to be called from a click or a key press. Failing is fine: the game also works in a window. */
export async function enterFullscreen(): Promise<void> {
  try {
    if (!document.fullscreenElement)
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await keyboard()?.lock(CAPTURED);
  } catch {
    // No recent gesture, or a browser that does not allow it.
  }
}

export function leaveFullscreen(): void {
  keyboard()?.unlock();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}
