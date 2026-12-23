# AI-Native Tuval · Öğrenci Komuta Merkezi

**YZM301 Bonus Ödevi** — Doğal dil (veya sesli komut) ile kişisel bileşenlerden oluşan, konuşarak düzenlenebilen, temalanabilir, sürükle-bırak destekli ve kalıcı bir öğrenci komuta merkezi.

- **Canlı Demo:** https://ai-tuval.vercel.app
- **Tanıtım Videosu:** `https://<video-linki>` *(Video eklenecek)*

---

## Ekran Görüntüleri

| Boş Tuval (İlk Giriş) | Dolu Tuval — Açık Tema (`gündüz`) |
| :---: | :---: |
| ![Boş Tuval](docs/empty-canvas.png) | ![Dolu Tuval (Gündüz)](docs/filled-canvas.png) |

| Dolu Tuval — Koyu Tema (`gece`) | Konuşarak Düzenleme Önizlemesi |
| :---: | :---: |
| ![Dolu Tuval (Gece)](docs/filled-canvas-dark.png) | ![Komut Önizlemesi](docs/command-preview.png) |

---

## Neden Özgün?

1. **Decision-Not-Generate Mimarisi:** LLM asla ham HTML, CSS veya JavaScript üretmez; yalnızca `SPEC.md` sözleşmesine ve `responseSchema` kısıtlarına uyan yapısal JSON kararları döner. Sunucu (`api/intent.js`) ve istemci (`src/schema.js`) çift taraflı doğrulama yapar; tüm metinler `textContent` ile basılır.
2. **Konuşarak Düzenleme (Conversational Canvas Control):** Kullanıcı yalnızca yeni kutu oluşturmakla kalmaz; tuvaldeki mevcut kutuları doğal dille **taşıyabilir (`move`)**, **boyutlandırabilir (`resize`)**, **düzenleyebilir (`edit`)** ve **silebilir (`delete`)**. Hedef kutu `responseSchema` içinde yalnızca tuvaldeki mevcut kutu `id`lerinden oluşan `enum` ile sınırlandırılır (halüsinasyon/uydurma `id` sunucuda 502 ile reddedilir). Her eylem öncesi **"Bunu yapayım mı?"** onayı istenir; belirsiz hedeflerde **"Hangi kutuyu kastettin?"** diyerek adayları sunar.
3. **Tema Kataloğu ve Kullanıcı Bazlı Kalıcılık:** `gündüz`, `gece`, `pastel`, `okyanus`, `gün-batımı` ve `odak` temaları hem üst çubuktan elle hem de *"Gece temasına geç"* gibi doğal dil komutlarıyla (`action: "theme"`) değiştirilebilir. Seçilen tema `localStorage` üzerinde kullanıcı bazlı (`tuval:theme:<kullanıcıadı>`) saklanır.

---

## İş Modeli

Öğrencilere ücretsiz; üniversite kulüpleri ve kampüs işletmeleri, kullanıcı isterse eklenebilen "etkinlik kutuları" için ücret öder; kutular asla kendiliğinden eklenmez.

---

## Komut Örnekleri

| Komut Türü (`action`) | Örnek Kullanıcı İsteği | Beklenen Davranış |
| :--- | :--- | :--- |
| `create` | *"3 gün sonraki final sınavıma geri sayım koy"* | `countdown` kutusu üretir, **"Saklayayım mı?"** onayı ister |
| `edit` | *"geri sayıma ilerleme çubuğu ekle"* | Seçili/hedef kutuyu aynı `id` ile günceller |
| `move` | *"İstanbul saatini sağ üste taşı"* | Hedef `id`'yi `sağ-üst` konumuna taşır (**"Bunu yapayım mı?"**) |
| `resize` | *"Yapılacaklar kutusunu büyüt"* | Hedef kutuyu büyütür |
| `delete` | *"Market Listesi kutusunu sil"* | Hedef kutuyu onay sonrası tuvalden kaldırır |
| `theme` | *"Gece temasına geç"* | Tuval temasını `gece` olarak önizler ve uygular |
| Belirsiz hedef | *"Not kutusunu sil"* (2 not kutusu varken) | `ambiguous: true` döner, **"Hangi kutuyu kastettin?"** sorar |
| `unsupported` | *"Bana klasik müzik çal"* | Desteklenen yetenekleri listeleyen Türkçe mesaj döner |

---

## Teknolojiler

- **Ön Yüz:** Vite + Düz JavaScript (framework yok) + `gridstack.js`
- **Sesli Giriş:** Web Speech API (`tr-TR`)
- **Sunucu / API:** Vercel Serverless Functions (`api/intent.js`)
- **Yapay Zekâ:** Google Gemini API (`GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite`, `responseSchema`, `temperature: 0`, `thinkingLevel: MINIMAL`, 8 sn zaman aşımı)
- **Hava Durumu:** Open-Meteo Geocoding & Forecast API (anahtarsız)
- **Kalıcılık:** Tarayıcı `localStorage` (`tuval:<kullanıcıadı>` ve `tuval:theme:<kullanıcıadı>`)
- **Testler:** Vitest + jsdom, Playwright (`toHaveScreenshot`), Golden Set Eval (`scripts/eval.js`)

