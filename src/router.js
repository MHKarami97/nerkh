import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import CategoryView from './views/CategoryView.vue'
import FavoritesView from './views/FavoritesView.vue'
import AssetDetailView from './views/AssetDetailView.vue'
import AboutView from './views/AboutView.vue'
import { CATEGORY_LABELS } from './services/categories.js'

var DEFAULT_TITLE = 'نرخ | قیمت لحظه‌ای دلار، طلا، سکه، رمزارز و کالاهای اساسی'

// Hash-based history (#/asset/xyz) is used deliberately: GitHub Pages is
// pure static hosting with no server-side rewrite rules, so a normal
// history-mode route would 404 on a hard refresh of a deep link. Hash
// routing needs zero extra server configuration.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/category/:category', name: 'category', component: CategoryView },
    { path: '/favorites', name: 'favorites', component: FavoritesView },
    { path: '/asset/:symbol', name: 'asset-detail', component: AssetDetailView },
    { path: '/about', name: 'about', component: AboutView },
  ],
  // Always start a new page at the top instead of keeping whatever scroll
  // position the previous page was at.
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || { top: 0 }
  },
})

router.afterEach((to) => {
  if (to.name === 'asset-detail' && to.params.symbol) {
    document.title = `جزئیات نرخ ${String(to.params.symbol)} | نرخ`
  } else if (to.name === 'category' && to.params.category) {
    document.title = `دسته ${CATEGORY_LABELS[to.params.category] ?? ''} | نرخ`
  } else if (to.name === 'about') {
    document.title = 'درباره | نرخ'
  } else if (to.name === 'favorites') {
    document.title = 'علاقه‌مندی‌ها | نرخ'
  } else {
    document.title = DEFAULT_TITLE
  }
})
