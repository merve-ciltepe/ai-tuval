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

---

## Canlı Ölçüm (https://ai-tuval.vercel.app)

- **Tarih:** 2026-12-23
- **Hedef:** `https://ai-tuval.vercel.app/api/intent`
- **Model:** `gemini-3.5-flash-lite`
- **Toplam Örnek:** 16
- **Şema Geçerliliği:** 16/16 (%100)
- **Action Doğruluğu:** 15/16 (%94)
- **Hedef (targetId / ambiguous) Doğruluğu:** 16/16 (%100)
- **Genel Niyet + Parametre Doğruluğu:** 15/16 (%94)
- **Ortalama Yanıt Süresi:** 2127 ms
- **Sorgu Başı Yaklaşık Maliyet:** ~$0.000062 (tahmini ~440 token/sorgu)

| ID | Beklenen Action / Hedef | Üretilen | Şema | Action | Hedef | Genel | Süre (ms) | Not |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| g1 | `create:countdown` | `create:countdown` | ✅ | ✅ | ✅ | ✅ | 1628 | - |
| g2 | `create:todo` | `create:todo` | ✅ | ✅ | ✅ | ✅ | 1216 | - |
| g3 | `create:weather` | `create:weather` | ✅ | ✅ | ✅ | ✅ | 1708 | - |
| g4 | `create:clock` | `create:clock` | ✅ | ✅ | ✅ | ✅ | 1521 | - |
| g5 | `create:note` | `create:note` | ✅ | ✅ | ✅ | ✅ | 1598 | - |
| g6 | `create:link` | `create:link` | ✅ | ✅ | ✅ | ✅ | 1606 | - |
| g7 | `create:weather` | `create:weather` | ✅ | ✅ | ✅ | ✅ | 1738 | - |
| g8 | `create:clock` | `create:clock` | ✅ | ✅ | ✅ | ✅ | 2925 | - |
| g9 | `edit:countdown` | `edit:countdown` | ✅ | ✅ | ✅ | ✅ | 1707 | - |
| g10 | `unsupported(-)` | `unsupported(-)` | ✅ | ✅ | ✅ | ✅ | 1527 | - |
| g11 | `move(w-clock-1)` | `move(w-clock-1)` | ✅ | ✅ | ✅ | ✅ | 3904 | - |
| g12 | `resize(w-todo-1)` | `resize(w-todo-1)` | ✅ | ✅ | ✅ | ✅ | 6247 | - |
| g13 | `delete(w-note-1)` | `delete(w-note-1)` | ✅ | ✅ | ✅ | ✅ | 1327 | - |
| g14 | `theme(-)` | `theme(-)` | ✅ | ✅ | ✅ | ✅ | 1503 | - |
| g15 | `delete(ambiguous)` | `delete(ambiguous)` | ✅ | ✅ | ✅ | ✅ | 2674 | - |
| g16 | `delete(-)` | `unsupported(-)` | ✅ | ❌ | ✅ | ❌ | 1195 | - |
