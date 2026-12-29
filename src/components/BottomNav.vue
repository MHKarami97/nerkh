<script setup>
/**
 * Bottom dock: a glassy, rounded bar with the main market shortcuts plus a
 * "بیشتر" chip that opens a sheet listing every category. Tapping a chip opens
 * that category's own page. Present on every viewport: a stacked chip row on
 * small screens, a compact horizontal pill on wider ones.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMarketStore } from '../stores/market.js'
import { CATEGORY, CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_LABELS } from '../services/categories.js'

const PRIMARY_CATEGORIES = [
  CATEGORY.CURRENCY,
  CATEGORY.GOLD_COIN,
  CATEGORY.OTHER_METALS,
  CATEGORY.CRYPTO,
]

const store = useMarketStore()
const router = useRouter()
const route = useRoute()

const dockCategories = computed(() => PRIMARY_CATEGORIES.filter((category) => store.categoryHasAnyAsset(category)))
const allCategories = computed(() =>
  store.categoryOrder.filter((category) => store.categoryHasAnyAsset(category)),
)
const activeCategory = computed(() => (route.name === 'category' ? route.params.category : null))
const isMoreActive = computed(
  () => Boolean(activeCategory.value) && !PRIMARY_CATEGORIES.includes(activeCategory.value),
)

const isSheetOpen = ref(false)

function openCategory(category) {
  isSheetOpen.value = false
  router.push({ name: 'category', params: { category } })
}

function toggleSheet() {
  isSheetOpen.value = !isSheetOpen.value
}

function closeSheet() {
  isSheetOpen.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape') closeSheet()
}

function accentOf(category) {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS.other
}

function iconOf(category) {
  return CATEGORY_ICONS[category] || CATEGORY_ICONS.other
}

watch(() => route.fullPath, closeSheet)
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <nav class="bottom-nav" aria-label="دسته‌بندی‌ها">
    <div class="bottom-nav__bar">
      <button
        v-for="category in dockCategories"
        :key="category"
        type="button"
        class="bottom-nav__item"
        :class="{ 'is-active': activeCategory === category }"
        :aria-current="activeCategory === category ? 'page' : undefined"
        :style="{ '--chip-accent': accentOf(category) }"
        @click="openCategory(category)"
      >
        <span class="bottom-nav__icon" aria-hidden="true">{{ iconOf(category) }}</span>
        <span class="bottom-nav__label">{{ CATEGORY_LABELS[category] }}</span>
      </button>

      <button
        type="button"
        class="bottom-nav__item bottom-nav__item--more"
        :class="{ 'is-active': isMoreActive || isSheetOpen }"
        :aria-expanded="isSheetOpen"
        aria-haspopup="dialog"
        @click="toggleSheet"
      >
        <span class="bottom-nav__icon" aria-hidden="true">⋯</span>
        <span class="bottom-nav__label">بیشتر</span>
      </button>
    </div>

    <Transition name="sheet">
      <div v-if="isSheetOpen" class="bottom-nav__sheet">
        <button type="button" class="bottom-nav__backdrop" aria-label="بستن فهرست" @click="closeSheet"></button>
        <div class="bottom-nav__panel" role="dialog" aria-modal="true" aria-label="همه دسته‌بندی‌ها">
          <header class="bottom-nav__panel-head">
            <p class="bottom-nav__panel-title">همه دسته‌بندی‌ها</p>
            <button type="button" class="icon-btn" aria-label="بستن" @click="closeSheet">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div class="bottom-nav__grid">
            <button
              v-for="category in allCategories"
              :key="category"
              type="button"
              class="bottom-nav__cell"
              :class="{ 'is-active': activeCategory === category }"
              :style="{ '--chip-accent': accentOf(category) }"
              @click="openCategory(category)"
            >
              <span class="bottom-nav__cell-icon" aria-hidden="true">{{ iconOf(category) }}</span>
              <span class="bottom-nav__cell-label">{{ CATEGORY_LABELS[category] }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: fixed;
  inset: auto 0 0 0;
  z-index: 40;
  padding: 0 12px calc(10px + env(safe-area-inset-bottom));
  pointer-events: none;
}

.bottom-nav__bar {
  display: flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  margin: 0 auto;
  padding: 7px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  -webkit-backdrop-filter: blur(18px) saturate(1.5);
  backdrop-filter: blur(18px) saturate(1.5);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
  pointer-events: auto;
}

.bottom-nav__item {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 58px;
  padding: 6px 9px;
  border: none;
  border-radius: 15px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.bottom-nav__item.is-active {
  color: #fff;
  background: linear-gradient(
    180deg,
    var(--chip-accent, var(--accent)),
    color-mix(in srgb, var(--chip-accent, var(--accent)) 65%, #000)
  );
  box-shadow: 0 6px 16px color-mix(in srgb, var(--chip-accent, var(--accent)) 40%, transparent);
}

.bottom-nav__item--more.is-active {
  --chip-accent: var(--accent);
}

.bottom-nav__item:active {
  transform: scale(0.94);
}

.bottom-nav__icon {
  font-size: 1.12rem;
  line-height: 1;
}

.bottom-nav__label {
  font-size: 0.66rem;
  font-weight: 600;
  white-space: nowrap;
}

/* Sheet: bottom sheet on small screens, centered dialog on wide ones. */
.bottom-nav__sheet {
  position: fixed;
  inset: 0;
  z-index: 45;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  pointer-events: auto;
}

