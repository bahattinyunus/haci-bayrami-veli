# 07 — Epistemik Doğrulama Protokolü ve Kaynak Metodolojisi

> **Epistemik Kapsam:** Metodoloji standardı (tüm `T1–T4` katmanlarını düzenler)  
> **İlgili Dosyalar:** [../CONTRIBUTING.md](../CONTRIBUTING.md) · [../schemas/entry-metadata.schema.json](../schemas/entry-metadata.schema.json) · [../scripts/validate_archive.py](../scripts/validate_archive.py)

---

## 1. Amaç: Tarihsel Olgu ile Kültürel Hafızayı Ayırmak

Tasavvuf tarihi araştırmalarında en sık rastlanan iki metodolojik hata şunlardır:

1. **Naif Kabullenme:** Menkıbelerdeki tüm mucizevî ve sembolik anlatıları birebir tarihî olgu gibi sunmak.
2. **İndirgemeci Reddiye:** Pozitivist belge bulunmadığı gerekçesiyle menkıbeleri ve sözlü geleneği tamamen değersiz sayıp çöpe atmak.

**`haci-bayrami-veli`** arşivi, üçüncü bir yol olarak **4 Katmanlı Epistemik Doğrulama Protokolü** uygular: hiçbir anlatı dışlanmaz; ancak her anlatı **kendi bilgi türüne uygun etiket ve yorum kuralıyla** kaydedilir.

---

## 2. Dört Katmanlı Etiketleme Sistemi

| Katman | Markdown Etiketi | JSON Kanonik Değeri | Kaynak Türü | İzin Verilen İddia Düzeyi |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `[T1-ARŞİV]` | `T1-ARSIV` | Vakfiyeler, fermanlar, tahrir defterleri, şer'iyye sicilleri, kitabeler | Birincil tarihsel olgu, tarih, mekân, vakıf şartı |
| **2** | `[T2-KRONİK]` | `T2-KRONIK` | 15.–18. yy kronik, tabakat ve seyahatnameleri (*Âşıkpaşazâde, Şakâyık, Nefehât, Semerâtü'l-Fuâd, Seyahatnâme*) | Erken tanıklık, dönem algısı ve biyografik çerçeve (çapraz kontrol şart) |
| **3** | `[T3-MENKIBE]` | `T3-MENKIBE` | Menâkıbnâmeler ve sözlü gelenek (*bir buçuk mürit, burçak mucizesi, fetih müjdesi*) | Toplumsal hafıza, sembolik dil, pedagojik/ahlaki mesaj |
| **4** | `[T4-ANALİZ]` | `T4-ANALIZ` | Modern akademik monografi, makale, edebî ve felsefî yorum (*Tanpınar, Barkan, İnalcık, Ocak, Schimmel*) | Metodolojik yorum, karşılaştırma ve kuramsal sentez |

---

## 3. Karar Rubriği: Bir İddia Nasıl Sınıflandırılır?

Yeni bir kayıt veya paragraf eklenirken şu sırayı izleyin:

1. **Doğrudan bir arşiv belgesine, vakfiyeye veya kitabeye mi dayanıyor?** → `T1-ARSIV` (`[T1-ARŞİV]`).
2. **Erken dönem (15.–18. yy) tarih, tabakat veya seyahat kaynağında mı geçiyor?** → `T2-KRONIK` (`[T2-KRONİK]`).
   * *İstisna:* Kronik içinde olağanüstü/mucizevî bir rivayet aktarılıyorsa (ör. *fetih müjdesi* veya *kurak toprakta bir anda burçak bitmesi*), olgunun tarihsel bağlamı `[T2-KRONİK]`, mucize unsuru ise `[T3-MENKIBE]` olarak işaretlenir.
3. **Menâkıbnâme veya sözlü kültür kaynaklı sembolik/pedagojik bir anlatı mı?** → `T3-MENKIBE` (`[T3-MENKIBE]`).
4. **Modern bir araştırmacının, tarihçinin veya aydının analizi mi?** → `T4-ANALIZ` (`[T4-ANALİZ]`).

---

## 4. Menkıbe Okuma İlkeleri

Bir `[T3-MENKIBE]` kaydı üç soru eşliğinde incelenir:

* **Kime ve neye cevap veriyor?** (Örn. *Bir buçuk mürit* anlatısı, vergi muafiyetinin yarattığı suiistimale.)
* **Hangi değeri aktarıyor?** (Örn. *Sadakat, riyasızlık, nitelik üstünlüğü, emek.*)
* **Hangi tarihsel gerilimin izini taşıyor?** (Örn. *Devlet maliyesi ile tarikat nüfuzu arasındaki denge.*)

---

## 5. JSON Şema Eşlemesi ve Otomatik Doğrulama

Depodaki tüm yapılandırılmış veri kayıtları [../schemas/entry-metadata.schema.json](../schemas/entry-metadata.schema.json) çekirdek kurallarına uymalıdır:

* `id`: `^hbv-[0-9]{4}$` desenine uyan ve arşiv genelinde **tekil** kimlik.
* `title`: Kısa, açıklayıcı başlık.
* `epistemic_tier`: `"T1-ARSIV" | "T2-KRONIK" | "T3-MENKIBE" | "T4-ANALIZ"`.
* `period`: İlgili tarihsel aralık veya yüzyıl (örn. `"1420'ler"`).
* `sources`: En az 1 öğeli dizi; her öğede `author` ve `work` zorunludur.

Bu kurallar yerel ortamda ve GitHub Actions üzerinde [../scripts/validate_archive.py](../scripts/validate_archive.py) betiği ile otomatik denetlenir.

---

## 6. Sınırlılıklar ve Şeffaflık Taahhüdü

Bu açık kaynaklı derleme, akademik yayıncılığın yerine geçmeyi değil, **doğrulanabilir bir çalışma ve sentez zemini** sunmayı amaçlar. Doğrulanmamış arşiv tasnif numaraları, kesinleşmemiş sayfa numaraları veya teyitsiz birebir alıntılar depo dışında tutulur; her belirsizlik açıkça *"~"* veya *"tartışmalı"* notuyla şeffaf biçimde paylaşılır.
