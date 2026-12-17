import { createApp } from "vue";
import { createPinia } from "pinia";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./style.css";
import App from "./App.vue";
import { notify } from "./store";
const app = createApp(App);
app.config.errorHandler = (e: any) => {
  console.error(e);
  notify(e.message || "Etwas ist schiefgegangen.");
};
app.use(createPinia()).mount("#app");
