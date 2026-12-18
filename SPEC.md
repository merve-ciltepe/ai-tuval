# AI-Native Tuval — Teknik Şartname (SPEC.md)

## 1. Genel Mimari ve Güvenlik İlkeleri

- **Yığın:** Vite + düz JavaScript (framework yok) + `gridstack.js` + Vercel Serverless Functions (`api/intent.js`).
- **Yapay Zekâ Sınırı:** LLM (`GEMINI_MODEL=gemini-3.5-flash-lite`, `temperature: 0`, zaman aşımı `8 sn`) **asla HTML veya JavaScript üretmez**. Yalnızca aşağıdaki JSON sözleşmesine uyan bir kutu tanımı döner.
- **XSS Koruması:** İstemci tarafındaki hazır bileşenler tüm LLM metinlerini yalnızca `textContent` ile DOM'a yazar; `innerHTML` ile kullanıcı/LLM metni basılmaz. `link` bileşeninde yalnızca `http://` ve `https://` URL'leri kabul edilir.
- **Çift Taraflı Doğrulama:** Üretilen JSON kutu tanımı **hem sunucuda (`api/intent.js`) hem istemcide** şema doğrulamasından geçirilir. Şemaya uymayan çıktı reddedilir ve kullanıcıya Türkçe hata mesajı gösterilir.
- **Gizli Anahtarlar:** `GEMINI_API_KEY` yalnızca yerel `.env` dosyasında ve Vercel ortam değişkenlerinde bulunur; istemci koduna veya repoya asla yazılmaz.

---

## 2. JSON Sözleşmesi (`POST /api/intent`)

### 2.1 İstek Gövdesi (Request)

```json
{
  "prompt": "3 gün sonraki final sınavıma geri sayım koy",
  "today": "2026-12-18",
  "existingWidget": null
}
```

| Alan | Tip | Zorunlu | Açıklama |
| :--- | :--- | :--- | :--- |
| `prompt` | `string` | Evet | Kullanıcının doğal dil isteği (1–500 karakter). |
| `today` | `string` | Evet | İstemcinin yerel tarihi (`YYYY-MM-DD`). Göreli tarihlerin ("3 gün sonra", "yarın") doğru hesaplanması için modele iletilir. |
| `existingWidget` | `object \| null` | Hayır | Düzenleme modunda seçili kutunun mevcut tanımı (`{ id, type, title, props, w, h }`). Yeni kutu oluşturmada `null`. |

### 2.2 Yanıt Gövdesi (Response)

**Desteklenen niyet (`200 OK`):**

```json
{
  "supported": true,
  "widget": {
    "type": "countdown",
    "title": "Final Sınavı",
    "props": {
      "targetDate": "2026-12-21T09:00:00",
      "showProgress": false
    },
    "w": 3,
    "h": 2
  },
  "message": null
}
```

**Desteklenmeyen niyet (`200 OK`):**

```json
{
  "supported": false,
  "widget": null,
  "message": "Bunu henüz yapamıyorum, şunları yapabilirim: not, yapılacaklar listesi, geri sayım, saat, bağlantı listesi ve hava durumu."
}
```

### 2.3 Kutu Tanımı Alanları

| Alan | Tip | Kısıtlar | Açıklama |
| :--- | :--- | :--- | :--- |
| `type` | `string` | `"note" \| "todo" \| "countdown" \| "clock" \| "link" \| "weather"` | Bileşen kataloğundaki sabit tiplerden biri. |
| `title` | `string` | 1–80 karakter | Kutu başlığı. |
| `props` | `object` | Bileşen tipine göre şemalı | Bileşene özgü yapılandırma verisi. |
| `w` | `integer` | `1 <= w <= 12` | GridStack sütun genişliği (12 sütunlu ızgara). |
| `h` | `integer` | `1 <= h <= 8` | GridStack satır yüksekliği. |

> **Not:** Kutu `id`'sini LLM değil, **istemci üretir (`crypto.randomUUID()`)**. LLM yanıtından gelebilecek olası bir `id` alanı yok sayılır. `x` ve `y` alanları da istemci/GridStack tarafından yönetilir; düzenleme modunda seçili kutunun mevcut `id`, `x` ve `y` değerleri korunur.

---

## 3. Bileşen Kataloğu ve `props` Şemaları

### 3.1 `note` — Not Kutusu
Serbest metin notu gösterir.
- `props`:
  - `content` (`string`, zorunlu, 1–2000 karakter): Not metni.
  - `color` (`string`, opsiyonel): `"default" | "yellow" | "blue" | "green" | "pink"` (varsayılan: `"default"`).
- Varsayılan boyut: `w: 3, h: 2`.

### 3.2 `todo` — Yapılacaklar Listesi
İşaretlenebilir görev maddeleri içerir; işaret durumu `localStorage`'da kalıcıdır.
- `props`:
  - `items` (`Array<object>`, zorunlu, 1–30 öğe):
    - `text` (`string`, zorunlu, 1–200 karakter): Görev metni.
    - `done` (`boolean`, zorunlu): Tamamlanma durumu (varsayılan: `false`).
- Varsayılan boyut: `w: 3, h: 3`.

### 3.3 `countdown` — Geri Sayım
Hedef tarih/saate kalan süreyi canlı gösterir; isteğe bağlı ilerleme çubuğu destekler.
- `props`:
  - `targetDate` (`string`, zorunlu): Geçerli ISO 8601 tarih veya tarih-saat (`YYYY-MM-DD` veya `YYYY-MM-DDTHH:mm:ss`).
  - `showProgress` (`boolean`, opsiyonel): İlerleme çubuğu gösterilsin mi (varsayılan: `false`).
  - `startDate` (`string`, opsiyonel): İlerleme çubuğu için başlangıç ISO tarihi (belirtilmezse kutunun oluşturulma anı kullanılır).
