<script setup>
/**
 * Favorites page: every starred asset in one flat grid — the same card
 * layout as the home page's favorites section, scoped to favorites only,
 * plus a local search box. Assets keep the order in which they were starred.
 */
import { computed, ref } from 'vue'
import { useMarketStore } from '../stores/market.js'
import CategorySection from '../components/CategorySection.vue'

const store = useMarketStore()
const query = ref('')

const allAssets = computed(() => store.favoriteAssets)
const filteredAssets = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allAssets.value
  return allAssets.value.filter(
    (asset) => asset.label.toLowerCase().includes(q) || asset.symbol.toLowerCase().includes(q),
  )
})
</script>

<template>
  <main class="favorites-page container">
    <div class="favorites-page__head">
      <h1 class="favorites-page__title">
        <span class="favorites-page__icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="m12 20-1.45-1.32C5.4 14 2 10.9 2 7.25A5.25 5.25 0 0 1 7.25 2 5.8 5.8 0 0 1 12 4.65 5.8 5.8 0 0 1 16.75 2 5.25 5.25 0 0 1 22 7.25c0 3.65-3.4 6.75-8.55 11.43L12 20Z"
            />
          </svg>
        </span>
        <span class="favorites-page__label">علاقه‌مندی‌ها</span>
        <span class="favorites-page__count">{{ allAssets.length.toLocaleString('fa-IR') }}</span>
      </h1>

      <input
        type="search"
        v-model="query"
        class="card favorites-page__search"
        placeholder="جستجو در علاقه‌مندی‌ها..."
        aria-label="جستجو در علاقه‌مندی‌ها"
      />
    </div>

    <div v-if="filteredAssets.length" class="grid">
      <CategorySection :assets="filteredAssets" flat />
    </div>
    <p v-else class="favorites-page__empty card">
      {{
        allAssets.length
          ? 'موردی با این نام در علاقه‌مندی‌ها پیدا نشد.'
          : 'هنوز آیتمی به علاقه‌مندی‌ها اضافه نکرده‌اید. در صفحهٔ اصلی روی قلب کارت‌ها بزنید.'
      }}
    </p>
  </main>
</template>

<style scoped>
.favorites-page {
  flex: 1;
  padding-top: 16px;
  padding-bottom: 48px;
}

.favorites-page__head {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.favorites-page__title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.4;
}

.favorites-page__label {
  background: linear-gradient(90deg, var(--fav-from), var(--fav-to));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-weight: 800;
}

.favorites-page__icon {
  width: 34px;
  height: 34px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--fav-from);
  background: color-mix(in srgb, var(--fav-from) 16%, transparent);
}

.favorites-page__count {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--fav-from);
  background: color-mix(in srgb, var(--fav-from) 14%, transparent);
}

.favorites-page__search {
  width: 100%;
  padding: 11px 15px;
  border: none;
  outline: none;
  color: var(--text);
  background: var(--bg-elevated);
}

.favorites-page .grid {
  margin-top: 16px;
}

.favorites-page__empty {
  margin-top: 16px;
  padding: 30px 16px;
  text-align: center;
  font-size: 0.9rem;
  line-height: 1.9;
  color: var(--text-muted);
}
</style>
