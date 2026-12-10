import { pois } from "../../mocks/pois";
import type { POI } from "../../types";

export const itineraryPlaces: POI[] = [
  ...pois,
  {
    poi_id: "p-13",
    category: "attraction",
    name_en: "Ditan Park",
    name_cn: "地坛公园",
    pinyin: "Dìtán Gōngyuán",
    location: { lat: 39.952954, lng: 116.409049, region: "Dongcheng", metro: "Lama Temple" },
    tags: ["History", "Nature"],
    price_level: "¥",
    images: [],
    status: "online",
  },
  {
    poi_id: "p-14", category: "attraction", name_en: "Communication University of China",
    name_cn: "中国传媒大学", pinyin: "Zhōngguó Chuánméi Dàxué",
    // Beijing campus, WGS84. https://www.wikidata.org/wiki/Q1765168
    location: { lng: 116.550162, lat: 39.909106, region: "Chaoyang", metro: "Communication Univ. of China" },
    tags: ["Art"], price_level: "¥", images: [], status: "online",
  },
];

const placeAliases: Record<string, readonly string[]> = {
  "p-13": ["地坛", "Ditan", "Temple of Earth"],
  "p-14": ["中传", "CUC", "中國傳媒大學", "北京广播学院"],
};

export function itineraryPlaceNames(place: POI): string[] {
  return [place.name_cn, place.name_en, place.pinyin, ...(placeAliases[place.poi_id] ?? [])];
}