- Varsayılan boyut: `w: 3, h: 2`.

### 3.4 `clock` — Saat
Belirtilen IANA saat dilimi için canlı dijital saat gösterir.
- `props`:
  - `timezone` (`string`, zorunlu): Geçerli IANA saat dilimi (`Intl.DateTimeFormat` ile doğrulanır, ör. `"Europe/Istanbul"`, `"Asia/Tokyo"`).
  - `label` (`string`, opsiyonel, maks. 60 karakter): Şehir/etiket adı.
  - `format24h` (`boolean`, opsiyonel): 24 saat biçimi (varsayılan: `true`).
- Varsayılan boyut: `w: 2, h: 2`.

### 3.5 `link` — Bağlantı Listesi
Tıklanabilir yer imi / bağlantı listesi gösterir.
- `props`:
  - `links` (`Array<object>`, zorunlu, 1–20 öğe):
    - `label` (`string`, zorunlu, 1–80 karakter): Bağlantı metni.
    - `url` (`string`, zorunlu): Yalnızca `http://` veya `https://` ile başlayan geçerli URL.
- Varsayılan boyut: `w: 3, h: 2`.

### 3.6 `weather` — Hava Durumu
Anahtarsız **Open-Meteo** Geocoding + Forecast API kullanarak şehir adına göre anlık sıcaklık ve hava durumu bilgisi gösterir.
- `props`:
  - `city` (`string`, zorunlu, 1–100 karakter): Şehir adı (ör. `"İstanbul"`, `"Ankara"`).
  - `unit` (`string`, opsiyonel): `"celsius" | "fahrenheit"` (varsayılan: `"celsius"`).
- Varsayılan boyut: `w: 3, h: 2`.

---

## 4. Hata Mesajları (Z9)

Tüm hata durumlarında uygulama çökmez ve kullanıcıya aşağıdaki anlaşılır Türkçe mesajlar gösterilir:

| Durum | HTTP / Kaynak | Kullanıcıya Gösterilen Mesaj |
| :--- | :--- | :--- |
| Boş / geçersiz kullanıcı isteği | `400` / İstemci | `"Lütfen ne eklemek istediğinizi yazın."` |
| Desteklenmeyen niyet | `200` (`supported: false`) | `"Bunu henüz yapamıyorum, şunları yapabilirim: not, yapılacaklar listesi, geri sayım, saat, bağlantı listesi ve hava durumu."` |
| Zaman aşımı (> 8 sn) | `504` / `AbortError` | `"İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin."` |
| API / ağ / sunucu hatası | `500` / `502` / `fetch` | `"Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin."` |
| Şema / JSON doğrulama hatası | Sunucu veya İstemci | `"Üretilen kutu tanımı beklenen formata uymuyor. İsteğinizi biraz daha açık yazarak tekrar deneyin."` |
| Hava durumu veri hatası | Open-Meteo API | `"Hava durumu bilgisi alınamadı. Şehir adını kontrol edip tekrar deneyin."` |
| Sesli giriş desteklenmiyor | Web Speech API | `"Tarayıcınız sesli girişi desteklemiyor. Yazarak devam edebilirsiniz."` |

---

## 5. Zorunlu Özellikler (Z1–Z9) Eşlemesi

| Kod | Özellik | Uygulama Karşılığı |
| :--- | :--- | :--- |
| **Z1** | Giriş ve kullanıcı ayrımı | Kullanıcı adı ile yerel oturum (`tuval:session`). Her kullanıcının tuvali `localStorage` üzerinde `tuval:<kullanıcıadı>` anahtarında saklanır. Çıkış butonu mevcuttur. |
| **Z2** | Boş tuval | Yeni bir kullanıcı ilk kez giriş yaptığında tuval tamamen boş gelir; hazır/örnek kutu yoktur. |
| **Z3** | Niyetten kutu + sesli giriş | Metin kutusundan `POST /api/intent` çağrısı ile kutu tanımı üretilir. Web Speech API (`lang = "tr-TR"`) ile sesli giriş desteklenir. |
| **Z4** | Önizleme + "Saklayayım mı?" | Üretilen kutu tuvalde/önizleme alanında gösterilir; **"Saklayayım mı?"** sorusuyla **Evet** (tuvale sabitlenir) / **Hayır** (iptal edilir) seçenekleri sunulur. |
| **Z5** | Pin, sürükle, boyutlandır | `gridstack.js` ızgarası üzerinde sürükle-bırak konumlandırma ve köşeden yeniden boyutlandırma. |
| **Z6** | Düzenle ve sil | Seçili kutuya yeni istek gönderildiğinde `existingWidget` sunucuya iletilir; aynı `id` ile güncellenmiş tanım önizleme + onay akışından geçer. Her kutuda Sil butonu bulunur. |
| **Z7** | Kalıcılık | Kutuların `id`, `type`, `title`, `props`, `x`, `y`, `w`, `h` bilgileri `localStorage`'a yazılır; sayfa yenileme ve tekrar girişte aynı yerde ve boyutta yüklenir. |
| **Z8** | Canlı yayın | Vercel üzerinde dağıtım; `api/intent.js` serverless fonksiyonu (`GEMINI_MODEL=gemini-3.5-flash-lite`, `responseSchema`, `temperature: 0`, 8 sn timeout). |
| **Z9** | Güvenli hata yönetimi | Sunucu ve istemci şema doğrulaması, 8 sn zaman aşımı, bozuk JSON veya ağ hatasında çökmeden Türkçe hata bildirimi. |
