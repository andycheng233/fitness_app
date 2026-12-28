import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Star,
  Search,
  Plus,
  BookOpen,
} from "lucide-react";
import {
  loadBrands,
  loadCommon,
  products,
  search,
  type Brand,
} from "./catalog";
import {
  measures,
  nutrients,
  value,
  type Food,
  type Nutrition,
  type Portion,
  type SavedFood,
  type Values,
} from "./nutrition";
import { fmt } from "./stats";
export const macroLabels = { protein: "Protein", carbs: "Carbs", fat: "Fat" };
export function NutritionLine({ v }: { v: Values }) {
  return (
    <div className="nutritionLine">
      <strong>{fmt(v.kcal)} kcal</strong>
      {nutrients.map((k) => (
        <small key={k}>
          {macroLabels[k]} {v[k] === null ? "—" : fmt(v[k]) + " g"}
        </small>
      ))}
    </div>
  );
}
export function Back({ on, label }: { on: () => void; label: string }) {
  return (
    <button type="button" className="link" onClick={on}>
      <ArrowLeft size={16} />
      {label}
    </button>
  );
}
export function NumberField({
  label,
  v,
  set,
  max = 100000,
  min = 0,
  required = false,
  step = "any",
  placeholder = "",
}: {
  label: string;
  v: string;
  set: (s: string) => void;
  max?: number;
  min?: number;
  required?: boolean;
  step?: string;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        inputMode="decimal"
        value={v}
        placeholder={placeholder}
        required={required}
        min={min}
        max={max}
        step={step}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Favorite({
  selected,
  on,
  name,
}: {
  selected: boolean;
  on: () => void;
  name: string;
}) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={"Favorite " + name}
      aria-pressed={selected}
      onClick={on}
    >
      <Star
        size={18}
        fill={selected ? "var(--lime)" : "none"}
        color={selected ? "var(--lime)" : "var(--dim)"}
      />
    </button>
  );
}
export function Finder({
  n,
  choose,
  favorite,
  create,
  quick,
  recipe,
  manage,
  ingredient,
}: {
  n: Nutrition;
  choose: (food: Food) => void;
  favorite: (f: Food) => void;
  create: () => void;
  quick: () => void;
  recipe: () => void;
  manage: (s: SavedFood) => void;
  ingredient: boolean;
}) {
  const [tab, pick] = useState("Search"),
    [q, type] = useState(""),
    [term, debounce] = useState("");
  const [common, set] = useState<Food[]>([]),
    [brands, index] = useState<Brand[]>([]),
    [brand, select] = useState<Brand>(),
    [pack, load] = useState<Food[]>([]);
  const [error, fail] = useState(false),
    [attempt, retry] = useState(0),
    [limit, more] = useState(25);
  const pantry = useMemo(() => Object.values(n.saved), [n.saved]);
  const recent = useMemo(() => {
    const foods = new Map<string, Food>();
    for (const e of Object.values(n.entries).sort((a, b) => b.time - a.time))
      if (!foods.has(e.food.id))
        foods.set(e.food.id, n.saved[e.food.id]?.food ?? e.food);
    return [...foods.values()];
  }, [n.entries, n.saved]);
  useEffect(() => {
    let live = true;
    fail(false);
    if (tab === "Search")
      loadCommon()
        .then((x) => {
          if (live) set(x);
        })
        .catch(() => {
          if (live) fail(true);
        });
    if (tab === "Brands") {
      if (brand)
        products(brand)
          .then((x) => {
            if (live) load(x);
          })
          .catch(() => {
            if (live) fail(true);
          });
      else
        loadBrands()
          .then((x) => {
            if (live) index(x);
          })
          .catch(() => {
            if (live) fail(true);
          });
    }
    return () => {
      live = false;
    };
  }, [tab, brand, attempt]);
  useEffect(() => {
    const t = setTimeout(() => {
      debounce(q.trim());
      more(25);
    }, 180);
    return () => clearTimeout(t);
  }, [q]);
  function reset(v: string, b?: Brand) {
    pick(v);
    select(b);
    load([]);
    type("");
    debounce("");
    more(25);
  }
  const brandList = tab === "Brands" && !brand;
  const matches = useMemo(() => {
    if (brandList) return term ? search(brands, term) : [];
    const list =
      tab === "Brands"
        ? pack
        : tab === "Recent"
          ? recent
          : tab === "Search"
            ? term
              ? common
              : recent
            : pantry
                .filter((s) =>
                  tab === "Favorites"
                    ? s.favorite
                    : tab === "Recipes"
                      ? s.recipe
                      : s.food.source === "Custom",
                )
                .map((s) => s.food);
    return search(list, term);
  }, [brandList, term, brands, tab, common, pack, recent, pantry]);
  return (
    <>
      <div className="foodTabs">
        {["Search", "Brands", "Recent", "Favorites", "My foods", "Recipes"].map(
          (v) => (
            <button key={v} aria-pressed={tab === v} onClick={() => reset(v)}>
              {v}
            </button>
          ),
        )}
      </div>
      {brand && (
        <>
          <Back on={() => reset("Brands")} label="All brands" />
          <h3>{brand[0]}</h3>
        </>
      )}
      <label className="search">
        <Search size={18} />
        <input
          type="search"
          autoComplete="off"
          aria-label="Find food"
          placeholder={
            brandList
              ? "Enter a brand, e.g. Chobani"
              : brand
                ? "Search this brand"
                : tab === "Search"
                  ? "Search USDA foods"
                  : "Search " + tab.toLowerCase()
          }
          value={q}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {tab === "Search" && (
        <small>USDA common foods · Use Brands for packaged items.</small>
      )}
      {brandList && (
        <small>
          Pick a brand, then search its products. New brand lists need a
          connection the first time.
        </small>
      )}
      <div className="foodRow tools">
        {!ingredient && (
          <button className="link" onClick={quick}>
            <Plus size={16} />
            Quick calories
          </button>
        )}
        <button className="link" onClick={create}>
          <Plus size={16} />
          Custom food
        </button>
        {!ingredient && (
          <button className="link" onClick={recipe}>
            <BookOpen size={16} />
            New recipe
          </button>
        )}
      </div>
      {tab === "Search" && !term && <h3>Recent foods</h3>}
      {error ? (
        <div role="status">
          <p>
            Couldn’t load that list. Recent foods, favorites and manual entries
            still work offline.
          </p>
          <button className="secondary" onClick={() => retry((x) => x + 1)}>
            Try again
          </button>
        </div>
      ) : !matches.length && (!brandList || term) ? (
        <small>
          {tab === "Brands" && brand && !pack.length
            ? "Loading products…"
            : term
              ? "No matches here. Try a shorter search or enter the label."
              : "No foods yet. Search or create your first food."}
        </small>
      ) : null}
      {matches.slice(0, limit).map((item) => {
        if (Array.isArray(item))
          return (
            <button
              className="foodList"
              key={item[0]}
              onClick={() => {
                reset("Brands", item);
                window.scrollTo(0, 0);
              }}
            >
              <span>
                {item[0]}
                <small>{item[3]} products</small>
              </span>
              <ChevronRight size={18} />
            </button>
          );
        const saved = n.saved[item.id];
        return (
          <div key={item.id} className="foodRow foodResult">
            <button className="foodList" onClick={() => choose(item)}>
              <span>
                {item.name}
                <small>
                  {item.brand && item.brand + " · "}
                  {fmt(item.kcal)} kcal / {item.per} {item.basis}
                  {item.brand && item.portions.length > 0
                    ? " · " +
                      item.portions[0][1] +
                      " " +
                      item.basis +
                      " per serving"
                    : ""}
                </small>
              </span>
            </button>
            {!ingredient &&
              saved &&
              (saved.recipe || item.source === "Custom") && (
                <button className="link" onClick={() => manage(saved)}>
                  Edit
                </button>
              )}
            <Favorite
              name={item.name}
              selected={!!saved?.favorite}
              on={() => favorite(item)}
            />
          </div>
        );
      })}
      {matches.length > limit && (
        <button className="secondary wide" onClick={() => more(limit + 25)}>
          More results
        </button>
      )}
      <small className="attribution">
        Data from{" "}
        <a
          href="https://fdc.nal.usda.gov/download-datasets/"
          target="_blank"
          rel="noreferrer"
        >
          USDA FoodData Central
        </a>
        . Check the label for the exact product and preparation.
      </small>
    </>
  );
}
export function PortionForm({
  initial,
  submit,
  label,
  children,
}: {
  initial: Portion;
  submit: (p: Portion) => void;
  label: string;
  children?: React.ReactNode;
}) {
  const { food } = initial;
  const [amount, set] = useState(String(initial.amount)),
    [measure, pick] = useState(initial.measure);
  const p = { amount: +amount, measure, food };
  const options = measures(food);
  const v = value(p);
  return (
    <form
      className="panel foodCard"
      onSubmit={(e) => {
        e.preventDefault();
        if (+amount > 0) submit(p);
      }}
    >
      <small>
        {food.brand || food.source} · {fmt(food.kcal)} kcal per {food.per}{" "}
        {food.basis}
      </small>
      <NumberField label="Quantity" min={0.001} required v={amount} set={set} />
      <label>
        Portion unit
        <select
          aria-label="Portion unit"
          value={measure}
          onChange={(e) => {
            const m = e.target.value;
            pick(m);
            set(m === food.basis ? String(food.per) : "1");
          }}
        >
          {options.map(([k, f]) => (
            <option key={k} value={k}>
              {k}
              {f !== 1 ? " (" + fmt(f) + " " + food.basis + ")" : ""}
            </option>
          ))}
        </select>
      </label>
      <NutritionLine v={v} />
      {nutrients.some((k) => v[k] === null) && (
        <small>— means this value is unknown.</small>
      )}
      {children}
      <button className="primary wide">{label}</button>
    </form>
  );
}
export function FoodLabel({
  initial,
  quick,
  save,
}: {
  initial?: Food;
  quick: boolean;
  save: (f: Food) => void;
}) {
  const [name, set] = useState(initial?.name ?? ""),
    [brand, company] = useState(initial?.brand ?? "");
  const [basis, pick] = useState<Food["basis"]>(initial?.basis ?? "serving");
  const [per, size] = useState(String(initial?.per ?? 1)),
    [serving, convert] = useState(String(initial?.portions[0]?.[1] ?? ""));
  const [values, change] = useState({
    kcal: String(initial?.kcal ?? ""),
    protein: String(initial?.protein ?? ""),
    carbs: String(initial?.carbs ?? ""),
    fat: String(initial?.fat ?? ""),
  });
  const number = (v: string) => (v === "" ? null : +v);
  return (
    <form
      className="panel foodCard"
      onSubmit={(e) => {
        e.preventDefault();
        if (!quick && !name.trim()) return;
        save({
          id: initial?.id ?? crypto.randomUUID(),
          name: name.trim() || "Quick calories",
          brand: brand.trim(),
          source: quick ? "Quick" : "Custom",
          basis,
          per: +per,
          portions:
            basis !== "serving" && serving ? [["Serving", +serving]] : [],
          kcal: +values.kcal,
          protein: number(values.protein),
          carbs: number(values.carbs),
          fat: number(values.fat),
        });
      }}
    >
      <label>
        Food name
        <input
          maxLength={120}
          value={name}
          placeholder={quick ? "Optional" : "e.g. Homemade granola"}
          required={!quick}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {!quick && (
        <>
          <label>
            Brand (optional)
            <input
              maxLength={80}
              value={brand}
              onChange={(e) => company(e.target.value)}
            />
          </label>
          <div className="foodFields">
            <NumberField
              label="Label amount"
              min={0.001}
              required
              v={per}
              set={size}
            />
            <label>
              Label unit
              <select
                aria-label="Label unit"
                value={basis}
                onChange={(e) => {
                  const v = e.target.value as Food["basis"];
                  pick(v);
                  size(v === "serving" ? "1" : "100");
                  convert("");
                }}
              >
                <option value="serving">Serving</option>
                <option value="g">Grams</option>
                <option value="ml">Milliliters</option>
              </select>
            </label>
          </div>
          {basis !== "serving" && (
            <NumberField
              label={"One serving (" + basis + ")"}
              placeholder="Optional"
              min={0.001}
              v={serving}
              set={convert}
            />
          )}
        </>
      )}
      <h3>
        Per {per} {basis}
      </h3>
      <div className="foodFields">
        {(["kcal", ...nutrients] as const).map((k) => (
          <NumberField
            key={k}
            label={k === "kcal" ? "Calories (kcal)" : macroLabels[k] + " (g)"}
            v={values[k]}
            set={(v) => change({ ...values, [k]: v })}
            required={k === "kcal"}
            placeholder={k === "kcal" ? "Required" : "Optional"}
          />
        ))}
      </div>
      <small>
        Leave unknown macros blank. Use 0 only if the label says zero.
      </small>
      <button className="primary wide">
        {initial
          ? "Update food"
          : quick
            ? "Log calories"
            : "Save & choose portion"}
      </button>
    </form>
  );
}
