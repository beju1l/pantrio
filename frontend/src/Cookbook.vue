<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus, Heart, Clock3, Trash2, X } from "lucide-vue-next";
import { useHome, api, notify, change } from "./store";
import { clean, type Recipe } from "./domain";
import Photo from "./Photo.vue";
const emit = defineEmits(["inspect"]),
  h = useHome(),
  q = ref(""),
  filter = ref("Alle"),
  external = ref(""),
  results = ref<any[]>([]),
  draft = ref<any>(),
  steps = ref(""),
  busy = ref(false);
const filters = [
  "Alle",
  "Jetzt kochbar",
  "Fast alles da",
  "Unter 30 Min.",
  "Favoriten",
  "Zuletzt gekocht",
];
const missing = (r: Recipe) =>
  r.ingredients.filter((x) => !(h.stock[h.resolve(x.name)]?.status < 2)).length;
const recent = computed(() =>
  Object.values<any>(h.history)
    .filter((x) => x.uid === h.snap.uid)
    .sort((a, b) => b.at - a.at)
    .map((x) => x.id),
);
const shown = computed(() =>
  h.all
    .filter(
      (r) =>
        clean(
          [r.title, r.category, ...r.ingredients.map((x) => x.name)].join(" "),
        ).includes(clean(q.value)) &&
        [
          true,
          missing(r) === 0,
          missing(r) > 0 && missing(r) <= 2,
          r.minutes < 30,
          h.star[r.id],
          recent.value.includes(r.id),
        ][filters.indexOf(filter.value)],
    )
    .sort((a, b) =>
      filter.value === filters[5]
        ? recent.value.indexOf(a.id) - recent.value.indexOf(b.id)
        : 0,
    ),
);
function create(m?: any) {
  const ingredients: any[] = [];
  if (m)
    for (let i = 1; i <= 20; i++) {
      const name = m["strIngredient" + i]?.trim();
      if (!name) continue;
      const raw = m["strMeasure" + i]?.trim() || "",
        match = raw.match(/^(\d+(?:\.\d+)?)\s*([^\d/]*)$/);
      ingredients.push({
        name,
        qty: match ? +match[1] : null,
        unit: match?.[2] || "",
        raw,
      });
    }
  else ingredients.push({ name: "", qty: 1, unit: "Stück" });
  draft.value = {
    id: crypto.randomUUID(),
    title: m?.strMeal || "",
    diet: "Alle",
    category: m?.strCategory || "Eigene Küche",
    portions: 2,
    minutes: m ? null : 30,
    ingredients,
    photo: m?.strMealThumb || "",
    source: m ? "https://www.themealdb.com/meal/" + m.idMeal : "",
    license: m ? "TheMealDB · private Vorschau, Weitergabe gesperrt" : "",
  };
  steps.value = m?.strInstructions || "";
}
async function search() {
  busy.value = true;
  try {
    results.value =
      (await api("lookup/meal", { q: external.value })).meals || [];
    if (!results.value.length)
      notify("Keine Treffer. Versuche einen englischen Namen.");
  } finally {
    busy.value = false;
  }
}
function save() {
  const r = draft.value;
  r.steps = steps.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    !r.steps.length ||
    !r.ingredients.length ||
    r.ingredients.some((x) => !x.name.trim() || !x.unit.trim())
  )
    return notify("Zutaten und Schritte ergänzen.");
  h.commit(change("recipes", r.id, r));
  draft.value = null;
  emit("inspect", r.id);
}
async function upload(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  const img = await createImageBitmap(f),
    c = document.createElement("canvas"),
    s = Math.min(1, 1000 / Math.max(img.width, img.height));
  c.width = img.width * s;
  c.height = img.height * s;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  draft.value.photo = c.toDataURL("image/jpeg", 0.78);
  img.close();
}
</script>
<template>
  <div class="row between">
    <h1>Rezepte</h1>
    <button @click="create()"><Plus />Eigenes</button>
  </div>
  <input type="search" v-model="q" placeholder="Rezept, Kategorie oder Zutat" />
  <div class="chips">
    <button
      v-for="f in filters"
      :class="{ soft: f !== filter }"
      @click="filter = f"
    >
      {{ f }}
    </button>
  </div>
  <button
    class="soft"
    :disabled="!shown.length"
    @click="emit('inspect', shown[Math.floor(Math.random() * shown.length)].id)"
  >
    Heute mal etwas Neues
  </button>
  <details>
    <summary>Internationale Ideen von TheMealDB</summary>
    <form class="row" @submit.prevent="search">
      <input v-model="external" placeholder="z. B. Arrabiata" required /><button
        :disabled="busy"
      >
        Suchen
      </button>
    </form>
    <button v-for="m in results" class="line item" @click="create(m)">
      <img class="thumb" :src="m.strMealThumb" />{{ m.strMeal }} · Prüfen
    </button>
  </details>
  <p v-if="!shown.length">Keine passenden Rezepte.</p>
  <div class="cards">
    <article v-for="r in shown" :key="r.id" class="card">
      <button class="cover" @click="emit('inspect', r.id)">
        <Photo :r="r" />
        <div>
          <small>{{ r.category }} · {{ r.minutes }} Min.</small>
          <h3>{{ r.title }}</h3>
          <p>
            {{ missing(r) ? missing(r) + " Zutaten fehlen" : "Alles da" }}
            {{ r.source ? "· ungeprüft" : "" }}
          </p>
        </div></button
      ><button
        class="heart"
        aria-label="Favorit"
        @click="h.commit(change('favorites', r.id, h.star[r.id] ? null : {}))"
      >
        <Heart :fill="h.star[r.id] ? 'currentColor' : 'none'" />
      </button>
    </article>
  </div>
  <div class="overlay" v-if="draft">
    <form class="panel stack" @submit.prevent="save">
      <div class="row between">
        <h3>{{ draft.source ? "Import prüfen" : "Neues Rezept" }}</h3>
        <button type="button" class="icon" @click="draft = null"><X /></button>
      </div>
      <p v-if="draft.source">
        Quelle TheMealDB. Bitte englische Zutaten zuordnen und Mengen, Zeiten
        und Portionen prüfen. Diese Kopie bleibt privat.
      </p>
      <label>Titel<input v-model.trim="draft.title" required /></label>
      <div class="row">
        <label
          >Portionen<input
            type="number"
            min="1"
            required
            v-model.number="draft.portions" /></label
        ><label
          >Minuten<input
            type="number"
            min="1"
            required
            v-model.number="draft.minutes"
        /></label>
      </div>
      <label>Kategorie<input v-model="draft.category" /></label
      ><label
        >Ernährung<select v-model="draft.diet">
          <option v-for="d in ['Alle', 'Vegetarisch', 'Vegan']">{{ d }}</option>
        </select></label
      >
      <label>Foto<input type="file" accept="image/*" @change="upload" /></label>
      <h3>Zutaten</h3>
      <datalist id="products">
        <option v-for="x in h.stock">{{ x.name }}</option>
      </datalist>
      <div v-for="(x, i) in draft.ingredients">
        <p v-if="x.raw">{{ x.raw }}</p>
        <div class="row add">
          <input
            required
            v-model.trim="x.name"
            list="products"
            placeholder="Zutat"
          /><input
            required
            type="number"
            min=".001"
            step="any"
            v-model.number="x.qty"
            placeholder="Menge"
          /><input required v-model.trim="x.unit" placeholder="g" /><button
            class="icon"
            type="button"
            @click="draft.ingredients.splice(i, 1)"
          >
            <Trash2 />
          </button>
        </div>
      </div>
      <button
        class="soft"
        type="button"
        @click="draft.ingredients.push({ name: '', qty: 1, unit: 'g' })"
      >
        + Zutat</button
      ><label
        >Zubereitung · ein Schritt je Zeile<textarea
          rows="6"
          required
          v-model="steps"
        />
      </label>
      <button>Rezept speichern</button>
    </form>
  </div>
</template>