---

## Mimari

```mermaid
flowchart LR
  U["Kullanıcı (Metin / tr-TR Ses / Tema Seçici)"] --> C["İstemci (Vite + Vanilla JS + GridStack)"]
  C -- "POST /api/intent { prompt, today, existingWidget, widgets }" --> S["Vercel Serverless (api/intent.js)"]
  S -- "responseSchema (targetId enum + action + theme) + 8sn timeout" --> G["Gemini API (3.5-flash-lite + fallback 3.1)"]
  G -- "JSON Karar (create/edit/move/resize/delete/theme)" --> S
  S -- "Sunucu Şema & targetId Doğrulama" --> C
  C -- "İstemci Doğrulama + textContent Render" --> P{"Onay / Belirsiz Hedef"}
  P -- "Saklayayım mı? / Bunu yapayım mı? -> Evet" --> LS["localStorage (tuval:user & tuval:theme:user)"]
  P -- "ambiguous: true" --> Q["Hangi kutuyu kastettin?"]
  C -- "weather kutusu" --> OM["Open-Meteo API"]
```

### Güvenlik İlkeleri
- **LLM Asla HTML/JS Üretmez:** Model yalnızca `SPEC.md` sözleşmesine uyan JSON kararları döner.
- **XSS Koruması:** Tüm metinler `textContent` ile DOM'a basılır; `link` bileşeninde yalnızca `http://` ve `https://` URL'leri kabul edilir.
- **Çift Taraflı Doğrulama:** Üretilen JSON hem sunucuda (`api/intent.js`) hem istemcide (`src/schema.js`) doğrulanır.
- **İstemci ID Üretimi:** Kutu `id`'leri `crypto.randomUUID()` ile yalnızca istemcide üretilir; `targetId` ise yalnızca mevcut kutu `id`lerinden seçilebilir.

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
- **Sonuç:** `8 test dosyası, 53/53 test geçti` (`stage1.test.js`, `stage2.test.js`, `stage3.test.js`, `stage3_fixes.test.js`, `intent_resilience.test.js`, `stageA_commands.test.js`, `stageB_themes_ui.test.js`, `stageC_golden_schema.test.js`).
- **Kapsam:** Kullanıcı ayrımı, boş tuval, `localStorage` kalıcılığı, 6 bileşen çizimi ve XSS koruması, sunucu/istemci şema doğrulama, mock LLM hata/retry/yedek model testleri, konuşarak düzenleme (`move`, `resize`, `delete`, `edit`, belirsiz hedef), tema kataloğu ve `golden.json` şema doğrulaması (API çağırmadan).

### Görsel Regresyon Testi (Playwright)
```bash
npm run test:e2e
```
- Sabitlenmiş tuval ve saat durumu (`2026-12-18T12:00:00Z`) için `toHaveScreenshot` ile `empty-canvas.png`, `filled-canvas.png` (`gündüz`), `filled-canvas-dark.png` (`gece`) ve `command-preview.png` (mock `/api/intent` ile komut önizlemesi) doğrulaması.

### Golden Set Değerlendirmesi (`scripts/eval.js` & `tests/golden.json`)
```bash
# Yerel ölçüm
npm run eval

# Canlı adres üzerinden ölçüm
node scripts/eval.js --url https://ai-tuval.vercel.app
```
- **Golden Set:** `tests/golden.json` **16 örnek** içerir (`create`, `edit`, `move`, `resize`, `delete`, `theme`, `unsupported`, belirsiz hedef ve olmayan kutu). `scripts/eval.js` şema geçerliliğinin yanında **`action` ve `targetId` (hedef) doğruluğunu** da ölçer.
- **Canlı Ölçüm (`https://ai-tuval.vercel.app`, 16 Örnek — [eval_report.md](eval_report.md)):**
  - **Şema Geçerliliği:** **`16/16 (%100)`**
  - **Action Doğruluğu:** **`15/16 (%94)`**
  - **Hedef (`targetId` / `ambiguous`) Doğruluğu:** **`16/16 (%100)`**
  - **Genel Niyet + Parametre Doğruluğu:** **`15/16 (%94)`**
  - **Ortalama Yanıt Süresi:** **`2127 ms`** · **Sorgu Başı Maliyet:** `~$0.000062`
  - **Bilinen Sınırlama / Güvenli Davranış (`g16`):** Tuvalde olmayan bir kutuyu silme isteğinde (`"Müzik çalar kutusunu sil"`) model `delete(null)` yerine `unsupported` döndürmüş ve hiçbir kutuya dokunmamıştır; kullanıcıya desteklenen komutlar mesajı gösterilerek güvenli şekilde işlem reddedilmiştir.

---

## AI Ajan Beyanı

Bu proje geliştirme sürecinde **Google Deepmind Antigravity** yapay zekâ kodlama ajanı ile birlikte TDD (önce başarısız test, sonra geçen kod) yaklaşımı izlenerek geliştirilmiştir. Mimari kararlar, şema sınırları, güvenlik kontrolleri ve manuel tarayıcı doğrulamaları geliştirici tarafından yönlendirilip onaylanmıştır.
