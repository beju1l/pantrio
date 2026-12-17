<script setup lang="ts">
import { computed, ref, onMounted, watch } from "vue";
import { motion } from "motion-v";
import {
  House,
  Archive,
  BookOpen,
  CalendarDays,
  ShoppingBasket,
  Sun,
  Moon,
  ArrowRight,
  Plus,
  Clock3,
  UsersRound,
  ChevronRight,
  Check,
  WifiOff,
  LogOut,
  X,
  Heart,
  Utensils,
} from "lucide-vue-next";
import Button from "./components/ui/button/Button.vue";
import { api, useHome, notify, info } from "./store";
import { date, week, recipes, rank } from "./domain";
import Photo from "./Photo.vue";
import Inventory from "./Inventory.vue";
import Cookbook from "./Cookbook.vue";
import Plan from "./Plan.vue";
import Shopping from "./Shopping.vue";
import Detail from "./Detail.vue";
const h = useHome(),
  tab = ref(
    sessionStorage.pantrioShopping === "yes" && !location.search ? 4 : 0,
  ),
  account = ref(false),
  link = ref(""),
  dark = ref(localStorage.theme === "dark"),
  busy = ref(false),
  selected = ref(""),
  invite = ref(
    new URLSearchParams(location.hash.slice(1)).get("join") ||
      new URLSearchParams(location.search).get("join") ||
      "",
  );
const privateSite = import.meta.env.VITE_PRIVATE === "1";
const register = ref(
    !!invite.value || (!privateSite && !localStorage.returning),
  ),
  auth = ref({
    name: "",
    home: "Unsere Küche",
    email: "",
    password: "",
    invite: invite.value,
  }),
  example = ref(!invite.value);
const tabs = ["Heute", "Vorrat", "Rezepte", "Wochenplan", "Einkauf"],
  icons = [House, Archive, BookOpen, CalendarDays, ShoppingBasket];
const today = ref(date()),
  days = computed(() => week(0, new Date(today.value + "T12:00"))),
  stock = computed<any[]>(() => Object.values(h.stock)),
  low = computed(() =>
    stock.value
      .filter(
        (x) =>
          x.status ||
          (x.reminder && x.reminder <= today.value) ||
          (x.expires && x.expires <= date(new Date(), 3)),
      )
      .sort((a, b) => b.status - a.status),
  );
