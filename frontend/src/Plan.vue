<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Lock,
  LockOpen,
  ArrowLeftRight,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShoppingBasket,
} from "lucide-vue-next";
import { purchase } from "./purchase";
import { week, rank, fill, date } from "./domain";
import { useHome, change, notify, api } from "./store";
import Photo from "./Photo.vue";
const emit = defineEmits(["shop", "inspect"]);
const h = useHome(),
  offset = ref(0),
  days = computed(() => week(offset.value)),
  chosen = ref(""),
  swap = ref(""),
  copy = ref(-1),
  check = ref<string[]>([]);
const prefs = ref({
  diet: "Alle",
  limit: 0,
  time: 25,
  exclude: "",
  ...h.prefs,
});
const recent = computed(
  () =>
    new Set<string>(
      Object.keys(h.entries)
        .filter(
          (d) =>
            d < days.value[0] &&
            d >= date(new Date(days.value[0] + "T12:00"), -21),
        )
        .map((d) => h.entries[d].id),
    ),
);
const ranked = computed(() =>
  rank(h.all, h.stock, prefs.value, h.star, recent.value, h.resolve),
);
const need = computed(() =>
  [...h.need(days.value)].map(([k, a]) => ({
    k,
    name: a[0].name,
    qty: purchase(k, a).label,
    status: h.stock[k]?.status ?? 2,
    n: a.length,
  })),
);
watch(
  () => days.value[0],
  () => {
    check.value =
      h.settings.basket?.days?.[0] === days.value[0]
        ? [...(h.settings.basket.include || [])]
        : [];
  },
  { immediate: true },
);
const review = computed(() =>
  need.value.filter((i) => i.status === 1 || (i.n > 1 && i.status === 0)),
);
const short = (d: string) => d.slice(5).split("-").reverse().join(".");
const put = (d: string, v: any) => change("meal_entries", d, v);
watch(offset, () => {
  chosen.value = "";
  swap.value = "";
});
const planning = ref(false);
async function generate() {
  if (!ranked.value.length)
    return notify("Kein passendes Rezept. Filter lockern.");
  const weekStart = days.value[0];
  let order = ranked.value;
  planning.value = true;
  try {
    if (!h.offline && !h.queue.length) {
      const ids = await api("recommendations", {
        candidates: h.all
          .filter((r) => order.includes(r))
          .map((r) => ({
            id: r.id,
            ingredients: r.ingredients.map((x) => h.resolve(x.name)),
            minutes: r.minutes,
          })),
        earlier: date(new Date(weekStart + "T12:00"), -21),
        start: weekStart,
        today: date(),
        soon: date(new Date(), 3),
        preferred: prefs.value.time || 25,
      });
      order = ids.map((id) => h.find(id)).filter(Boolean);
    }
  } catch {
    notify("Woche mit lokalen Daten berechnet.");
  } finally {
    planning.value = false;
  }
  if (weekStart !== days.value[0]) return;
  const next = fill(days.value, h.entries, order);
  h.commit(
    change("settings", "preferences", prefs.value),
    ...days.value
      .filter((d) => !h.entries[d]?.locked)
      .map((d) => put(d, next[d])),
  );
}
function availability(d: string) {
  const n = [...h.need([d]).keys()].filter(
    (k) => !h.stock[k] || h.stock[k].status === 2,
  ).length;
  return !n ? "Alles da" : n === 1 ? "1 fehlt" : n + " fehlen";
}
function roll(d: string) {
  const ids = days.value.map((x) => h.entries[x]?.id);
  const r =
    ranked.value.find((r) => !ids.includes(r.id)) ||
    ranked.value.find((r) => h.entries[d]?.id !== r.id);
  if (!r) return notify("Kein weiteres passendes Rezept.");
  h.commit(put(d, { id: r.id, portions: 2 }));
}
function replace(d: string, id: string) {
  h.commit(
    put(
      d,
      id ? { id, portions: 2, locked: ["out", "left"].includes(id) } : null,
    ),
  );
  chosen.value = "";
}
function exchange(d: string) {
  if (!swap.value) {
    swap.value = d;
    return;
  }
  const a = swap.value;
  swap.value = "";
  if (a !== d && !h.entries[a]?.locked)
    h.commit(put(a, h.entries[d] || null), put(d, h.entries[a] || null));
}
function useWeek() {
  const src = week(offset.value + copy.value);
  if (!src.some((d) => h.entries[d]))
    return notify("Diese Woche hat keine Einträge.");
  h.commit(
    ...days.value.flatMap((d, i) =>
      h.entries[d]?.locked || !h.entries[src[i]]
        ? []
        : [put(d, h.entries[src[i]])],
    ),
  );
}
function shop() {
  h.commit(
    change("settings", "basket", { days: days.value, include: check.value }),
  );
  emit("shop");
}
</script>
<template>
  <h1>Wochenplan</h1>
  <div class="row between">
    <button class="soft" aria-label="Vorige Woche" @click="offset--">
      <ChevronLeft /></button
    ><strong
      >{{ short(days[0]) }} – {{ short(days[6]) }}.{{
        days[6].slice(0, 4)
      }}</strong
    ><button class="soft" aria-label="Nächste Woche" @click="offset++">
      <ChevronRight />
    </button>
  </div>
  <details>
    <summary>Vorlieben & vergangene Wochen</summary>
    <article class="stack">
      <label
        >Ernährung<select v-model="prefs.diet">
          <option v-for="n in ['Alle', 'Vegetarisch', 'Vegan']">{{ n }}</option>
        </select></label
      ><label
        >Zutaten ausschließen<input
          v-model="prefs.exclude"
          placeholder="Pilze, Paprika" /></label
      ><label
        >Wunschzeit in Minuten<input
          type="number"
          min="1"
          v-model.number="prefs.time" /></label
      ><label
        >Maximale Minuten (0 = beliebig)<input
          type="number"
          min="0"
          v-model.number="prefs.limit"
      /></label>
      <p>
        Filter vergleichen Zutatenbezeichnungen. Zusammengesetzte Produkte und
        importierte Rezepte bitte prüfen.
      </p>
      <button
        @click="
          h.commit(change('settings', 'preferences', prefs));
          notify('Vorlieben gespeichert');
        "
      >
        Vorlieben speichern
      </button>
      <div class="row">
        <select v-model="copy">
          <option v-for="i in 12" :value="-i">
            Vor {{ i }} Woche(n)
          </option></select
        ><button class="soft" @click="useWeek">Übernehmen</button>
      </div>
    </article>
  </details>
  <button :disabled="planning" @click="generate">
    <Sparkles />Woche automatisch planen
  </button>
  <p v-if="swap">Zweiten freien Tag zum Tauschen wählen.</p>
  <article class="daylist">
    <div v-for="(d, i) in days" :key="d" class="day">
      <div class="row">
        <small>{{ ["MO", "DI", "MI", "DO", "FR", "SA", "SO"][i] }}</small>
        <button class="item" @click="chosen = chosen === d ? '' : d">
          <Photo v-if="h.find(h.entries[d]?.id)" :r="h.find(h.entries[d].id)" />
          <div>
            {{
              h.find(h.entries[d]?.id)?.title ||
              ({ out: "Auswärts essen", left: "Resteessen" } as any)[
                h.entries[d]?.id
              ] ||
              "Gericht wählen"
            }}
            <p v-if="h.find(h.entries[d]?.id)">
              {{ h.find(h.entries[d].id)?.minutes }} Min. · {{ availability(d)
              }}{{ h.find(h.entries[d]?.id)?.source ? " · ungeprüft" : "" }}
            </p>
          </div>
        </button>
        <button
          class="icon"
          :aria-label="'Tauschen ' + d"
          :disabled="h.entries[d]?.locked"
          @click="exchange(d)"
        >
          <ArrowLeftRight />
        </button>
        <button
          class="icon"
          :aria-label="'Neu ' + d"
          :disabled="h.entries[d]?.locked"
          @click="roll(d)"
        >
          <RefreshCw />
        </button>
        <button
          class="icon"
          :aria-label="'Fixieren ' + d"
          :disabled="!h.entries[d]"
          @click="
            h.commit(put(d, { ...h.entries[d], locked: !h.entries[d].locked }))
          "
        >
          <Lock v-if="h.entries[d]?.locked" /><LockOpen v-else />
        </button>
      </div>
      <div class="stack" v-if="chosen === d">
        <select
          :disabled="h.entries[d]?.locked"
          :value="h.entries[d]?.id || ''"
          @change="replace(d, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Leer lassen</option>
          <option value="out">Auswärts essen</option>
          <option value="left">Resteessen</option>
          <option v-for="r in h.all" :value="r.id">{{ r.title }}</option>
        </select>
        <div class="row" v-if="h.find(h.entries[d]?.id)">
          <select
            :value="h.entries[d].portions"
            @change="
              h.commit(
                put(d, {
                  ...h.entries[d],
                  portions: +($event.target as HTMLSelectElement).value,
                }),
              )
            "
          >
            <option v-for="n in 12" :value="n">
              {{ n }} Portionen
            </option></select
          ><button @click="emit('inspect', h.entries[d].id)">
            Rezept ansehen
          </button>
        </div>
      </div>
    </div>
  </article>
  <article class="stack">
    <h3>{{ need.filter((i) => i.status === 2).length }} fehlende Zutaten</h3>
    <div v-for="i in need.filter((i) => i.status === 2)" class="row between">
      {{ i.name }}<strong>{{ i.qty }}</strong>
    </div>
    <template v-if="review.length"
      ><p>Knapp oder mehrfach benötigt. Was soll mit auf die Liste?</p>
      <label v-for="i in review"
        ><input type="checkbox" v-model="check" :value="i.k" />{{ i.name
        }}{{ i.qty ? " · " : "" }} {{ i.qty }} ({{
          i.status === 1 ? "knapp" : i.n + " Gerichte"
        }})</label
      ></template
    >
    <button @click="shop"><ShoppingBasket />Einkaufsliste erstellen</button>
    <p>
      Ersetzt den bisherigen Wochenbedarf. Eure eigenen Einträge bleiben
      erhalten.
    </p>
  </article>
</template>
