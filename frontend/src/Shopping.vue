<script setup lang="ts">
import { computed, ref, onUnmounted, watch } from "vue";
import {
  Plus,
  Ellipsis,
  Check,
  LayoutGrid,
  List,
  Search,
  X,
  Undo2,
  Trash2,
} from "lucide-vue-next";
import { categories, clean } from "./domain";
import { symbol } from "./purchase";
import { change, useHome } from "./store";
const search = ref<HTMLInputElement>();
const h = useHome(),
  name = ref(""),
  compact = ref(localStorage.shoppingMode === "list");
type Item = (typeof h.shopping)[number];
const groups = computed(() =>
  [...new Set([...categories, ...h.shopping.map((x) => x.cat)])]
    .map((cat) => ({
      cat,
      items: h.shopping
        .filter((x) => x.cat === cat && !x.done)
        .sort((a, b) => a.name.localeCompare(b.name, "de")),
    }))
    .filter((g) => g.items.length),
);
const bought = computed(() => h.shopping.filter((x) => x.done));
const suggestions = computed(() => {
  const items = new Map<string, string>();
  const q = clean(name.value);
  for (const n of [
    ...Object.values<any>(h.stock)
      .filter((x) => x.status === 1)
      .map((x) => x.name),
    "Milch",
    "Eier",
    "Brot",
    "Butter",
    "Äpfel",
    "Bananen",
    "Zitronensaft",
    "Zimt",
    "Spülmittel",
    "Toilettenpapier",
    "Waschmittel",
    ...Object.values<any>(h.stock).map((x) => x.name),
    ...h.all.flatMap((r) => r.ingredients.map((i) => i.name)),
  ]) {
    const k = h.resolve(n);
    if (
      !items.has(k) &&
      !h.shopping.some((i) => i.k === k && !i.done) &&
      (!q || clean(n).includes(q) || k.includes(q))
    )
      items.set(k, n);
    if (items.size === 8) break;
  }
  return [...items.values()];
});
function toggle() {
  compact.value = !compact.value;
  localStorage.shoppingMode = compact.value ? "list" : "tiles";
}
function add(n: string) {
  n = n.trim();
  if (!n) return;
  const k = h.resolve(n),
    existing = h.shopping.find((x) => x.k === k && !x.done);
  if (existing) {
    details(existing);
    return;
  }
  h.commit(h.add(h.stock[k]?.name || n));
  search.value?.blur();
  name.value = "";
}
const dialog = ref<HTMLDialogElement>(),
  selected = ref(""),
  amount = ref(""),
  note = ref("");
const active = computed(() =>
  h.shopping.find((x) => x.k === selected.value && !x.done),
);
function details(x: Item) {
  selected.value = x.k;
  amount.value = h.settings["buy:" + x.k]?.amount || "";
  note.value = x.note;
  dialog.value?.showModal();
}
watch(active, (v) => {
  if (!v) dialog.value?.close();
});
function save() {
  const k = selected.value;
  h.commit(
    change(
      "settings",
      "buy:" + k,
      amount.value || note.value
        ? { amount: amount.value, note: note.value }
        : null,
    ),
  );
  dialog.value?.close();
  name.value = "";
}
function remove() {
  const k = selected.value;
  h.commit(
    change("shopping_items", k, null),
    change("settings", "buy:" + k, null),
  );
  dialog.value?.close();
}
let hold: number | undefined,
  long = false;
