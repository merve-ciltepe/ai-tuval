# AI-Native Tuval

**YZM301 Bonus Ödevi** — Doğal dil (veya sesli komut) ile kişisel bileşenlerden oluşan, sürükle-bırak destekli ve kalıcı bir web tuvali.

- **Canlı Demo:** https://ai-tuval.vercel.app
- **Tanıtım Videosu:** `https://<video-linki>` *(Video eklenecek)*

---

## Ekran Görüntüleri

| Boş Tuval (İlk Giriş) | Dolu Tuval (4+ Kutu) |
| :---: | :---: |
| ![Boş Tuval](docs/empty-canvas.png) | ![Dolu Tuval](docs/filled-canvas.png) |

---

## Teknolojiler

- **Ön Yüz:** Vite + Düz JavaScript (framework yok) + `gridstack.js`
- **Sesli Giriş:** Web Speech API (`tr-TR`)
- **Sunucu / API:** Vercel Serverless Functions (`api/intent.js`)
- **Yapay Zekâ:** Google Gemini API (`GEMINI_MODEL=gemini-3.5-flash-lite`, `responseSchema`, `temperature: 0`, 8 sn zaman aşımı)
- **Hava Durumu:** Open-Meteo Geocoding & Forecast API (anahtarsız)
- **Kalıcılık:** Tarayıcı `localStorage` (`tuval:<kullanıcıadı>` ile kullanıcı bazlı ayrım)
- **Testler:** Vitest + jsdom, Playwright (`toHaveScreenshot`), Golden Set Eval (`scripts/eval.js`)

---

## Mimari

```mermaid
flowchart LR
  U["Kullanıcı (Metin / tr-TR Ses)"] --> C["İstemci (Vite + Vanilla JS + GridStack)"]
  C -- "POST /api/intent { prompt, today, existingWidget }" --> S["Vercel Serverless (api/intent.js)"]
  S -- "responseSchema + temperature=0 (8sn timeout)" --> G["Gemini API"]
  G -- "JSON Kutu Tanımı" --> S
  S -- "Sunucu Şema Doğrulama" --> C
  C -- "İstemci Şema Doğrulama + textContent Render" --> P["Önizleme: Saklayayım mı? (Evet / Hayır)"]
  P -- "Evet" --> LS["localStorage (tuval:<kullanıcıadı>)"]
  C -- "weather kutusu" --> OM["Open-Meteo API"]
```

### Güvenlik ve Tasarım İlkeleri
- **LLM Asla HTML/JS Üretmez:** Model yalnızca `SPEC.md` sözleşmesine uyan JSON kutu tanımı döner.
- **XSS Koruması:** Tüm metinler `textContent` ile DOM'a basılır; `link` bileşeninde yalnızca `http://` ve `https://` URL'leri kabul edilir.
- **Çift Taraflı Doğrulama:** Üretilen JSON hem sunucuda (`api/intent.js`) hem istemcide (`src/schema.js`) doğrulanır.
- **İstemci ID Üretimi:** Kutu `id`'leri `crypto.randomUUID()` ile yalnızca istemcide üretilir; LLM'den gelen olası `id` yok sayılır.

---

## Kurulum ve Yerel Çalıştırma

```bash
# 1. Bağımlılıkları yükleyin
npm install

# 2. Ortam değişkeni şablonunu kopyalayın ve GEMINI_API_KEY ekleyin
cp .env.example .env

# 3. Serverless API ile birlikte yerelde çalıştırın
npx vercel dev
```

---

## Testler ve Değerlendirme Sonuçları

### Birim ve Entegrasyon Testleri (Vitest)
```bash
npm test
```
- **Sonuç:** `4 test dosyası, 28/28 test geçti` (`stage1.test.js`, `stage2.test.js`, `stage3.test.js`, `stage3_fixes.test.js`).
- Kapsam: Kullanıcı ayrımı, boş tuval, `localStorage` kalıcılığı, 6 bileşen çizimi ve XSS koruması, sunucu/istemci şema doğrulama, mock LLM hata/zaman aşımı durumları.

### Görsel Regresyon Testi (Playwright)
```bash
npm run test:e2e
```
- Sabitlenmiş tuval ve saat durumu (`2026-12-18T12:00:00Z`) için `toHaveScreenshot` ile boş tuval ve 4 kutulu dolu tuval doğrulaması.

### Golden Set Değerlendirmesi ve Maliyet (`scripts/eval.js`)
```bash
# Yerel ölçüm
npm run eval

# Canlı adres üzerinden ölçüm
node scripts/eval.js --url https://ai-tuval.vercel.app
```
- **Detaylı Rapor:** [eval_report.md](eval_report.md)
- **Model:** `gemini-3.5-flash-lite` · **Yedek Model:** `gemini-3.1-flash-lite` (`GEMINI_FALLBACK_MODEL`) · (`10` örnek, istekler arası `4 sn` bekleme)

| Ölçüt | Yerel Ölçüm | Canlı Ölçüm (`https://ai-tuval.vercel.app`) |
| :--- | :---: | :---: |
| Şema Geçerliliği | `9/10 (%90)` | **`10/10 (%100)`** |
| Niyet / Type + Props Doğruluğu | `9/10 (%90)` | **`10/10 (%100)`** |
| Ortalama Yanıt Süresi | `2690 ms` | `4436 ms` |
| Sorgu Başı Yaklaşık Maliyet | `~$0.000049` | `~$0.000050` |

> `thinkingLevel: 'MINIMAL'` ve sade şema ile yerel ortalama yanıt süresi `2690 ms`'ye düşmüştür. Canlıda ise `429/502/503` retry ve `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` yedek model geçişi sayesinde doğruluk `%50`'den **`%100` (`10/10`)** seviyesine yükselmiştir.

---

## AI Ajan Beyanı

Bu proje geliştirme sürecinde **Google Deepmind Antigravity** yapay zekâ kodlama ajanı ile birlikte TDD (önce başarısız test, sonra geçen kod) yaklaşımı izlenerek geliştirilmiştir. Mimari kararlar, şema sınırları, güvenlik kontrolleri ve manuel tarayıcı doğrulamaları geliştirici tarafından yönlendirilip onaylanmıştır.
