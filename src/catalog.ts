import type { Food } from "./nutrition";
export type Brand = [name: string, pack: number, index: number, count: number];
type Common = [
  number,
  string,
  number,
  number | null,
  number | null,
  number | null,
  [string, number][],
];
type Product = [
  number,
  string,
  number,
  number | null,
  number | null,
  number | null,
  "ml" | "g",
  number | null,
  string,
];
const path = "./food-v1/";
async function read(file: string) {
  const response = await fetch(path + file);
  if (!response.ok) throw Error("Catalog unavailable");
  return response;
}
let common: Promise<Food[]> | undefined;
let brands: Promise<Brand[]> | undefined;
export function loadCommon() {
  return (common ??= read("common.json")
    .then((r) => r.json())
    .then((rows: Common[]) =>
      rows.map<Food>(([id, name, kcal, protein, carbs, fat, portions]) => ({
        id: "usda-" + id,
        name,
        brand: "",
        kcal,
        protein,
        carbs,
        fat,
        source: "USDA",
        basis: "g",
        per: 100,
        portions,
      })),
    )
    .catch((e) => {
      common = undefined;
      throw e;
    }));
}
export function loadBrands() {
  return (brands ??= read("brands.json")
    .then((r) => r.json() as Promise<Brand[]>)
    .catch((e) => {
      brands = undefined;
      throw e;
    }));
}
export async function products([brand, bucket, index]: Brand): Promise<Food[]> {
  const r = await read("packages/" + bucket + ".gz");
  const bytes = new Uint8Array(await r.arrayBuffer());
  // Some hosts decompress files in transit.
  const body =
    bytes[0] === 31 && bytes[1] === 139
      ? new Response(
          new Blob([bytes])
            .stream()
            .pipeThrough(new DecompressionStream("gzip")),
        )
      : new Response(bytes);
  const list: Product[][] = await body.json();
  return list[index].map(
    ([id, name, kcal, protein, carbs, fat, basis, size, label]) => ({
      id: "usda-" + id,
      name,
      brand,
      kcal,
      protein,
      carbs,
      fat,
      basis,
      source: "USDA",
      per: 100,
      portions: size ? [[label ? "Serving · " + label : "Serving", size]] : [],
    }),
  );
}
const words = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const cache = new WeakMap<object, string>();
export function search<T extends Food | Brand>(list: T[], query: string) {
  const q = words(query);
  if (!q) return list;
  const tokens = q.split(" ");
  const ranked: { item: T; score: number }[] = [];
  for (const item of list) {
    let text = cache.get(item);
    if (!text) {
      text = words(
        Array.isArray(item) ? item[0] : item.name + " " + item.brand,
      );
      cache.set(item, text);
    }
    if (!tokens.every((t) => text!.includes(t))) continue;
    const score =
      (text === q
        ? 500
        : text.startsWith(q)
          ? 250
          : text.includes(q)
            ? 100
            : 0) +
      tokens.reduce(
        (a, t) => a + Number((" " + text).includes(" " + t)) * 65,
        0,
      ) -
      text.length;
    ranked.push({ item, score });
  }
  return ranked.sort((a, b) => b.score - a.score).map((x) => x.item);
}
