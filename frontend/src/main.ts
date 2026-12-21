import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import App from "./app/App.vue";
import ExhibitionPage from "./components/ExhibitionPage.vue";
import "./styles/theme.css";
import "./styles/navigation.css";
import "./styles/research.css";
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/overview" },
    { path: "/overview", name: "overview", component: () => import("./pages/overview/Page.vue") },
    { path: "/explore", name: "explore", component: () => import("./pages/explore/Page.vue") },
    { path: "/exchange", name: "exchange", component: () => import("./pages/exchange/Page.vue") },
    { path: "/curated/exchange", name: "curated-exchange", component: ExhibitionPage },
    { path: "/research/explore", name: "research-explore", component: () => import("./pages/collection/Exhibition.vue") },
    { path: "/curated/explore", name: "curated-explore", component: ExhibitionPage },
    { path: "/workbench/overview", meta: { workbench: true }, component: () => import("./pages/overview/Page.vue") },
    { path: "/workbench/explore", meta: { workbench: true }, component: () => import("./pages/explore/Page.vue") },
    { path: "/workbench/exchange", meta: { workbench: true }, component: () => import("./pages/exchange/Page.vue") },
  ],
});
createApp(App).use(createPinia()).use(router).mount("#app");
