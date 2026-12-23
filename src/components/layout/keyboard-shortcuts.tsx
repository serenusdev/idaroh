"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { tinykeys } from "tinykeys";

function isEditableTarget(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  return Boolean(target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)));
}

export function KeyboardShortcuts() {
  const router = useRouter();
  React.useEffect(() => {
    const unsubscribe = tinykeys(window, {
      "$mod+k": (event) => { event.preventDefault(); window.dispatchEvent(new CustomEvent("idaroh:command-palette")); },
      "g b": () => router.push("/"),
      "g p": () => router.push("/kehadiran"),
      "g r": () => router.push("/review"),
      c: () => router.push("/tugas?new=1"),
    }, { ignore: (event) => isEditableTarget(event) && !(event.ctrlKey || event.metaKey) });
    return unsubscribe;
  }, [router]);
  return null;
}
