import type { POI } from "@/types";

type PlaceSeed = Omit<POI, "images" | "status">;

const placeSeeds: PlaceSeed[] = [
  { poi_id: "p-01", category: "attraction", name_en: "Forbidden City", name_cn: "故宫", pinyin: "Gùgōng", location: { lat: 39.916, lng: 116.397, region: "Dongcheng", metro: "Tian’anmen East" }, tags: ["History", "Art"], price_level: "¥¥" },
  { poi_id: "p-02", category: "attraction", name_en: "Temple of Heaven", name_cn: "天坛", pinyin: "Tiāntán", location: { lat: 39.882, lng: 116.407, region: "Dongcheng", metro: "Tiantandongmen" }, tags: ["History", "Nature"], price_level: "¥¥" },
  { poi_id: "p-03", category: "attraction", name_en: "Summer Palace", name_cn: "颐和园", pinyin: "Yíhéyuán", location: { lat: 39.999, lng: 116.275, region: "Haidian", metro: "Beigongmen" }, tags: ["Nature", "History"], price_level: "¥¥" },
  { poi_id: "p-04", category: "attraction", name_en: "Jingshan Park", name_cn: "景山公园", pinyin: "Jǐngshān Gōngyuán", location: { lat: 39.925, lng: 116.397, region: "Xicheng", metro: "Nanluoguxiang" }, tags: ["Nature", "History"], price_level: "¥" },
  { poi_id: "p-05", category: "attraction", name_en: "Shichahai", name_cn: "什刹海", pinyin: "Shíchàhǎi", location: { lat: 39.945, lng: 116.389, region: "Xicheng", metro: "Shichahai" }, tags: ["Hutong", "Nightlife", "Nature"], price_level: "¥" },
  { poi_id: "p-06", category: "attraction", name_en: "Olympic Park", name_cn: "奥林匹克公园", pinyin: "Àolínpǐkè Gōngyuán", location: { lat: 40.003, lng: 116.393, region: "Chaoyang", metro: "Olympic Green" }, tags: ["Nature", "Nightlife"], price_level: "¥" },
  { poi_id: "p-07", category: "restaurant", name_en: "Huguosi Snacks", name_cn: "护国寺小吃", pinyin: "Hùguósì Xiǎochī", location: { lat: 39.936, lng: 116.375, region: "Xicheng", metro: "Ping’anli" }, tags: ["Food", "Hutong"], price_level: "¥" },
  { poi_id: "p-08", category: "restaurant", name_en: "Niujie Snack Street", name_cn: "牛街小吃街", pinyin: "Niújiē Xiǎochī Jiē", location: { lat: 39.887, lng: 116.363, region: "Xicheng", metro: "Niujie" }, tags: ["Food"], price_level: "¥" },
  { poi_id: "p-09", category: "restaurant", name_en: "Guijie Food Street", name_cn: "簋街", pinyin: "Guǐjiē", location: { lat: 39.941, lng: 116.425, region: "Dongcheng", metro: "Beixinqiao" }, tags: ["Food", "Nightlife", "Hutong"], price_level: "¥¥¥" },
  { poi_id: "p-10", category: "souvenir", name_en: "798 Art District", name_cn: "798 艺术区", pinyin: "Qījiǔbā Yìshùqū", location: { lat: 39.984, lng: 116.493, region: "Chaoyang", metro: "Gaojiayuan" }, tags: ["Art"], price_level: "¥¥" },
  { poi_id: "p-11", category: "souvenir", name_en: "Panjiayuan Market", name_cn: "潘家园旧货市场", pinyin: "Pānjiāyuán Jiùhuò Shìchǎng", location: { lat: 39.878, lng: 116.451, region: "Chaoyang", metro: "Panjiayuan" }, tags: ["Art", "History"], price_level: "¥¥" },
  { poi_id: "p-12", category: "souvenir", name_en: "Liulichang Cultural Street", name_cn: "琉璃厂文化街", pinyin: "Liúlíchǎng Wénhuà Jiē", location: { lat: 39.895, lng: 116.386, region: "Xicheng", metro: "Hepingmen" }, tags: ["Art", "Hutong", "History"], price_level: "¥¥" },
];

export const pois: POI[] = placeSeeds.map((poi): POI => ({
  ...poi,
  images: ["/images/tour.svg"],
  status: "online",
}));
