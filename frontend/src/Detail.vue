<script setup lang="ts">
import { ref, computed, onUnmounted } from "vue";
import { ArrowLeft, Heart, Timer, Check } from "lucide-vue-next";
import { useHome, api, change, notify } from "./store";
import { date, fmt, requirements, quantities, type Recipe } from "./domain";
import Photo from "./Photo.vue";
const props = defineProps<{ recipe: Recipe }>(),
  emit = defineEmits(["back", "go"]),
  h = useHome(),
  r = props.recipe;
const portions = ref(
    h.entries[date()]?.id === r.id ? h.entries[date()].portions : 2,
  ),
  checked = ref<string[]>([]),
  step = ref(-1),
  consumption = ref<any>({}),
  minutes = ref(5),
  end = ref(0),
  left = ref("");
const ingredients = computed(() =>
  [...requirements([{ recipe: r, portions: portions.value }], h.resolve)].map(
    ([k, a]) => ({
      k,
      a,
      name: a[0].name,
      qty: quantities(a),
      status: h.stock[k]?.status ?? 2,
    }),
  ),
);
const link = computed(
  () => h.snap.shares[r.id] && location.origin + "/r/" + h.snap.shares[r.id],
);
let lock: any;
async function start() {
  step.value = 0;
  try {
    lock = await navigator.wakeLock?.request("screen");
  } catch {}
}
function finish() {
  const changes = [
    change("cooking_history", crypto.randomUUID(), {
      id: r.id,
      at: Date.now(),
      uid: h.snap.uid,
    }),
  ];
  for (const x of ingredients.value)
    if (consumption.value[x.k] != null)
      changes.push(...h.inventory(x.name, consumption.value[x.k]));
  h.commit(...changes);
  notify("In der Kochhistorie gespeichert");
  emit("back");
}
const interval = setInterval(() => {
  if (!end.value) return;
  const t = Math.max(0, Math.ceil((end.value - Date.now()) / 1000));
  left.value = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  if (!t) {
    end.value = 0;
    left.value = "Zeit ist um!";
    navigator.vibrate?.([200, 150, 200]);
    notify(left.value);
  }
}, 300);
onUnmounted(() => {
  clearInterval(interval);
  lock?.release();
});
function add() {
  const changes: any[] = [];
  for (const x of ingredients.value) {
    if (
      !x.status ||
      (x.status === 1 && !confirm(x.name + " ist knapp. Nachkaufen?"))
    )
      continue;
    if (h.shopping.some((y) => y.k === x.k && !y.done && (y.qty || y.exact)))
      continue;
    changes.push(h.add(x.name, x.a, "Rezept"));
  }
  h.commit(...changes);
  notify(changes.length + " Einträge ergänzt");
}
async function publish(publish: boolean) {
  if (
    publish &&
    !confirm(
      "Titel, Zutaten, Portionen, Kochzeit und Schritte für alle mit dem Link freigeben?",
    )
  )
    return;
  await api("share/" + r.id, { recipe: r, publish, consent: publish });
  await h.sync();
}
</script>
<template>
  <div class="stack">
    <div class="row between">
      <button class="link" @click="emit('back')"><ArrowLeft />Zurück</button
      ><button
        class="icon"
        aria-label="Favorit"
        @click="h.commit(change('favorites', r.id, h.star[r.id] ? null : {}))"
      >
        <Heart :fill="h.star[r.id] ? 'currentColor' : 'none'" />
      </button>
    </div>
    <div class="detail">
      <Photo v-if="step < 0" :r="r" />
      <div class="stack">
        <small>{{ r.category }} · {{ r.minutes }} Min. · {{ r.diet }}</small>
        <h2>{{ r.title }}</h2>
        <p v-if="r.source">
          <a :href="r.source" target="_blank" rel="noopener">{{ r.license }}</a>
          · Zutaten ungeprüft
        </p>
        <template v-if="step < 0"
          ><div class="row">
            <button class="soft" :disabled="portions <= 1" @click="portions--">
              −</button
            >{{ portions }} Portionen<button class="soft" @click="portions++">
              +
            </button>
          </div>
          <button class="orange" @click="start">Kochmodus starten</button
          ><button class="soft" @click="add">
            Fehlendes einkaufen
          </button></template
        >
      </div>
    </div>
    <article class="stack" v-if="step >= 0 && step < r.steps.length">
      <small>Schritt {{ step + 1 }} von {{ r.steps.length }}</small>
      <h3>{{ r.steps[step] }}</h3>
      <div class="row between">
        <button class="soft" :disabled="!step" @click="step--">Zurück</button
        ><button @click="step++">
          {{ step === r.steps.length - 1 ? "Fertig gekocht" : "Weiter" }}
        </button>
      </div>
      <div class="row">
        <label
          >Minuten<input
            type="number"
            min="1"
            v-model.number="minutes" /></label
        ><button
          :disabled="!minutes || minutes < 1"
          @click="
            end = end ? 0 : Date.now() + minutes * 60000;
            left = '';
          "
        >
          <Timer />{{ end ? "Stoppen" : "Timer" }}</button
        ><strong>{{ left }}</strong>
      </div>
    </article>
    <article v-if="step === r.steps.length" class="stack">
      <h3>Was ist jetzt knapp oder leer?</h3>
      <label v-for="x in ingredients"
        >{{ x.name
        }}<select v-model="consumption[x.k]">
          <option :value="undefined">Unverändert</option>
          <option v-for="(n, i) in ['Vorhanden', 'Knapp', 'Leer']" :value="i">
            {{ n }}
          </option>
        </select></label
      ><button @click="finish"><Check />Abschließen</button>
    </article>
    <article v-else>
      <h3>Zutaten</h3>
      <label class="line" v-for="x in ingredients"
        ><input type="checkbox" v-model="checked" :value="x.k" /><strong
          :class="{ done: checked.includes(x.k) }"
          >{{ x.name }}</strong
        >{{ x.qty
        }}<span :class="'state s' + x.status">{{
          ["Da", "Knapp", "Fehlt"][x.status]
        }}</span></label
      >
    </article>
    <article v-if="step < 0">
      <h3>Zubereitung</h3>
      <p class="line" v-for="(s, i) in r.steps">{{ i + 1 }}. {{ s }}</p>
    </article>
    <article v-if="!r.source && step < 0" class="stack">
      <h3>Bring!</h3>
      <p>
        Für den Import benötigt Bring! eine öffentlich erreichbare Rezeptseite.
        Jeder mit dem Link kann das freigegebene Rezept sehen.
      </p>
      <template v-if="link"
        ><a :href="link" target="_blank" rel="noopener" class="btn"
          >Zu Bring! hinzufügen</a
        ><button class="link" @click="publish(false)">
          Freigabe widerrufen
        </button></template
      ><button v-else @click="publish(true)">
        Rezept für Bring! freigeben
      </button>
    </article>
  </div>
</template>
