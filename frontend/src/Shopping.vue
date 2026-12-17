<script setup lang="ts">
import { computed, ref } from "vue";
import { Check, Trash2, Plus } from "lucide-vue-next";
import { categories } from "./domain";
import { useHome, change } from "./store";
const h = useHome(),
  name = ref(""),
  qty = ref<number>(),
  unit = ref("Stück");
const groups = computed(() =>
  [...new Set([...categories, ...h.shopping.map((x) => x.cat)])]
    .map((cat) => ({
      cat,
      items: h.shopping.filter((x) => x.cat === cat && !x.done),
    }))
    .filter((g) => g.items.length),
);
const bought = computed(() => h.shopping.filter((x) => x.done));
function add() {
  if (!name.value) return;
  h.commit(
    h.add(
      name.value,
      qty.value ? [{ name: name.value, qty: qty.value, unit: unit.value }] : [],
    ),
  );
  name.value = "";
  qty.value = undefined;
}
</script>
<template>
  <div>
    <small>{{ bought.length }} VON {{ h.shopping.length }} ERLEDIGT</small>
    <h1>Einkaufsliste</h1>
  </div>
  <form @submit.prevent="add" class="row add">
    <input
      required
      placeholder="Artikel hinzufügen"
      v-model.trim="name"
    /><input
      type="number"
      step="any"
      min=".01"
      placeholder="Menge"
      v-model.number="qty"
    /><input v-model="unit" placeholder="Einheit" required /><button
      aria-label="Hinzufügen"
    >
      <Plus />
    </button>
  </form>
  <p v-if="h.settings.basket">
    Geplant ab {{ h.settings.basket.days[0].split("-").reverse().join(".") }}
    <button class="link" @click="h.commit(change('settings', 'basket', null))">
      Plan lösen
    </button>
  </p>
  <article v-for="g in groups">
    <h3>{{ g.cat }}</h3>
    <div class="line" v-for="x in g.items">
      <button class="item" @click="h.check(x)">
        <span class="circle" />
        <div>
          {{ x.name }}
          <p>{{ x.source }}</p>
        </div></button
      ><strong>{{ x.qty }}</strong
      ><button
        v-if="h.manual[x.k]"
        class="icon"
        title="Manuellen Anteil löschen"
        @click="h.commit(change('shopping_items', x.k, null))"
      >
        <Trash2 />
      </button>
    </div>
  </article>
  <p v-if="!groups.length">
    Alles erledigt. Neue Artikel kannst du oben ergänzen.
  </p>
  <article v-if="bought.length">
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
    <button class="line item" v-for="x in bought" @click="h.check(x)">
      <Check /><s>{{ x.name }}</s> {{ x.qty }}
    </button>
  </article>
</template>
