export type Role = "visitor" | "guide";
export type Gender = "male" | "female" | "prefer_not_to_say";
export type Specialty = "History" | "Hutong" | "Food" | "Art" | "Nature" | "Nightlife";
export type OrderStatus = "pending" | "confirmed" | "completed" | "cancelled";

export interface Guide {
  guide_id: string;
  real_name: string;
  nickname: string;
  avatar?: string;
  gender: Gender;
  birth_date: string;
  university: string;
  major: string;
  grade: string;
  languages: { code: string; level: string; certificate_url?: string }[];
  specialties: string[];
  service_regions: string[];
  service_items?: string[];
  price_per_hour?: number;
  price_per_day?: number;
  intro: string;
  availability: string[];
  audit_status: "approved" | "disabled";
  rating?: number;
  review_count?: number;
  created_at: string;
}

export interface TourRoute {
  tour_id: string;
  title_en: string;
  title_cn: string;
  cover: string;
  theme: string;
  duration: "half_day" | "one_day" | "multi_day";
  group_size?: string;
  budget_range?: string;
  walking_level?: string;
  itinerary: {
    order: number;
    time_slot: string;
    poi_id: string;
    duration_min: number;
    transport: string;
    note: string;
  }[];
  alternatives?: string;
  status: "draft" | "online" | "offline";
}

export interface Order {
  order_id: string;
  guest_id: string;
  guide_id: string;
  tour_id?: string;
  poi_ids?: string[];
  service_date: string;
  time_slot: string;
  service_duration: string;
  adults_count: number;
  children_count?: number;
  children_ages?: number[];
  guest_contact: string;
  amount_guide: number;
  amount_insurance?: number;
  total_amount: number;
  status: OrderStatus;
  cancel_reason?: string;
  cancel_request?: {
    request_id: string;
    requested_by: "visitor" | "guide";
    reason: string;
    requested_at: string;
  };
  forced_cancellation?: {
    cancelled_by: "visitor" | "guide";
    deposit_deducted: number;
  };
  created_at: string;
  updated_at: string;
  paymentMethod: "demo_card" | "meetup";
  docMasked: string;
  insurancePlan: "none" | "basic" | "plus";
}

export interface TravelerDoc {
  idType: "passport";
  idNumberMasked: string;
  photoName: string;
  photoPreview?: string;
  consent: boolean;
}

export interface Review {
  review_id: string;
  order_id: string;
  from_role: "guest";
  to_id: string;
  rating: number;
  tags: string[];
  comment: string;
  created_at: string;
}

export interface AiPlanInput {
  interests: Specialty[];
  days: 1 | 2 | 3;
  pace: "relaxed" | "balanced" | "packed";
  budget: "low" | "medium" | "high";
  group: "solo" | "couple" | "family" | "friends";
}

export interface AiPlanItem {
  poiId: string;
  name: string;
  start: string;
  durationMin: number;
  activity?: string;
  transport: string;
  destination?: Destination;
}

export interface Destination {
  id: string;
  name: string;
  address: string;
  kind: "education" | "culture" | "dining" | "park" | "place";
  lng: number;
  lat: number;
  amap?: [number, number];
}

export interface AiPlanDay {
  label: string;
  items: AiPlanItem[];
}

export interface AiPlan {
  plan_id: string;
  input: AiPlanInput;
  days: AiPlanDay[];
  rationale: string;
  variant: number;
  created_at: string;
  title?: string;
}

export type DestinationSpread = "once" | "split";

export interface POI {
  poi_id: string;
  category: "attraction" | "restaurant" | "souvenir";
  name_en: string;
  name_cn: string;
  pinyin: string;
  images: string[];
  location: { lat: number; lng: number; region: string; metro: string };
  price_level: "¥" | "¥¥" | "¥¥¥";
  tags: Specialty[];
  status: "online";
}
