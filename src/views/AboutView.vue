<script setup>
/**
 * About page. Carries the author/site credits and the data-source note that
 * used to live in the site footer.
 */
const year = new Date().getFullYear()
const siteUrl = 'https://mhkarami97.ir'
const appUrl = 'https://nerkh.mhkarami97.ir'
</script>

<template>
  <main class="container about">
    <section class="card about__card">
      <header class="about__head">
        <img src="/icons/icon-96.png" alt="نرخ" class="about__logo" />
        <h1 class="about__title">درباره نرخ</h1>
      </header>

      <p class="about__text">
        نرخ قیمت لحظه‌ای ارز، طلا و سکه، رمزارز، کالاهای اساسی و خدمات را از منابع رسمی جمع می‌کند و
        در یک صفحه، همراه با نمودار روند قیمت هر آیتم، نمایش می‌دهد.
      </p>

      <dl class="about__meta">
        <div>
          <dt>سازنده</dt>
          <dd>محمدحسین کرمی</dd>
        </div>
        <div>
          <dt>وب‌سایت</dt>
          <dd>
            <a :href="siteUrl" target="_blank" rel="noopener noreferrer">mhkarami97.ir</a>
          </dd>
        </div>
        <div>
          <dt>نشانی اپ</dt>
          <dd>
            <a :href="appUrl" target="_blank" rel="noopener noreferrer">nerkh.mhkarami97.ir</a>
          </dd>
        </div>
      </dl>

      <p class="about__note">
        منبع دیتا: بانک مرکزی، سامانه سنا، سنجاق، خبرگزاری‌های رسمی، سازمان حمایت از مصرف‌کنندگان و
        شبکه تامین کنندگان دام و طیور در ایران
      </p>

      <p class="about__copy">© {{ year }} نرخ</p>
    </section>
  </main>
</template>

<style scoped>
.about {
  flex: 1;
  padding-top: 16px;
}

.about__card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
}

.about__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.about__logo {
  width: 40px;
  height: 40px;
  border-radius: 10px;
}

.about__title {
  margin: 0;
  font-size: 1.2rem;
}

.about__text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 2;
}

.about__meta {
  display: grid;
  gap: 8px;
  margin: 0;
}

.about__meta > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-elevated);
}

.about__meta dt {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.about__meta dd {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 600;
}

.about__meta a {
  color: var(--accent);
  text-decoration: none;
}

.about__meta a:hover {
  text-decoration: underline;
}

.about__note {
  margin: 0;
  font-size: 0.74rem;
  line-height: 1.9;
  color: var(--text-muted);
}

.about__copy {
  margin: 0;
  font-size: 0.74rem;
  color: var(--text-muted);
}
</style>
