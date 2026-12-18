# AI-Native Tuval — Golden Set Değerlendirme Raporu

- **Tarih:** 2026-12-18
- **Hedef:** Yerel (`api/intent.js`)
- **Model:** `gemini-3.5-flash-lite`
- **Toplam Örnek:** 10
- **Şema Geçerliliği:** 9/10 (%90)
- **Niyet / Type + Props Doğruluğu:** 9/10 (%90)
- **Ortalama Yanıt Süresi:** 2690 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000048 (tahmini ~400 token/sorgu)

| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| g1 | `countdown` | `countdown` | ✅ | ✅ | 1185 | - |
| g2 | `todo` | `hata` | ❌ | ❌ | 8010 | HTTP 504: İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin. |
| g3 | `weather` | `weather` | ✅ | ✅ | 1393 | - |
| g4 | `clock` | `clock` | ✅ | ✅ | 5226 | - |
| g5 | `note` | `note` | ✅ | ✅ | 2250 | - |
| g6 | `link` | `link` | ✅ | ✅ | 1747 | - |
| g7 | `weather` | `weather` | ✅ | ✅ | 1241 | - |
| g8 | `clock` | `clock` | ✅ | ✅ | 3107 | - |
| g9 | `countdown` | `countdown` | ✅ | ✅ | 1169 | - |
| g10 | `unsupported` | `unsupported` | ✅ | ✅ | 1572 | - |

---

## Canlı Ölçüm (https://ai-tuval.vercel.app)

- **Tarih:** 2026-12-18
- **Hedef:** `https://ai-tuval.vercel.app/api/intent`
- **Birincil Model:** `gemini-3.5-flash-lite` (`GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` aktif)
- **Toplam Örnek:** 10
- **Şema Geçerliliği:** 10/10 (%100)
- **Niyet / Type + Props Doğruluğu:** 10/10 (%100)
- **Ortalama Yanıt Süresi:** 4436 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000050 (tahmini ~400 token/sorgu)

| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| g1 | `countdown` | `countdown` | ✅ | ✅ | 5551 | - |
| g2 | `todo` | `todo` | ✅ | ✅ | 6998 | - |
| g3 | `weather` | `weather` | ✅ | ✅ | 4042 | - |
| g4 | `clock` | `clock` | ✅ | ✅ | 1273 | - |
| g5 | `note` | `note` | ✅ | ✅ | 6759 | - |
| g6 | `link` | `link` | ✅ | ✅ | 1368 | - |
| g7 | `weather` | `weather` | ✅ | ✅ | 5356 | - |
| g8 | `clock` | `clock` | ✅ | ✅ | 6074 | - |
| g9 | `countdown` | `countdown` | ✅ | ✅ | 2123 | - |
| g10 | `unsupported` | `unsupported` | ✅ | ✅ | 4817 | - |

## Yerel vs. Canlı Karşılaştırma (Yedek Model Aktif)

| Ölçüt | Yerel (`api/intent.js`) | Canlı İlk | Canlı (Retry) | Canlı (Retry + Yedek Model) |
| :--- | :---: | :---: | :---: | :---: |
| Şema Geçerliliği | `9/10 (%90)` | `5/10 (%50)` | `9/10 (%90)` | **`10/10 (%100)`** |
| Niyet / Type + Props Doğruluğu | `9/10 (%90)` | `5/10 (%50)` | `9/10 (%90)` | **`10/10 (%100)`** |
| Ortalama Yanıt Süresi | `2690 ms` | `4780 ms` | `4621 ms` | **`4436 ms`** |
| Sorgu Başı Yaklaşık Maliyet | `~$0.000049` | `~$0.000046` | `~$0.000049` | `~$0.000050` |

> **Yedek Model Notu:** Birincil model (`gemini-3.5-flash-lite`) `503/429` yoğunluk hatası verdiğinde ve 1 retry sonrası da düzelmediğinde, sunucu kalan 8 sn bütçesi içinde otomatik olarak `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` modeline geçer. Bu geçiş yanıt gövdesinde gizli tutulur, yalnızca sunucu loguna yazılır.