function cancel() {
  clearTimeout(hold);
}
function press(e: PointerEvent, x: Item) {
  cancel();
  long = false;
  if (e.button !== 0) return;
  const { clientX, clientY } = e;
  const target = e.currentTarget as HTMLElement;
  target.onpointermove = (move) => {
    if (Math.hypot(move.clientX - clientX, move.clientY - clientY) > 9)
      cancel();
  };
  hold = window.setTimeout(() => {
    long = true;
    details(x);
  }, 520);
}
function tap(e: MouseEvent, x: Item) {
  if (long && e.detail) {
    long = false;
    return;
  }
  h.check(x);
}
onUnmounted(cancel);
</script>
<template>
  <div class="market" :class="{ compact }">
    <div class="row between">
      <h1>Einkaufsliste</h1>
      <button
        class="soft mode"
        :aria-label="compact ? 'Kachelansicht' : 'Listenansicht'"
        @click="toggle"
      >
        <LayoutGrid v-if="compact" /><List v-else />
      </button>
    </div>
    <div class="summary">
      <strong>{{ h.shopping.length - bought.length }} offen</strong
      ><progress :max="h.shopping.length || 1" :value="bought.length" /><span
        >{{ bought.length }} gekauft</span
      >
    </div>
    <div class="finder">
      <form @submit.prevent="add(name)">
        <Search aria-hidden="true" /><input
          type="search"
          ref="search"
          maxlength="100"
          v-model="name"
          autocomplete="off"
          placeholder="Artikel hinzufügen"
          aria-label="Artikel hinzufügen"
          enterkeyhint="done"
        /><button aria-label="Hinzufügen" type="submit"><Plus /></button>
      </form>
      <div v-if="name.trim()" class="results">
        <button v-for="n in suggestions" :key="n" @click="add(n)">
          {{ symbol(h.resolve(n)) }} {{ n }}<Plus />
        </button>
        <button @click="add(name)">
          <strong>„{{ name }}“</strong
          >{{
            h.shopping.some((x) => x.k === h.resolve(name) && !x.done)
              ? "bearbeiten"
              : "hinzufügen"
          }}
        </button>
      </div>
    </div>
    <div class="planline" v-if="h.settings.basket">
      Woche ab {{ h.settings.basket.days[0].split("-").reverse().join(".")
      }}<button
        class="link"
        @click="h.commit(change('settings', 'basket', null))"
      >
        Plan lösen
      </button>
    </div>
    <section v-for="g in groups" :key="g.cat">
      <h3>
        {{ g.cat }} <span>{{ g.items.length }}</span>
      </h3>
      <div class="products">
        <div v-for="x in g.items" :key="x.k" class="product">
          <button
            class="buy"
            :aria-label="x.name + ' ' + x.source"
            :aria-description="[x.qty, x.note].filter(Boolean).join(', ')"
            @pointerdown="press($event, x)"
            @pointerup="cancel"
            @pointercancel="cancel"
            @pointerleave="cancel"
            @contextmenu.prevent
            @keydown.enter.shift.prevent="details(x)"
            @click="tap($event, x)"
          >
            <span class="glyph" aria-hidden="true">{{ symbol(x.k) }}</span><span
              class="caption"
              ><strong>{{ x.name }}</strong
              ><span v-if="x.qty">{{ x.qty }}</span
              ><span v-if="x.note">{{ x.note }}</span></span
            >
          </button>
          <button
            class="more"
            :aria-label="'Details für ' + x.name"
            @click="details(x)"
          >
            <Ellipsis />
          </button>
        </div>
      </div>
    </section>
    <p v-if="!groups.length">
      {{ bought.length ? "Alles eingekauft!" : "Deine Liste ist noch leer." }}
    </p>
    <section v-if="bought.length">
      <div class="row between">
        <h3>Gekauft</h3>
        <button
          class="link"
          @click="
            h.commit(...bought.map((x) => change('shopping_items', x.k, null)))
          "
        >
          Aufräumen
        </button>
      </div>
      <div class="products">
        <button
          class="buy finished"
          v-for="x in bought"
          :key="x.k"
          @click="h.check(x)"
        >
          <Check /><s>{{ x.name }}</s
          ><Undo2 />
        </button>
      </div>
    </section>
    <section v-if="!name.trim() && suggestions.length">
      <h3>Schnell hinzufügen</h3>
      <div class="quick">
        <button class="soft" v-for="n in suggestions" @click="add(n)">
          {{ symbol(h.resolve(n)) }} {{ n }}<Plus />
        </button>
      </div>
    </section>
    <dialog
      ref="dialog"
      @close="
        selected = '';
        long = false;
      "
      @click.self="dialog?.close()"
      aria-labelledby="product-name"
    >
      <form v-if="active" @submit.prevent="save" class="stack">
        <div class="row between">
          <h3 id="product-name">{{ symbol(active.k) }} {{ active.name }}</h3>
          <button
            type="button"
            class="icon"
            aria-label="Schließen"
            @click="dialog?.close()"
          >
            <X />
          </button>
        </div>
        <p>
          {{ active.source
          }}<template v-if="active.exact">
            · Im Rezept benötigt {{ active.exact }}</template
          >
        </p>
        <label
          >Einkaufsmenge (optional)<input
            v-model.trim="amount"
            maxlength="50"
            :placeholder="active.suggested || 'z. B. 2 Packungen'"
        /></label>
        <label
          >Notiz<input
            v-model.trim="note"
            maxlength="100"
            placeholder="z. B. Marke oder Sorte"
        /></label>
        <button>Speichern</button>
        <button
          v-if="h.manual[active.k]"
          type="button"
          class="link"
          @click="remove"
        >
          <Trash2 />{{
            active.source.includes("·")
              ? "Manuellen Anteil löschen"
              : "Von der Liste entfernen"
          }}
        </button>
      </form>
    </dialog>
  </div>