.bottom-nav__backdrop {
  position: absolute;
  inset: 0;
  padding: 0;
  border: none;
  background: rgba(0, 0, 0, 0.55);
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
  cursor: pointer;
}

.bottom-nav__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-height: 72vh;
  padding: 14px 14px calc(16px + env(safe-area-inset-bottom));
  border: 1px solid var(--border);
  border-radius: 22px 22px 0 0;
  background: var(--bg-elevated);
  box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.4);
}

.bottom-nav__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.bottom-nav__panel-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
}

.bottom-nav__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  overflow-y: auto;
}

.bottom-nav__cell {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  text-align: start;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.bottom-nav__cell.is-active {
  border-color: color-mix(in srgb, var(--chip-accent, var(--accent)) 55%, transparent);
  background: color-mix(in srgb, var(--chip-accent, var(--accent)) 16%, var(--card));
}

.bottom-nav__cell-icon {
  font-size: 1.05rem;
  line-height: 1;
}

.bottom-nav__cell-label {
  min-width: 0;
  overflow-wrap: anywhere;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.22s ease;
}

.sheet-enter-active .bottom-nav__panel,
.sheet-leave-active .bottom-nav__panel {
  transition: transform 0.22s ease;
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .bottom-nav__panel,
.sheet-leave-to .bottom-nav__panel {
  transform: translateY(16px);
}

@media (min-width: 641px) {
  .bottom-nav__bar {
    gap: 3px;
    padding: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--bg-elevated) 82%, transparent);
    box-shadow: 0 12px 34px rgba(0, 0, 0, 0.35);
  }

  .bottom-nav__item {
    flex-direction: row;
    gap: 7px;
    min-width: 0;
    padding: 8px 14px;
    border-radius: 999px;
  }

  .bottom-nav__item:hover {
    color: var(--text);
    background: var(--card-hover);
  }

  .bottom-nav__item.is-active:hover {
    color: #fff;
  }

  .bottom-nav__icon {
    font-size: 1rem;
  }

  .bottom-nav__label {
    font-size: 0.8rem;
  }

  .bottom-nav__sheet {
    align-items: center;
  }

  .bottom-nav__panel {
    width: min(560px, 92vw);
    max-height: 78vh;
    padding-bottom: 16px;
    border-radius: 22px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
  }

  .bottom-nav__cell:hover {
    background: var(--card-hover);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bottom-nav__item:active {
    transform: none;
  }

  .sheet-enter-active,
  .sheet-leave-active,
  .sheet-enter-active .bottom-nav__panel,
  .sheet-leave-active .bottom-nav__panel {
    transition: none;
  }
}
</style>
