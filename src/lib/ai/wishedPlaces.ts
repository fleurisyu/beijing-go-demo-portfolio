import { itineraryPlaceNames, itineraryPlaces } from "./catalog";

function searchableName(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function wishedPlaceIds(wish: string | undefined): string[] {
  if (!wish) return [];
  const text = " " + searchableName(wish) + " ";
  return itineraryPlaces.filter((poi) => poi.status === "online")
    .map((place) => {
      const matches = itineraryPlaceNames(place).map((value) => {
        const name = searchableName(value);
        return /\p{Script=Han}/u.test(name) ? text.indexOf(name) : text.indexOf(" " + name + " ");
      }).filter((index) => index >= 0);
      return { id: place.poi_id, position: Math.min(...matches) };
    })
    .filter(({ position }) => Number.isFinite(position))
    .sort((first, second) => first.position - second.position)
    .map(({ id }) => id);
}