</template>
<style scoped>
.market {
  display: grid;
  gap: 18px;
  --peach: #ffede1;
  --rust: #8b391c;
}
:global(.dark) .market {
  --peach: #493329;
  --rust: #ffd1ae;
}
.mode {
  width: 46px;
  padding: 0;
}
.summary,
.planline {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: var(--text);
}
.summary strong {
  color: var(--ink);
}
progress {
  flex: 1;
  height: 8px;
  appearance: none;
  border: 0;
  border-radius: 20px;
  overflow: hidden;
  background: var(--line);
  accent-color: #578b5e;
}
progress::-webkit-progress-bar {
  background: var(--line);
}
progress::-webkit-progress-value {
  background: #578b5e;
  border-radius: 20px;
}
.finder {
  position: sticky;
  top: 0;
  background: var(--bg);
  z-index: 3;
  padding: 6px 0;
}
.finder form {
  display: flex;
  align-items: center;
  background: var(--panel);
  border: 1px solid var(--line);
  padding: 5px 5px 5px 14px;
  border-radius: 18px;
}
.finder form:focus-within {
  box-shadow: 0 0 0 2px #689771;
}
.finder form input {
  border: 0;
  outline: 0;
  flex: 1;
  padding: 10px;
  background: transparent;
}
.finder form button {
  width: 46px;
  padding: 0;
  border-radius: 13px;
}
.results {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  max-height: 38dvh;
  background: var(--panel);
  overflow: auto;
  border-radius: 18px;
  box-shadow: 0 10px 24px #172e2625;
}
.results button {
  width: 100%;
  background: var(--panel);
  color: inherit;
  justify-content: space-between;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--line);
}
.planline {
  justify-content: space-between;
  margin: -14px 0;
}
section h3 {
  display: flex;
  gap: 9px;
  align-items: center;
  font-size: 22px;
  margin: 6px 0 12px;
}
h3 span {
  font: 600 13px "DM Sans Variable";
  border-radius: 20px;
  background: var(--soft);
  padding: 3px 8px;
}
.products {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
}
.product {
  background: var(--peach);
  border-radius: 18px;
  position: relative;
  color: var(--ink);
}
.buy {
  background: transparent;
  color: inherit;
  width: 100%;
  height: 100%;
  flex-direction: column;
  justify-content: start;
  padding: 17px 6px 12px;
  gap: 7px;
  min-height: 110px;
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
  touch-action: pan-y;
}
.buy:active {
  background: var(--soft);
}
.caption {
  display: grid;
  gap: 3px;
  overflow-wrap: anywhere;
  hyphens: auto;
  font-size: 15px;
  line-height: 1.2;
}
.caption span {
  font-size: 13px;
  font-weight: 550;
  color: var(--rust);
}
.glyph {
  font-size: 34px;
  line-height: 1.22;
}
.more {
  position: absolute;
  right: 0;
  top: 0;
  background: transparent;
  color: var(--rust);
  padding: 0 8px 10px 16px;
  width: 44px;
  min-height: 44px;
}
.finished {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  min-height: 54px;
  padding: 12px;
  background: var(--soft);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.finished svg {
  width: 16px;
}
.compact .products {
  grid-template-columns: 1fr;
  gap: 6px;
}
.compact .buy:not(.finished) {
  flex-direction: row;
  text-align: left;
  gap: 14px;
  min-height: 65px;
  padding: 10px 50px 10px 14px;
}
.compact .more {
  top: 50%;
  transform: translateY(-50%);
  padding: 0;
}
.compact .glyph {
  font-size: 28px;
}
.quick {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.quick button {
  padding: 9px 13px;
}
.quick svg {
  width: 16px;
}
dialog {
  background: var(--panel);
  color: var(--ink);
  border: 0;
  width: min(460px, 100%);
  margin: auto;
  border-radius: 24px;
  max-height: 88dvh;
}
dialog form {
  padding: 22px 20px max(22px, env(safe-area-inset-bottom));
}
dialog::backdrop {
  background: #0d251f70;
}
@media (max-width: 600px) {
  .products {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 7px;
  }
  .market {
    gap: 14px;
  }
  .caption {
    font-size: 14px;
  }
  .buy {
    padding-top: 22px;
  }
  .finished {
    display: flex;
    flex-direction: column;
    position: relative;
    justify-content: center;
    min-height: 80px;
  }
  .finished svg:last-child {
    display: none;
  }
  .compact .finished {
    flex-direction: row;
    min-height: 54px;
  }
  .compact .finished svg:last-child {
    display: block;
  }
  dialog {
    margin: auto auto 0;
    border-radius: 24px 24px 0 0;
  }
}
@media (max-width: 345px) {
  .products {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