const count = computed(() => h.shopping.filter((i) => !i.done).length);
const entry = computed(() => h.entries[today.value]);
const dish = computed(
  () =>
    h.find(entry.value?.id) ||
    rank(h.all, h.stock, h.prefs, h.star, new Set(), h.resolve)[0],
);
const greeting = computed(() => {
  const n = new Date().getHours();
  return n < 11 ? "Guten Morgen" : n < 18 ? "Hallo" : "Guten Abend";
});
watch(
  dark,
  (v) => {
    document.documentElement.classList.toggle("dark", v);
    localStorage.theme = v ? "dark" : "light";
  },
  { immediate: true },
);
onMounted(() => {
  h.init();
  setInterval(() => (today.value = date()), 30000);
});
async function login() {
  busy.value = true;
  try {
    await api("auth/" + (register.value ? "register" : "login"), auth.value);
    localStorage.returning = "yes";
    history.replaceState(null, "", "/");
    invite.value = "";
    await h.sync();
    if (register.value && example.value && !auth.value.invite) await h.demo();
  } finally {
    busy.value = false;
  }
}
function go(i: number) {
  tab.value = i;
  sessionStorage.pantrioShopping = i === 4 ? "yes" : "no";
  selected.value = "";
  window.scrollTo(0, 0);
}
async function createLink() {
  link.value = location.origin + "/#join=" + (await api("auth/invite", {}));
}
async function copy() {
  try {
    await navigator.clipboard.writeText(link.value);
    notify("Link kopiert");
  } catch {
    notify("Bitte den Link markieren und kopieren.");
  }
}
function inspect(id: string) {
  selected.value = id;
  window.scrollTo(0, 0);
}
const labels = ["Da", "Knapp", "Leer"];
</script>
<template>
  <div class="start" v-if="!h.ready">Pantrio lädt …</div>
  <main class="welcome" v-else-if="!h.snap">
    <div class="splash">
      <div class="logo"><img src="/icon.svg" />pantrio</div>
      <div>
        <small>DEIN HAUSHALT · DEINE WOCHE</small>
        <h1>Was kochen<br />wir <em>heute?</em></h1>
      </div>
      <div class="food"><Photo v-for="i in [7, 0, 8]" :r="recipes[i]" /></div>
    </div>
    <form @submit.prevent="login" class="stack signin">
      <h2>
        {{
          invite
            ? "Gemeinsam planen"
            : register
              ? "Eure Küche einrichten"
              : "Willkommen zurück"
        }}
      </h2>
      <p>
        {{
          invite
            ? "Erstelle deinen Zugang zum gemeinsamen Haushalt."
            : register
              ? "Ein Konto für dich. Deinen Haushalt kannst du danach mit anderen teilen."
              : "Melde dich in deinem Haushalt an."
        }}
      </p>
      <label v-if="register"
        >Vorname<input v-model.trim="auth.name" placeholder="Benny" required
      /></label>
      <label v-if="register && !invite"
        >Haushalt<input v-model.trim="auth.home" required
      /></label>
      <label
        >E-Mail<input
          type="email"
          required
          v-model="auth.email"
          autocomplete="email"
      /></label>
      <label
        >Passwort<input
          type="password"
          minlength="8"
          required
          v-model="auth.password"
          placeholder="Mindestens 8 Zeichen"
      /></label>
      <label v-if="register && !invite"
        ><input type="checkbox" v-model="example" /> Mit Beispielvorrat und
        Wochenplan starten</label
      >
      <Button :disabled="busy"
        >{{
          register
            ? invite
              ? "Haushalt beitreten"
              : "Konto erstellen"
            : "Anmelden"
        }}<ArrowRight
      /></Button>
      <button
        v-if="!invite && !privateSite"
        class="link"
        type="button"
        @click="register = !register"
      >
        {{
          register ? "Schon registriert? Anmelden" : "Neuen Haushalt anlegen"
        }}
      </button>
    </form>
  </main>
  <template v-else>
    <header>
      <div class="wrap row between">
        <button class="logo" @click="go(0)">
          <img src="/icon.svg" />pantrio
        </button>
        <div class="row">
          <button class="icon" aria-label="Farbschema" @click="dark = !dark">
            <Sun v-if="dark" /><Moon v-else />
          </button>
          <button class="avatars" aria-label="Haushalt" @click="account = true">
            <b
              v-for="n in (Object.values(h.snap.members) as string[]).slice(
                0,
                4,
              )"
              >{{ n[0].toUpperCase() }}</b><Plus />
          </button>
        </div>
      </div>
    </header>
    <main class="wrap content">
      <div v-if="h.offline || h.queue.length" class="note">
        <WifiOff v-if="h.offline" />{{
          h.offline ? "Offline · Lokal gespeichert" : "Synchronisiere …"
        }}
        · {{ h.queue.length }} ausstehend
      </div>
      <div class="overlay" v-if="h.conflict">
        <article class="stack">
          <h3>Gleichzeitig geändert</h3>
          <p>
            „{{ h.conflict }}“ hat einen neueren Stand. Welche Version soll für
            diesen Vorgang gelten?
          </p>
          <button @click="h.settle(false)">Aktuellen Stand übernehmen</button
          ><button class="soft" @click="h.settle(true)">
            Meine Änderung verwenden
          </button>
        </article>
      </div>
      <Detail
        v-if="selected && h.find(selected)"
        :key="selected"
        :recipe="h.find(selected)!"
        @back="selected = ''"
        @go="go"
      />
      <motion.div
        v-show="!selected"
        :key="tab"
        :initial="{ opacity: 0, y: 5 }"
        :animate="{ opacity: 1, y: 0 }"
        class="stack"
      >
        <template v-if="tab === 0">
          <div class="heading">
            <p>{{ greeting }}, {{ h.user }} 👋</p>
            <h1>Was kochen wir <em>heute?</em></h1>
          </div>
          <div v-if="invite && h.snap" class="note">
            Du bist bereits angemeldet. Öffne den Einladungslink für ein zweites
            Konto in einem privaten Browserfenster.
          </div>
          <div class="topgrid">
            <section class="hero" v-if="dish">
              <Photo :r="dish" />
              <div class="herotext">
                <span class="tag">{{
                  entry?.id === "out"
                    ? "Heute auswärts · Idee für morgen"
                    : entry?.id === "left"
                      ? "Heute Reste · Idee für morgen"
                      : entry
                        ? "Heute geplant"
                        : "Unser Vorschlag"
                }}</span>
                <h2>{{ dish.title }}</h2>
                <div class="row">
                  <Clock3 />{{ dish.minutes }} Min. <UsersRound />{{
                    entry?.portions || 2
                  }}
                  Personen
                </div>
                <p>
                  {{
                    dish.ingredients.filter(
                      (i) => h.stock[h.resolve(i.name)]?.status < 2,
                    ).length
                  }}
                  von {{ dish.ingredients.length }} Zutaten im Vorrat
                </p>
                <button class="orange" @click="inspect(dish.id)">
                  <Utensils />Jetzt kochen
                </button>
              </div>
              <button
                class="heart"
                aria-label="Favorit"
                @click="
                  h.commit({
                    kind: 'favorites',
                    key: dish.id,
                    value: h.star[dish.id] ? null : {},
                  })
                "
              >
                <Heart :fill="h.star[dish.id] ? 'currentColor' : 'none'" />
              </button>
            </section>
            <article v-else>
              Keine passende Empfehlung. Passe die Filter im Wochenplan an.
            </article>
            <div class="metrics">
              <button
                v-for="([label, n, icon, i], j) in [
                  ['Im Vorrat', stock.length, Archive, 1],
                  ['Einkaufen', count, ShoppingBasket, 4],
                  [
                    'Knapp',
                    stock.filter((x) => x.status === 1).length,
                    Clock3,
                    1,
                  ],
                  ['Leer', stock.filter((x) => x.status === 2).length, Plus, 1],
                ]"
                @click="go(+i)"
                :class="'m' + j"
              >
                <component :is="icon" /><strong>{{ n }}</strong
                >{{ label }}
              </button>
            </div>
          </div>
          <section>
            <div class="row between">
              <h3>Diese Woche</h3>
              <button class="link" @click="go(3)">
                Zum Plan <ArrowRight />
              </button>
            </div>
            <div class="strip">
              <button
                v-for="(d, i) in days"
                :class="{ active: d === today }"
                @click="
                  h.find(h.entries[d]?.id) ? inspect(h.entries[d].id) : go(3)
                "
              >
                <small>{{
                  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][i]
                }}</small><Photo
                  v-if="h.find(h.entries[d]?.id)"
                  :r="h.find(h.entries[d].id)"
                /><span v-else>{{
                  h.entries[d]?.id === "out" ? "🍽️" : h.entries[d] ? "🥡" : "+"
                }}</span>
              </button>
            </div>
          </section>
          <article>
            <div class="row between">
              <h3>Vorrat prüfen</h3>
              <button aria-label="Vorrat ansehen" class="icon" @click="go(1)">
                <ChevronRight />
              </button>
            </div>
            <p v-if="!low.length">Alles im grünen Bereich.</p>
            <div class="line" v-for="x in low.slice(0, 6)">
              <strong>{{ x.name }}</strong><span
                :class="'state s' + x.status"
                >{{
                  x.status
                    ? labels[x.status]
                    : x.reminder && x.reminder <= today
                      ? "Erinnerung"
                      : "MHD prüfen"
                }}</span
              ><button
                class="icon"
                :aria-label="x.name + ' nachkaufen'"
                @click="h.commit(h.add(x.name))"
                :disabled="
                  h.shopping.some((y) => y.k === h.resolve(x.name) && !y.done)
                "
              >
                <Check
                  v-if="
                    h.shopping.some((y) => y.k === h.resolve(x.name) && !y.done)
                  "
                /><Plus v-else />
              </button>
            </div>
          </article>
        </template>
        <Inventory v-if="tab === 1" /><Cookbook
          v-if="tab === 2"
          @inspect="inspect"
        /><Plan v-if="tab === 3" @inspect="inspect" @shop="go(4)" /><Shopping
          v-if="tab === 4"
        />
      </motion.div>
    </main>
    <nav>
      <button
        v-for="(t, i) in tabs"
        @click="go(i)"
        :class="{ active: tab === i }"
      >
        <component :is="icons[i]" />{{ t
        }}<b v-if="i === 4 && count">{{ count }}</b>
      </button>
    </nav>
    <div class="overlay" v-if="account" @click.self="account = false">
      <article class="stack">
        <div class="row between">
          <h3>{{ h.snap.home }}</h3>
          <button class="icon" aria-label="Schließen" @click="account = false">
            <X />
          </button>
        </div>
        <p>{{ Object.values(h.snap.members).join(" · ") }}</p>
        <button @click="createLink">Mitglied einladen</button
        ><template v-if="link"
          ><p>
            Einmaliger Link für ein neues Konto, 7 Tage gültig.
            <span v-if="!privateSite">Lokal nur auf diesem PC nutzbar.</span>
          </p>
          <input
            readonly
            :value="link"
            @focus="($event.target as HTMLInputElement).select()"
          /><button class="soft" @click="copy">Link kopieren</button></template
        ><button class="link" @click="h.logout"><LogOut /> Abmelden</button>
      </article>
    </div>
  </template>
  <div v-if="info" role="status" class="toast">{{ info }}</div>
</template>
