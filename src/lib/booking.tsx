import { createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { EnglishCopy } from "@/content/en";
import { guides } from "@/mocks";
import type { Gender, Order } from "@/types";
import { slotTaken } from "./orders";
import { availableStarts, type ServiceDuration } from "./pricing";
import { demoReset } from "./storage";

export type BookingDraft = {
  entry: string;
  orderId: string;
  guideId: string;
  tourId: string;
  destination: string;
  date: string;
  time: string;
  duration: ServiceDuration;
  adults: string;
  children: string;
  childAges: string[];
  name: string;
  gender: Gender;
  age: string;
  contact: string;
  emergency: string;
  languages: string[];
  passport: string;
  photo: File | "sample" | null;
  wantsInsurance: boolean;
  insurance: Order["insurancePlan"];
  minors: boolean;
  payment: Order["paymentMethod"];
  consent: boolean;
  step: number;
};

const BookingContext = createContext<{
  draft: BookingDraft | null;
  setDraft: Dispatch<SetStateAction<BookingDraft | null>>;
} | null>(null);

export function BookingDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<BookingDraft | null>(null);

  useEffect(() => {
    const reset = () => setDraft(null);
    window.addEventListener(demoReset, reset);
    return () => window.removeEventListener(demoReset, reset);
  }, []);

  return <BookingContext.Provider value={{ draft, setDraft }}>{children}</BookingContext.Provider>;
}

export function useBookingDraft() {
  const state = useContext(BookingContext);
  if (!state) throw new Error("Booking draft provider missing.");
  return state;
}

export const ageRanges = ["18–29", "30–44", "45–59", "60+"] as const;
export const genders: Gender[] = ["prefer_not_to_say", "female", "male"];
export const sampleTraveler = {
  name: "Alex Demo", gender: "prefer_not_to_say", age: "30–44",
  contact: "alex@example.com", languages: ["en"],
} satisfies Partial<BookingDraft>;

export type BookingField = "guide" | "date" | "time" | "adults" | "children" | "childAges"
  | "destination" | "name" | "age" | "contact" | "languages" | "passport"
  | "photo" | "insurance" | "minors" | "consent";
export type BookingErrors = Partial<Record<BookingField, keyof EnglishCopy>>;
const intPattern = /^\d+$/;

export function whole(value: string, from: number, to: number) {
  return intPattern.test(value) && Number(value) >= from && Number(value) <= to;
}

export function childCount(draft: BookingDraft) {
  return whole(draft.children, 0, 4) ? Number(draft.children) : 0;
}

export function supportedPhoto(file: File) {
  return ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size > 0 && file.size <= 5_000_000;
}

export function canPickTime(draft: BookingDraft, time: string, orders: Order[]) {
  return !slotTaken({
    guide_id: draft.guideId, service_date: draft.date,
    time_slot: time, service_duration: draft.duration,
  }, orders);
}

export function validateBooking(draft: BookingDraft, step: number, orders: Order[]): BookingErrors {
  const errors: BookingErrors = {};
  if (step === 0) {
    const guide = guides.find((item) => item.guide_id === draft.guideId);
    if (guide?.audit_status !== "approved") errors.guide = "guideNotBookable";
    if (!guide?.availability.includes(draft.date)) errors.date = "dateError";
    if (!availableStarts(draft.duration).some((time) => time === draft.time)
      || !canPickTime(draft, draft.time, orders)) errors.time = "slotError";
    if (!draft.tourId && !draft.destination) errors.destination = "destinationError";
    if (!whole(draft.adults, 1, 8)) errors.adults = "partyError";
    if (!whole(draft.children, 0, 4)) errors.children = "partyError";
    if (childCount(draft) && Array.from({ length: childCount(draft) }, (_, index) => draft.childAges[index] ?? "")
      .some((age) => !whole(age, 0, 17))) errors.childAges = "childAgeError";
  }
  if (step === 1) {
    if (draft.name.trim().length < 2) errors.name = "nameError";
    if (!ageRanges.some((age) => age === draft.age)) errors.age = "ageError";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.contact.trim())) errors.contact = "contactError";
    if (!draft.languages.length) errors.languages = "languageError";
  }
  if (step === 2) {
    if (!/^[a-z0-9]{6,18}$/i.test(draft.passport.trim())) errors.passport = "passportError";
    if (!draft.photo || (draft.photo !== "sample" && !supportedPhoto(draft.photo))) errors.photo = "photoError";
  }
  if (step === 3 && draft.wantsInsurance) {
    if (draft.insurance === "none") errors.insurance = "planErrorSelect";
    if (childCount(draft) > 0 && !draft.minors) errors.minors = "minorsError";
  }
  if (step === 4 && !draft.consent) errors.consent = "privacyError";
  return errors;
}

export function bookingId() {
  const suffix = Array.from(crypto.getRandomValues(new Uint32Array(2)),
    (value) => value.toString(36).padStart(7, "0")).join("");
  return `o-${suffix}`;
}
