import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';

interface WebWakeLockSentinel {
  released: boolean;
  release: () => Promise<void>;
}

let activeWebSentinel: WebWakeLockSentinel | null = null;
let nativeLockActive = false;

export async function acquireForegroundWakeLock(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      if (!nativeLockActive) {
        await KeepAwake.keepAwake();
        nativeLockActive = true;
      }
      return true;
    } catch {
      return false;
    }
  }
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WebWakeLockSentinel> };
    };
    if (nav.wakeLock?.request) {
      if (!activeWebSentinel || activeWebSentinel.released) {
        activeWebSentinel = await nav.wakeLock.request('screen');
      }
      return true;
    }
  } catch {
    // Headless or browser tab hidden — gracefully keep foreground tracking running
  }
  return false;
}

export async function releaseForegroundWakeLock(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      if (nativeLockActive) {
        await KeepAwake.allowSleep();
        nativeLockActive = false;
      }
    } catch {
      nativeLockActive = false;
    }
    return;
  }
  if (activeWebSentinel && !activeWebSentinel.released) {
    try {
      await activeWebSentinel.release();
    } catch {
      // ignore already-released sentinel
    }
    activeWebSentinel = null;
  }
}
