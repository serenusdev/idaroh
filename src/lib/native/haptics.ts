import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

export type HapticKind = "success" | "selection" | "impact";

export async function triggerHaptic(kind: HapticKind): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    if (kind === "success") await Haptics.notification({ type: NotificationType.Success });
    else if (kind === "selection") await Haptics.selectionChanged();
    else await Haptics.impact({ style: ImpactStyle.Light });
    return true;
  } catch {
    return false;
  }
}
