# AI-Native Tuval — Golden Set Değerlendirme Raporu

- **Tarih:** 2026-12-18
- **Model:** `gemini-3.5-flash-lite`
- **Toplam Örnek:** 10
- **Şema Geçerliliği:** 9/10 (%90)
- **Niyet / Type + Props Doğruluğu:** 9/10 (%90)
- **Ortalama Yanıt Süresi:** 5443 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000049 (tahmini ~400 token/sorgu)

| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| g1 | `countdown` | `countdown` | ✅ | ✅ | 6334 | - |
| g2 | `todo` | `todo` | ✅ | ✅ | 7844 | - |
| g3 | `weather` | `weather` | ✅ | ✅ | 5575 | - |
| g4 | `clock` | `clock` | ✅ | ✅ | 1473 | - |
| g5 | `note` | `note` | ✅ | ✅ | 4869 | - |
| g6 | `link` | `link` | ✅ | ✅ | 2655 | - |
| g7 | `weather` | `weather` | ✅ | ✅ | 5264 | - |
| g8 | `clock` | `clock` | ✅ | ✅ | 5139 | - |
| g9 | `countdown` | `countdown` | ✅ | ✅ | 7261 | - |
| g10 | `unsupported` | `hata` | ❌ | ❌ | 8017 | HTTP 504: İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin. |

---

## Canlı Ölçüm (https://ai-tuval.vercel.app)

- **Tarih:** 2026-12-18
- **Hedef:** `https://ai-tuval.vercel.app/api/intent`
- **Model:** `gemini-3.5-flash-lite`
- **Toplam Örnek:** 10
- **Şema Geçerliliği:** 5/10 (%50)
- **Niyet / Type + Props Doğruluğu:** 5/10 (%50)
- **Ortalama Yanıt Süresi:** 4780 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000046 (tahmini ~400 token/sorgu)

| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| g1 | `countdown` | `hata` | ❌ | ❌ | 10248 | HTTP 504: İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin. |
| g2 | `todo` | `todo` | ✅ | ✅ | 2139 | - |
| g3 | `weather` | `weather` | ✅ | ✅ | 5914 | - |
| g4 | `clock` | `hata` | ❌ | ❌ | 8576 | HTTP 504: İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin. |
| g5 | `note` | `hata` | ❌ | ❌ | 1307 | HTTP 502: Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin. |
| g6 | `link` | `link` | ✅ | ✅ | 4999 | - |
| g7 | `weather` | `weather` | ✅ | ✅ | 2305 | - |
| g8 | `clock` | `hata` | ❌ | ❌ | 2206 | HTTP 502: Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin. |
| g9 | `countdown` | `hata` | ❌ | ❌ | 1294 | HTTP 502: Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin. |
| g10 | `unsupported` | `unsupported` | ✅ | ✅ | 8810 | - |

## Yerel vs. Canlı Karşılaştırma

| Ölçüt | Yerel (`api/intent.js`) | Canlı (`https://ai-tuval.vercel.app`) |
| :--- | :---: | :---: |
| Şema Geçerliliği | 9/10 (%90) | 5/10 (%50) |
| Niyet / Type + Props Doğruluğu | 9/10 (%90) | 5/10 (%50) |
| Ortalama Yanıt Süresi | 5443 ms | 4780 ms |
| Sorgu Başı Yaklaşık Maliyet | ~$0.000049 | ~$0.000046 |

> **Not:** Canlı ölçümde 2 istekte `8 sn` zaman aşımı (HTTP 504), 3 istekte ise Gemini API geçici erişim/kota hatası (HTTP 502) görülmüştür; uygulama tüm hata durumlarında çökmeden Türkçe hata mesajı döndürmüştür.
