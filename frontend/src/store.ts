import { purchase } from "./purchase";
import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { get, set, del } from "idb-keyval";
import {
  recipes,
  key,
  date,
  category,
  requirements,
  week,
  type Recipe,
} from "./domain";
export const info = ref("");
let timer: any;
export function notify(msg: string) {
  info.value = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (info.value = ""), 4200);
}
export async function api(route: string, body?: any) {
  const res = await fetch("/api/v1/" + route, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Object.assign(new Error(await res.text()), { status: res.status });
  return res.json();
}
type Change = { kind: string; key: string; value: any; v?: number };
export function change(kind: string, key: string, value: any): Change {
  return { kind, key, value };
}
export const useHome = defineStore("home", () => {
  const snap = ref<any>(),
    queue = ref<any[]>([]),
    ready = ref(false),
    offline = ref(!navigator.onLine),
    conflict = ref(""),
    syncing = ref(false);
  let stream: EventSource | undefined,
    again = false;
  const rows = computed(() => {
    const data: any = Object.create(null);
    for (const r of [
      ...(snap.value?.rows || []),
      ...queue.value.flatMap((x) =>
        x.changes.map((c) => ({ ...c, v: c.v + 1 })),
      ),
    ])
      data[r.kind + "/" + r.key] = r;
    return data;
  });
  const table = (kind: string) =>
    computed<any>(() =>
      Object.fromEntries(
        Object.values<any>(rows.value)
          .filter((x) => x.kind === kind && x.value != null)
          .map((x) => [x.key, x.value]),
      ),
    );
  const stock = table("inventory"),
    extra = table("ingredient_aliases"),
    star = table("favorites"),
    history = table("cooking_history"),
    manual = table("shopping_items"),
    entries = table("meal_entries"),
    settings = table("settings"),
    custom = table("recipes");
  const all = computed<Recipe[]>(() => [
    ...recipes,
    ...Object.values<Recipe>(custom.value),
  ]);
  const find = (id: string) => all.value.find((r) => r.id === id);
  const resolve = (name: string) => key(name, extra.value);
  const prefs = computed(() => settings.value.preferences || {});
  const user = computed(() => snap.value?.members[snap.value.uid]);
  function need(days: string[]) {
    return requirements(
      days.flatMap((d) => {
        const e = entries.value[d],
          recipe = find(e?.id);
        return recipe ? [{ recipe, portions: e.portions }] : [];
      }),
      resolve,
    );
  }
  const shopping = computed(() => {
    const needed = need(settings.value.basket?.days || []);
    const keys = new Set([
      ...Object.keys(manual.value),
      ...Object.keys(stock.value).filter((k) => stock.value[k].status === 2),
      ...needed.keys(),
    ]);
    return [...keys].flatMap((k) => {
      const item = stock.value[k],
        m = manual.value[k],
        ings = needed.get(k);
      const auto =
        !item ||
        item.status === 2 ||
        !!(ings && settings.value.basket?.include?.includes(k) && !m?.done);
      if (!m && !auto) return [];
      const amounts = [...(auto && ings ? ings : []), ...(m?.parts || [])];
      const suggested = purchase(k, amounts);
      const override = settings.value["buy:" + k];
      const manualOnly =
        m?.source === "Manuell" && m.parts?.length && !(auto && ings);
      const label = manualOnly ? suggested.exact : suggested.label;
      return [
        {
          k,
          name: item?.name || m?.name || ings?.[0]?.name || k,
          cat: item?.cat || category(k),
          done: !!m?.done,
          qty: m?.done ? m.label : override?.amount || label,
          suggested: label,
          exact: manualOnly ? "" : suggested.exact,
          note: override?.note || "",
          source: [
            auto && ings ? "Wochenplan" : "",
            item?.status === 2 ? "Leer" : "",
            m?.source || "",
          ]
            .filter(Boolean)
            .join(" · "),
        },
      ];
    });
  });
  function persist() {
    return set(
      "home",
      JSON.parse(JSON.stringify({ snap: snap.value, queue: queue.value })),
    );
  }
  function listen() {
    if (!snap.value || stream) return;
    stream = new EventSource("/api/v1/events");
    stream.onmessage = (e) => {
      if (+e.data !== snap.value?.rev) sync();
    };
    stream.onerror = () => {
      offline.value = true;
    };
    stream.onopen = () => {
      offline.value = false;
      sync();
    };
  }
  async function sync() {
    if (syncing.value) {
      again = true;
      return;
    }
    syncing.value = true;
    try {
      if (!navigator.onLine) {
        offline.value = true;
        return;
      }
      const current = await api("household");
      if (
        (snap.value && snap.value.uid !== current.uid) ||
        queue.value.some((a) => a.hid !== current.hid)
      ) {
        queue.value = [];
        conflict.value = "";
        stream?.close();
        stream = undefined;
      }
      snap.value = current;
      offline.value = false;
      listen();
      while (queue.value.length && !conflict.value) {
        const a = queue.value[0];
        try {
          await api(a.changes[0].kind, a);
        } catch (e: any) {
          if (e.status === 409) {
            conflict.value = e.message;
            snap.value = await api("household");
            break;
          }
          throw e;
        }
        const fresh = await api("household");
        queue.value.shift();
        snap.value = fresh;
      }
      await persist();
    } catch (e: any) {
      if (e.status === 403) {
        stream?.close();
        stream = undefined;
        snap.value = null;
        if (!queue.value.length) await del("home");
      } else if (!e.status) offline.value = true;
      else notify(e.message);
    } finally {
      ready.value = true;
      syncing.value = false;
      if (again) {
        again = false;
        void sync();
      }
    }
  }
  async function init() {
    const cached = await get("home");
    if (cached) {
      snap.value = cached.snap;
      queue.value = cached.queue;
    }
    window.addEventListener("online", sync);
    window.addEventListener("offline", () => (offline.value = true));
    setInterval(() => {
      if (
        !document.hidden &&
        snap.value &&
        (queue.value.length || offline.value)
      )
        sync();
    }, 10000);
    await sync();
  }
  async function commit(...changes: Change[]) {
    if (!changes.length) return;
    if (
      changes.some(
        (x) =>
          !x.key ||
          ["__proto__", "constructor", "prototype"].includes(x.key) ||
          new TextEncoder().encode(x.key).length >= 300,
      )
    )
      return notify("Bitte kürzere oder andere Bezeichnung wählen.");
    const unique = [
      ...new Map(changes.map((c) => [c.kind + "/" + c.key, c])).values(),
    ];
    const batch = unique.map((c) => ({
      ...c,
      v: rows.value[c.kind + "/" + c.key]?.v || 0,
    }));
    // Project the pending version into the local view, but send the previous version to the server.
    queue.value.push(
      JSON.parse(
        JSON.stringify({
          hid: snap.value.hid,
          op: crypto.randomUUID(),
          changes: batch,
        }),
      ),
    );
    await persist();
    await sync();
  }
  function settle(mine: boolean) {
    const first = queue.value[0];
    if (!mine) queue.value.shift();
    const versions = new Map<string, number>(
      snap.value.rows.map((r) => [r.kind + "/" + r.key, r.v]),
    );
    const affected = new Set(
      first.changes
        .filter((c) => c.key === conflict.value)
        .map((c) => c.kind + "/" + c.key),
    );
    for (const op of queue.value)
      for (const c of op.changes) {
        const k = c.kind + "/" + c.key;
        if (!affected.has(k)) continue;
        c.v = versions.get(k) || 0;
        versions.set(k, c.v + 1);
      }
    conflict.value = "";
    persist();
    sync();
  }
  async function logout() {
    if (queue.value.length || offline.value)
      return notify("Bitte zuerst synchronisieren.");
    await api("auth/logout", {});
    stream?.close();
    await del("home");
    sessionStorage.removeItem("pantrioShopping");
    location.href = "/";
  }
  function inventory(name: string, status: number, detail: any = {}) {
    const k = resolve(name);
    const arr = [
      change("inventory", k, {
        name,
        cat: category(k),
        place: "Vorratsschrank",
        ...stock.value[k],
        ...detail,
        status,
      }),
    ];
    if (status !== 0 && manual.value[k]?.done)
      arr.push(change("shopping_items", k, null));
    return arr;
  }
  function add(name: string, parts: any[] = [], source = "Manuell") {
    const k = resolve(name),
      m = manual.value[k];
    return change("shopping_items", k, {
      name,
      source,
      parts: [...(m && !m.done ? m.parts || [] : []), ...parts],
    });
  }
  function check(row: any) {
    const k = row.k,
      m = manual.value[k];
    if (row.done)
      return commit(
        change("shopping_items", k, m.old || null),
        change("inventory", k, m.stock || null),
        ...(m.included && settings.value.basket?.days?.[0] === m.included
          ? [
              change("settings", "basket", {
                ...settings.value.basket,
                include: [
                  ...new Set([...(settings.value.basket.include || []), k]),
                ],
              }),
            ]
          : []),
        ...(m.override ? [change("settings", "buy:" + k, m.override)] : []),
      );
    const basket = settings.value.basket;
    const bought = basket?.include?.includes(k)
      ? [
          change("settings", "basket", {
            ...basket,
            include: basket.include.filter((x) => x !== k),
          }),
        ]
      : [];
    return commit(
      ...inventory(row.name, 0, { reminder: "", expires: "" }),
      ...bought,
      ...(settings.value["buy:" + k]
        ? [change("settings", "buy:" + k, null)]
        : []),
      change("shopping_items", k, {
        name: row.name,
        done: true,
        label: row.qty,
        included: bought.length ? basket.days[0] : undefined,
        override: settings.value["buy:" + k],
        stock: stock.value[k],
        old: m,
        source: "Gekauft",
      }),
    );
  }
  async function demo() {
    const days = week(),
      ids = ["r0", "r1", "r2", "r3", "r4", "r5", "r6"];
    const i = days.indexOf(date());
    ids[i] = ids[0];
    ids[0] = "r" + i;
    await commit(
      ...[
        "Penne",
        "Tomaten",
        "Zwiebeln",
        "Olivenöl",
        "Hartkäse",
        "Basilikum",
        "Knoblauch",
        "Reis",
        "Eier",
        "Paprika",
        "Gurken",
        "Brot",
        "Salat",
        "Butter",
        "Sahne",
        "Milch",
        "Spülmittel",
        "Toilettenpapier",
      ].flatMap((n, i) =>
        inventory(n, i === 17 ? 2 : i >= 14 ? 1 : 0, {
          place: [1, 4, 8, 11, 12, 13, 14, 15].includes(i)
            ? "Kühlschrank"
            : i > 15
              ? "Bad"
              : "Vorratsschrank",
        }),
      ),
      ...days.map((d, i) =>
        change("meal_entries", d, { id: ids[i], portions: 2 }),
      ),
      add("Äpfel"),
      change("favorites", "r0", { yes: true }),
    );
  }
  return {
    snap,
    queue,
    ready,
    offline,
    conflict,
    syncing,
    stock,
    star,
    history,
    manual,
    entries,
    settings,
    custom,
    all,
    find,
    resolve,
    prefs,
    user,
    need,
    shopping,
    init,
    commit,
    settle,
    logout,
    inventory,
    add,
    check,
    demo,
    sync,
  };
});
