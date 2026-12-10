import { useSyncExternalStore } from "react";
import { guides } from "@/mocks";
import { seedOrders } from "@/mocks/orders";
import type { Order, OrderStatus } from "@/types";
import { applyOrderAction, type OrderAction, type OrderChange, type OrderParty } from "./cancellation";
import { serviceHours, type ServiceDuration } from "./pricing";
import { orderNotesKey, ordersChanged, ordersKey, withBrowserLock } from "./storage";

export const statuses: OrderStatus[] = ["pending", "confirmed", "completed", "cancelled"];
type Failure = "storageFailed" | "staleOrder" | "unavailableSlot" | "guideNotBookable";
type Result = { ok: true; order: Order } | { ok: false; error: Failure };

type Reservation = Pick<Order, "guide_id" | "service_date" | "time_slot" | "service_duration">;
type NewOrder = Omit<Order, "status" | "created_at" | "updated_at" | "cancel_reason" | "cancel_request" | "forced_cancellation">;

let cachedRaw: string | null | undefined;
let cachedOrders: Order[] = seedOrders;
let cachedNotesRaw: string | null | undefined;
let cachedNotes: Record<string, string> = {};

function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== "object") return false;
  const order = value as Partial<Order>;
  const request = order.cancel_request;
  const forced = order.forced_cancellation;
  if (request !== undefined && (!request || typeof request.request_id !== "string"
    || (request.requested_by !== "visitor" && request.requested_by !== "guide")
    || typeof request.reason !== "string" || typeof request.requested_at !== "string")) return false;
  if (forced !== undefined && (!forced || (forced.cancelled_by !== "visitor" && forced.cancelled_by !== "guide")
    || typeof forced.deposit_deducted !== "number")) return false;
  return typeof order.order_id === "string" && typeof order.guide_id === "string"
    && typeof order.guest_id === "string" && typeof order.service_date === "string"
    && typeof order.time_slot === "string" && typeof order.total_amount === "number"
    && typeof order.adults_count === "number" && typeof order.amount_guide === "number"
    && typeof order.service_duration === "string" && typeof order.docMasked === "string"
    && (order.insurancePlan === "none" || order.insurancePlan === "basic" || order.insurancePlan === "plus")
    && (order.paymentMethod === "demo_card" || order.paymentMethod === "meetup")
    && order.status !== undefined && statuses.includes(order.status);
}

function parseOrders(raw: string | null): Order[] {
  if (raw === null) return seedOrders;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isOrder) : seedOrders;
  } catch {
    return seedOrders;
  }
}

function getOrders() {
  try {
    const raw = localStorage.getItem(ordersKey);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedOrders = parseOrders(raw);
    }
    return cachedOrders;
  } catch {
    return seedOrders;
  }
}

function parseNotes(raw: string | null): Record<string, string> {
  try {
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, note]) => typeof note === "string"));
  } catch {
    return {};
  }
}

function getNotes() {
  try {
    const raw = localStorage.getItem(orderNotesKey);
    if (raw !== cachedNotesRaw) {
      cachedNotesRaw = raw;
      cachedNotes = parseNotes(raw);
    }
  } catch {
    return cachedNotes;
  }
  return cachedNotes;
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === ordersKey || event.key === orderNotesKey || event.key === null) listener();
  }
  window.addEventListener(ordersChanged, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ordersChanged, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useOrders() {
  return useSyncExternalStore(subscribe, getOrders);
}

export function useOrderNote(orderId: string) {
  return useSyncExternalStore(subscribe, getNotes)[orderId] ?? "";
}

export function latestOrders() {
  return parseOrders(localStorage.getItem(ordersKey));
}

function writeLocked<T>(action: () => T): Promise<T> {
  return withBrowserLock("beijing-go-orders", action);
}

function writeOrders(orders: Order[]) {
  localStorage.setItem(ordersKey, JSON.stringify(orders));
  window.dispatchEvent(new Event(ordersChanged));
}

function minutes(time: string) {
  const [hours = 0, mins = 0] = time.split(":").map(Number);
  return hours * 60 + mins;
}

function length(duration: string) {
  return Object.hasOwn(serviceHours, duration) ? serviceHours[duration as ServiceDuration] * 60 : 180;
}

export function slotTaken(reservation: Reservation, orders: Order[], except?: string) {
  const start = minutes(reservation.time_slot);
  const end = start + length(reservation.service_duration);
  return orders.some((order) => {
    if (order.order_id === except || order.status !== "confirmed"
      || order.guide_id !== reservation.guide_id || order.service_date !== reservation.service_date) return false;
    const other = minutes(order.time_slot);
    return start < other + length(order.service_duration) && other < end;
  });
}

export async function createOrder(input: NewOrder): Promise<Result> {
  try {
    return await writeLocked<Result>(() => {
      const orders = latestOrders();
      const existing = orders.find((order) => order.order_id === input.order_id);
      if (existing) return { ok: true, order: existing };
      const guide = guides.find((item) => item.guide_id === input.guide_id);
      if (guide?.audit_status !== "approved") return { ok: false, error: "guideNotBookable" };
      if (slotTaken(input, orders)) return { ok: false, error: "unavailableSlot" };

      const timestamp = new Date().toISOString();
      const order: Order = { ...input, status: "pending", created_at: timestamp, updated_at: timestamp };
      writeOrders([order, ...orders]);
      return { ok: true, order };
    });
  } catch {
    return { ok: false, error: "storageFailed" };
  }
}

export async function changeOrder(orderId: string, role: OrderParty, action: OrderAction,
  change: OrderChange = {}): Promise<Result> {
  try {
    return await writeLocked<Result>(() => {
      const orders = latestOrders();
      const current = orders.find((order) => order.order_id === orderId);
      if (!current) return { ok: false, error: "staleOrder" };
      const timestamp = new Date().toISOString();
      const requestId = action === "requestCancel" ? (crypto.randomUUID?.() ?? timestamp) : "";
      const next = applyOrderAction(current, role, action, change, timestamp, requestId);
      if (!next) return { ok: false, error: "staleOrder" };
      if (action === "accept" && slotTaken(current, orders, orderId)) return { ok: false, error: "unavailableSlot" };

      writeOrders(orders.map((order) => order.order_id === orderId ? next : order));
      return { ok: true, order: next };
    });
  } catch {
    return { ok: false, error: "storageFailed" };
  }
}

export async function saveOrderNote(orderId: string, value: string) {
  try {
    return await writeLocked(() => {
      const order = latestOrders().find((item) => item.order_id === orderId);
      if (!order || order.status === "cancelled") return false;
      const notes = parseNotes(localStorage.getItem(orderNotesKey));
      const cleaned = value.trim().slice(0, 300);
      if (cleaned) notes[orderId] = cleaned;
      else delete notes[orderId];
      localStorage.setItem(orderNotesKey, JSON.stringify(notes));
      window.dispatchEvent(new Event(ordersChanged));
      return true;
    });
  } catch {
    return false;
  }
}
