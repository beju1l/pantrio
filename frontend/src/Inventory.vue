<script setup lang="ts">
import { computed, ref, onUnmounted, nextTick } from "vue";
import { ScanBarcode, Plus, Pencil, X, Trash2 } from "lucide-vue-next";
import { useHome, change, api, notify } from "./store";
import { locations, categories, category, clean, date } from "./domain";
const h = useHome(),
  draft = ref<any>(),
  edit = ref(""),
  filter = ref(""),
  place = ref(""),
  cat = ref(""),
  code = ref(""),
  scanner = ref(false),
  video = ref<HTMLVideoElement>(),
  alias = ref(""),
  busy = ref(false);
const items = computed(() =>
  Object.entries<any>(h.stock)
    .filter(
      ([k, x]) =>
        (!place.value || x.place === place.value) &&
        (!cat.value || x.cat === cat.value) &&
        (k.includes(clean(filter.value)) ||
          clean(x.name).includes(clean(filter.value)) ||
          (x.code && x.code.includes(filter.value))),
    )
    .sort((a, b) => a[1].name.localeCompare(b[1].name, "de")),
);
const choices = (field: string, base: string[]) => [
  ...new Set([...base, ...Object.values<any>(h.stock).map((x) => x[field])]),
];
function open(k = "") {
  edit.value = k;
  alias.value = "";
  draft.value = k
    ? { ...h.stock[k] }
    : { name: "", code: "", status: 0, place: "Vorratsschrank", cat: "" };
}
function save() {
  const x = draft.value,
    k = h.resolve(x.name);
  if (!x.name || !k) return;
  if (k !== edit.value && h.stock[k])
    return notify("Artikel ist bereits vorhanden.");
  if (
    x.code &&
    Object.entries<any>(h.stock).some(
      ([id, p]) => id !== edit.value && p.code === x.code,
    )
  )
    return notify("Barcode ist bereits vergeben.");
  if (!x.cat) x.cat = category(k);
  const changes = h.inventory(x.name, x.status, x);
  if (edit.value && k !== edit.value)
    changes.push(change("inventory", edit.value, null));
  if (alias.value && clean(alias.value) !== k)
    changes.push(
      change("ingredient_aliases", clean(alias.value), { target: k }),
    );
  h.commit(...changes);
  draft.value = null;
  code.value = "";
}
async function lookup() {
  stop();
  const value = code.value.trim();
  if (!value) return;
  const old = Object.keys(h.stock).find((k) => h.stock[k].code === value);
  if (old) {
    open(old);
    return;
  }
  open();
  const current = draft.value;
  current.code = value;
  busy.value = true;
  try {
    const p = (await api("lookup/product", { q: value })).product;
    if (!p) throw Error();
    current.name = p.product_name_de || p.product_name || "";
    current.photo = p.image_small_url;
    current.source = "Open Food Facts · ODbL / CC BY-SA";
    current.cat = category(h.resolve(current.name));
  } catch {
    notify("Produkt unbekannt oder offline. Bitte selbst ergänzen.");
  } finally {
    busy.value = false;
  }
}
let controls: any, stream: MediaStream | undefined;
function stop() {
  controls?.stop();
  stream?.getTracks().forEach((x) => x.stop());
  scanner.value = false;
}
onUnmounted(stop);
async function scan() {
  scanner.value = true;
  await nextTick();
  try {
    const Detector = (window as any).BarcodeDetector;
    if (Detector) {
      try {
        const det = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
        });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        if (!video.value) {
          stop();
          return;
        }
        video.value.srcObject = stream;
        await video.value.play();
        while (scanner.value && video.value) {
          const [x] = await det.detect(video.value);
          if (x) {
            code.value = x.rawValue;
            await lookup();
            return;
          }
          await new Promise((r) => setTimeout(r, 160));
        }
        return;
      } catch {
        stream?.getTracks().forEach((x) => x.stop());
      }
    }
    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    if (!video.value) return;
    controls = await new BrowserMultiFormatReader().decodeFromVideoDevice(
      undefined,
      video.value,
      (r, _, c) => {
        if (r && scanner.value) {
          c.stop();
          code.value = r.getText();
          lookup();
        }
      },
    );
    if (!scanner.value) controls.stop();
  } catch {
    stop();
    notify("Kamera nicht verfügbar. Bitte Barcode eintippen.");
  }
}
function cycle(x: any) {
  h.commit(...h.inventory(x.name, (x.status + 1) % 3));
}
</script>
<template>
  <div class="row between">
    <h1>Vorrat</h1>
    <button @click="open()"><Plus />Artikel</button>
  </div>
  <form class="row" @submit.prevent="lookup">
    <input
      placeholder="Barcode eingeben"
      inputmode="numeric"
      v-model="code"
    /><button class="soft" type="button" @click="scan">
      <ScanBarcode />Scannen</button
    ><button v-if="code">Suchen</button>
  </form>
  <div v-if="scanner" class="stack">
    <video ref="video" muted playsinline /><button @click="stop">
      Schließen
    </button>
  </div>
  <input placeholder="Vorrat durchsuchen" type="search" v-model="filter" />
  <div class="row">
    <select v-model="place">
      <option value="">Alle Orte</option>
      <option v-for="p in choices('place', locations)">{{ p }}</option></select
    ><select v-model="cat">
      <option value="">Alle Kategorien</option>
      <option v-for="p in choices('cat', categories)">{{ p }}</option>
    </select>
  </div>
  <article>
    <p v-if="!items.length">Keine Artikel gefunden.</p>
    <div class="line" v-for="[k, x] in items" :key="k">
      <img class="thumb" v-if="x.photo" :src="x.photo" />
      <div class="grow">
        <strong>{{ x.name }}</strong>
        <p>{{ x.place }} · {{ x.cat }}</p>
        <p v-if="x.expires">
          MHD {{ x.expires.split("-").reverse().join(".") }}
        </p>
        <small v-if="x.reminder && x.reminder <= date()">Nachkaufen</small>
      </div>
      <button :class="'state s' + x.status" @click="cycle(x)">
        {{ ["Vorhanden", "Knapp", "Leer"][x.status] }}</button><button
        class="icon"
        :title="x.name + ' bearbeiten'"
        @click="open(k)"
      >
        <Pencil />
      </button>
    </div>
  </article>
  <div class="overlay" v-if="draft">
    <form class="stack panel" @submit.prevent="save">
      <div class="row between">
        <h3>{{ edit ? "Artikel bearbeiten" : "Neuer Artikel" }}</h3>
        <button class="icon" type="button" @click="draft = null"><X /></button>
      </div>
      <label
        >Bezeichnung<input
          required
          v-model.trim="draft.name"
          placeholder="z. B. Milch" /></label
      ><label>Barcode<input v-model.trim="draft.code" /></label>
      <p v-if="draft.source">
        <a
          :href="'https://world.openfoodfacts.org/product/' + draft.code"
          target="_blank"
          rel="noopener"
          >{{ draft.source }}</a
        >
      </p>
      <label
        >Bestand<select v-model="draft.status">
          <option :value="i" v-for="(n, i) in ['Vorhanden', 'Knapp', 'Leer']">
            {{ n }}
          </option>
        </select></label
      >
      <label
        >Lagerort<input list="places" v-model="draft.place" required /></label
      ><datalist id="places">
        <option v-for="p in choices('place', locations)">{{ p }}</option>
      </datalist>
      <label
        >Kategorie<input
          list="cats"
          v-model="draft.cat"
          placeholder="Automatisch" /></label
      ><datalist id="cats">
        <option v-for="p in choices('cat', categories)">{{ p }}</option>
      </datalist>
      <label>Alternativer Zutatenname<input v-model.trim="alias" /></label>
      <label
        >Mindesthaltbarkeit<input type="date" v-model="draft.expires" /></label
      ><label
        >Nachkaufen ab<input type="date" v-model="draft.reminder"
      /></label>
      <button :disabled="busy">Speichern</button
      ><button
        type="button"
        class="link"
        v-if="edit"
        @click="
          h.commit(change('inventory', edit, null));
          draft = null;
        "
      >
        <Trash2 />Artikel löschen
      </button>
    </form>
  </div>
</template>
