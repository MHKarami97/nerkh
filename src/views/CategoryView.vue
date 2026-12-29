<script setup>
/**
 * One category's own page: every asset of that category in a single flat
 * grid — the same card layout as the home page, but scoped to one category
 * and always fully expanded — plus a local search box over that category.
 */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useMarketStore } from '../stores/market.js'
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_LABELS } from '../services/categories.js'
import CategorySection from '../components/CategorySection.vue'

const route = useRoute()
const store = useMarketStore()

const category = computed(() => route.params.category)
const query = ref('')

const label = computed(() => CATEGORY_LABELS[category.value] ?? 'دسته‌بندی')
const icon = computed(() => CATEGORY_ICONS[category.value] ?? CATEGORY_ICONS.other)
const accentColor = computed(() => CATEGORY_COLORS[category.value] ?? CATEGORY_COLORS.other)

const allAssets = computed(() => store.assetsByCategorySorted(category.value))
const filteredAssets = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allAssets.value
  return allAssets.value.filter(
    (asset) => asset.label.toLowerCase().includes(q) || asset.symbol.toLowerCase().includes(q),
  )
})
</script>

<template>
  <main class="category-page container">
    <div class="category-page__head" :style="{ '--accent': accentColor }">
      <h1 class="category-page__title">
        <span class="category-page__icon" aria-hidden="true">{{ icon }}</span>
        {{ label }}
        <span class="category-page__count">{{ allAssets.length.toLocaleString('fa-IR') }}</span>
      </h1>

      <input
        type="search"
        v-model="query"
        class="card category-page__search"
        :placeholder="`جستجو در ${label}...`"
        aria-label="جستجو در این دسته"
      />
    </div>

    <div v-if="filteredAssets.length" class="grid">
      <CategorySection :assets="filteredAssets" flat />
    </div>
    <p v-else class="category-page__empty card">
      {{ allAssets.length ? 'موردی با این نام در این دسته پیدا نشد.' : 'داده‌ای برای این دسته موجود نیست.' }}
    </p>
  </main>
</template>

<style scoped>
.category-page {
  flex: 1;
  padding-top: 16px;
  padding-bottom: 48px;
}

.category-page__head {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.category-page__title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.4;
}

.category-page__icon {
  width: 34px;
  height: 34px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1.05rem;
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}

.category-page__count {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}

.category-page__search {
  width: 100%;
  padding: 11px 15px;
  border: none;
  outline: none;
  color: var(--text);
  background: var(--bg-elevated);
}

.category-page .grid {
  margin-top: 16px;
}

.category-page__empty {
  margin-top: 16px;
  padding: 30px 16px;
  text-align: center;
  font-size: 0.9rem;
  color: var(--text-muted);
}
</style>
