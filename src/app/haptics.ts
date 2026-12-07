import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export const triggerHaptic = (type: 'light' | 'medium' | 'success' | 'selection' = 'light') => {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (type === 'light') Haptics.impact({ style: ImpactStyle.Light });
    else if (type === 'medium') Haptics.impact({ style: ImpactStyle.Medium });
    else if (type === 'success') Haptics.notification({ type: NotificationType.Success });
    else if (type === 'selection') Haptics.selectionChanged();
  } catch {}
};
