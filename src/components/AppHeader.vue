<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMarketStore } from '../stores/market.js'
import ThemeToggle from './ThemeToggle.vue'

const store = useMarketStore()
const router = useRouter()
const route = useRoute()
const now = ref(Date.now())
let tickId = null

onMounted(() => {
  tickId = setInterval(() => { now.value = Date.now() }, 15_000)
})
onBeforeUnmount(() => clearInterval(tickId))

const isHome = computed(() => route.name === 'home')
const isAbout = computed(() => route.name === 'about')
const isFavorites = computed(() => route.name === 'favorites')
const updatedAgoLabel = computed(() => {
  if (!store.lastUpdatedAt) return '—'
  const diffSec = Math.max(0, Math.round((now.value - new Date(store.lastUpdatedAt).getTime()) / 1000))
  if (diffSec < 60) return 'چند لحظه پیش'
  return `${Math.round(diffSec / 60)} دقیقه پیش`
})

function goHome() {
  store.setSearch('')
  router.push({ name: 'home' })
}

function goAbout() {
  router.push({ name: 'about' })
}

function goFavorites() {
  router.push({ name: 'favorites' })
}
</script>

<template>
  <header class="container app-header">
    <div class="app-header__row">
      <button type="button" class="app-header__brand" @click="goHome" title="بازگشت به صفحه اصلی">
        <img src="/icons/icon-96.png" alt="نرخ" class="app-header__logo" />
        <h1 class="app-header__title">نرخ</h1>
      </button>

      <div v-if="isHome" class="app-header__search-wrap">
        <input
          type="search"
          :value="store.search"
          @input="store.setSearch($event.target.value)"
          placeholder="جستجوی ارز، طلا، سکه یا رمزارز..."
          class="card app-header__search"
        />
      </div>

      <div class="app-header__actions">
        <!-- Source order is reversed on purpose: the header is RTL, so the
             first child renders right-most. Reading left to right the buttons
             are خانه، علاقه‌مندی‌ها، درباره، تغییر تم. -->
        <ThemeToggle />

        <button
          v-if="!isAbout"
          type="button"
          class="icon-btn"
          title="درباره"
          aria-label="درباره"
          @click="goAbout"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5" />
            <path d="M12 8.2h.01" />
          </svg>
        </button>

        <button
          v-if="!isFavorites"
          type="button"
          class="icon-btn"
          title="علاقه‌مندی‌ها"
          aria-label="علاقه‌مندی‌ها"
          @click="goFavorites"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="m12 20-1.45-1.32C5.4 14 2 10.9 2 7.25A5.25 5.25 0 0 1 7.25 2 5.8 5.8 0 0 1 12 4.65 5.8 5.8 0 0 1 16.75 2 5.25 5.25 0 0 1 22 7.25c0 3.65-3.4 6.75-8.55 11.43L12 20Z"
            />
          </svg>
        </button>

        <button
          v-if="!isHome"
          type="button"
          class="icon-btn"
          title="بازگشت به صفحه اصلی"
          aria-label="بازگشت به صفحه اصلی"
          @click="goHome"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 10.5 12 4l8 6.5" />
            <path d="M6.5 10.5V20h11v-9.5" />
          </svg>
        </button>
      </div>
    </div>

    <div class="app-header__status">
      <span>{{ store.status === 'loading' ? 'در حال بروزرسانی…' : store.status === 'error' ? 'خطا در دریافت داده جدید (نمایش آخرین داده معتبر)' : 'بروز' }}</span>
      <span>· بروزرسانی خودکار هر ۱ دقیقه</span>
      <span>· آخرین بروزرسانی: {{ updatedAgoLabel }}</span>
    </div>
  </header>
</template>
