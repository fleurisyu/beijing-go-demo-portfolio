import type { Locale } from "@/lib/language";

type GuideText = { name: string; steps: string[] };
type BookingGuide = { id: string; copy: Record<Locale, GuideText> };

export const bookingGuides: BookingGuide[] = [
  {
    id: "forbidden-city",
    copy: {
      en: { name: "Forbidden City", steps: [
        "Check the Palace Museum’s latest opening notice. It usually closes on Mondays except during designated holidays.",
        "Use the Palace Museum’s official ticketing channel in advance. Enter each traveler’s details as they appear on the document used for the reservation.",
        "Bring the original passport used for booking. Arrive at the Meridian Gate with enough time for document and security checks.",
      ] },
      zh: { name: "故宫博物院", steps: [
        "先查故宫博物院最新开放公告。除指定节假日等情况，通常周一闭馆。",
        "提前通过故宫官方渠道预约，按所用证件填写每位参观者的资料。",
        "携带预约时使用的护照原件，到午门入场，预留核验证件和安检时间。",
      ] },
    },
  },
  {
    id: "national-museum",
    copy: {
      en: { name: "National Museum of China", steps: [
        "Check the museum’s current opening notice and available dates. Monday closures can change for holidays and special events.",
        "Use the museum’s official reservation channel. Select an entry slot with the document you will carry, and keep the confirmation.",
        "Check the current entrance instructions, then bring the original document and confirmation for verification and security checks.",
      ] },
      zh: { name: "中国国家博物馆", steps: [
        "先查国家博物馆开放公告和可选日期。周一闭馆安排可能因节假日或特别活动调整。",
        "通过国家博物馆官方渠道，用计划携带的证件选择入馆时段，并保留预约凭证。",
        "核对当天入口指引，携带预约凭证及证件原件，按指引完成核验和安检。",
      ] },
    },
  },
  {
    id: "mutianyu",
    copy: {
      en: { name: "Mutianyu Great Wall", steps: [
        "Check the scenic area’s opening notice, weather and shuttle hours for your planned date.",
        "Use the scenic area’s official booking channel. Check whether admission, shuttle and cable car require separate tickets.",
        "Bring the original passport used for booking. Follow posted checkpoint instructions and allow extra time at the entrance.",
      ] },
      zh: { name: "慕田峪长城", steps: [
        "先查计划出行日的景区开放公告、天气和接驳车运营时间。",
        "通过景区官方渠道预约，核对门票、摆渡车和缆车是否需要分别购票。",
        "携带预约时使用的护照原件，按现场检票和安检指引通行，并预留入场时间。",
      ] },
    },
  },
];
