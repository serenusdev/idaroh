import { del, get, set } from "idb-keyval";

export interface OfflineDraft<T> { data: T; updatedAt: number; }

export function getDraftKey(userId: string, form = "laporan") {
  return `idaroh:draft:${userId}:${form}`;
}

export async function saveOfflineDraft<T>(userId: string, data: T, form = "laporan") {
  const draft: OfflineDraft<T> = { data, updatedAt: Date.now() };
  await set(getDraftKey(userId, form), draft);
  return draft;
}

export function loadOfflineDraft<T>(userId: string, form = "laporan") {
  return get<OfflineDraft<T>>(getDraftKey(userId, form));
}

export function deleteOfflineDraft(userId: string, form = "laporan") {
  return del(getDraftKey(userId, form));
}
