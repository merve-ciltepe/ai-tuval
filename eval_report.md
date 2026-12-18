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
- **Model:** `gemini-3.5-flash-lite`
- **Toplam Örnek:** 10
- **Şema Geçerliliği:** 9/10 (%90)
- **Niyet / Type + Props Doğruluğu:** 9/10 (%90)
- **Ortalama Yanıt Süresi:** 4621 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000049 (tahmini ~400 token/sorgu)

| ID | Beklenen | Üretilen | Şema | Doğruluk | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| g1 | `countdown` | `countdown` | ✅ | ✅ | 7600 | - |
| g2 | `todo` | `todo` | ✅ | ✅ | 6944 | - |
| g3 | `weather` | `weather` | ✅ | ✅ | 1675 | - |
| g4 | `clock` | `hata` | ❌ | ❌ | 1078 | HTTP 502: Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin. |
| g5 | `note` | `note` | ✅ | ✅ | 1666 | - |
| g6 | `link` | `link` | ✅ | ✅ | 5678 | - |
| g7 | `weather` | `weather` | ✅ | ✅ | 2371 | - |
| g8 | `clock` | `clock` | ✅ | ✅ | 7783 | - |
| g9 | `countdown` | `countdown` | ✅ | ✅ | 5342 | - |
| g10 | `unsupported` | `unsupported` | ✅ | ✅ | 6073 | - |

## Yerel vs. Canlı Karşılaştırma (Güncel)

| Ölçüt | Yerel (`api/intent.js`) | Canlı (`https://ai-tuval.vercel.app`) |
| :--- | :---: | :---: |
| Şema Geçerliliği | 9/10 (%90) | 9/10 (%90) |
| Niyet / Type + Props Doğruluğu | 9/10 (%90) | 9/10 (%90) |
| Ortalama Yanıt Süresi | 2690 ms | 4621 ms |
| Sorgu Başı Yaklaşık Maliyet | ~$0.000049 | ~$0.000049 |
