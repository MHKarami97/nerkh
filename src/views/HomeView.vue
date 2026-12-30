<script setup>
import { computed } from 'vue'
import { useMarketStore } from '../stores/market.js'
import { CATEGORY_LABELS } from '../services/categories.js'
import FavoritesBar from '../components/FavoritesBar.vue'
import CategoryBlock from '../components/CategoryBlock.vue'

/**
 * The favorites block steps aside once the query is long enough to be a real
 * search, so the freshest categories and their hits move up into view.
 */
const SEARCH_HIDE_FAVORITES_LENGTH = 3

const store = useMarketStore()

const categoriesWithData = computed(() =>
  store.categoryOrder.filter((category) => store.categoryHasAnyAsset(category))
)

const hasFavorites = computed(() => store.favoriteAssets.length > 0)
const hideFavorites = computed(() => store.search.trim().length >= SEARCH_HIDE_FAVORITES_LENGTH)
</script>

<template>
  <main class="container" style="flex: 1; padding-bottom: 48px;">
    <div v-if="hasFavorites" class="favorites-collapse" :class="{ 'is-hidden': hideFavorites }">
      <div class="favorites-collapse__inner">
        <FavoritesBar />
      </div>
    </div>

    <template v-for="category in categoriesWithData" :key="category">
      <h2 class="section-title">{{ CATEGORY_LABELS[category] }}</h2>
      <CategoryBlock :category="category" />
    </template>
  </main>
</template>

<style scoped>
.favorites-collapse {
  display: grid;
  grid-template-rows: 1fr;
  overflow: hidden;
  transition: grid-template-rows 0.38s cubic-bezier(0.4, 0, 0.2, 1);
}

.favorites-collapse.is-hidden {
  grid-template-rows: 0fr;
}

.favorites-collapse__inner {
  min-height: 0;
  overflow: hidden;
  transition: opacity 0.3s ease, transform 0.38s cubic-bezier(0.4, 0, 0.2, 1);
}

.favorites-collapse.is-hidden .favorites-collapse__inner {
  opacity: 0;
  transform: translateY(-8px);
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .favorites-collapse,
  .favorites-collapse__inner {
    transition: none;
  }
}
</style>
