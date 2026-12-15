import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import App from "./app/App.vue";
import "./styles/theme.css";
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/overview" },
    { path: "/overview", component: () => import("./pages/overview/Page.vue") },
    { path: "/explore", component: () => import("./pages/explore/Page.vue") },
    { path: "/exchange", component: () => import("./pages/exchange/Page.vue") },
  ],
});
createApp(App).use(createPinia()).use(router).mount("#app");
