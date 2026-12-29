"use client";

import { useSyncExternalStore } from "react";
import type { OfflineSaleInput } from "@/schemas/pos";

/** A charge waiting on this device. `error` says why the server did not take it. */
export interface SavedOfflineSale extends OfflineSaleInput {
  error: string | null;
}

const STORAGE_KEY = "dolphin_offline_sales_v1";
const CHANGE_EVENT = "dolphin-offline-sales";
const NONE: readonly SavedOfflineSale[] = [];

let lastRaw: string | null = null;
let lastSales: readonly SavedOfflineSale[] = NONE;

/** Keeps the same array while nothing changes, as `useSyncExternalStore` requires. */
export function readOfflineSales(): readonly SavedOfflineSale[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === lastRaw) return lastSales;
  lastRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : NONE;
    lastSales = Array.isArray(parsed) ? (parsed as SavedOfflineSale[]) : NONE;
  } catch {
    lastSales = NONE;
  }
  return lastSales;
}

function write(sales: readonly SavedOfflineSale[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sales));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Throws when the device has no room: the person must know the charge was not saved. */
export function saveOfflineSale(sale: OfflineSaleInput): void {
  write([...readOfflineSales().filter(({ id }) => id !== sale.id), { ...sale, error: null }]);
}

export function markOfflineSale(id: string, error: string | null): void {
  write(readOfflineSales().map((sale) => (sale.id === id ? { ...sale, error } : sale)));
}

export function removeOfflineSale(id: string): void {
  write(readOfflineSales().filter((sale) => sale.id !== id));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useOfflineSales(): readonly SavedOfflineSale[] {
  return useSyncExternalStore(subscribe, readOfflineSales, () => NONE);
}
