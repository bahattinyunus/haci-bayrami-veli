# Katkıda Bulunma ve Editoryal İlkeler

**`haci-bayrami-veli`** açık kaynaklı bir düşünce tarihi, tasavvuf, iktisat ve kültür araştırmaları arşividir. Bu rehber; yeni araştırma metni eklemek, mevcut analizleri geliştirmek veya yapılandırılmış veri kümelerini güncellemek isteyen tüm katkıcıların uyması gereken akademik ve teknik standartları tanımlar.

---

## 1. Dört Katmanlı Epistemik Etiketleme Protokolü

Depo içinde tarihsel olgu, erken tanıklık, sözlü/menkıbevî hafıza ve modern yorum birbirinden kesin olarak ayrılır. Ayrıntılı metodoloji için [docs/07-epistemik-metodoloji.md](docs/07-epistemik-metodoloji.md) dosyasına bakın.

| Katman | Markdown Metin Etiketi | JSON Kanonik Enum Değeri | Kapsam |
| :--- | :--- | :--- | :--- |
| **Katman 1** | `[T1-ARŞİV]` | `T1-ARSIV` | Vakfiyeler, fermanlar, tahrir defterleri, kitabeler, şer'iyye sicilleri |
| **Katman 2** | `[T2-KRONİK]` | `T2-KRONIK` | 15.–18. yy Osmanlı kronik, tabakat ve seyahatnameleri |
| **Katman 3** | `[T3-MENKIBE]` | `T3-MENKIBE` | Menâkıbnâmeler, sözlü kültür, sembolik/pedagojik rivayetler |
| **Katman 4** | `[T4-ANALİZ]` | `T4-ANALIZ` | Modern monografiler, akademik makaleler, edebî ve felsefî yorumlar |

> **Önemli Kural:** Markdown metinlerinde okunabilir Türkçe biçim (`[T1-ARŞİV]`, `[T2-KRONİK]`, `[T3-MENKIBE]`, `[T4-ANALİZ]`) kullanılır. JSON dosyalarında ise şema doğrulaması ve makine okunabilirliği için ASCII kanonik değerler (`T1-ARSIV`, `T2-KRONIK`, `T3-MENKIBE`, `T4-ANALIZ`) zorunludur.

---

## 2. Kaynak Gösterimi ve Telif Hassasiyeti

1. **Doğrulanabilir Künye:** Eklenen her tarihî iddia veya yorum en az bir yazar ve eser bilgisi içermelidir.
2. **Uydurma Kaynak Yasağı:** Doğrulanmamış arşiv tasnif numaraları (*BOA* kodu vb.), sayfa numaraları veya tırnak içi kurgusal alıntılar kesinlikle eklenmez. Kaynağından emin olunmayan ayrıntı ya hiç yazılmaz ya da belirsizliği açıkça belirtilir.
3. **Telif Hakları:** Telifli modern eserlerden uzun birebir alıntılar yapılmaz; analitik özetleme, karşılaştırma ve atıf yöntemi uygulanır. 15. yüzyıla ait kamu malı şiir metinleri nüsha farkı notlarıyla birlikte incelenebilir.

---

## 3. Kronoloji ve Metin Tenkidi Notasyonu

* **Yaklaşık tarihler:** Kesinleşmemiş yıllar `~1352` veya `1420'ler` biçiminde gösterilir; JSON kayıtlarında `"approximate": true` olarak işaretlenir.
* **Hicrî / Milâdî dönüşüm:** Mümkün olan durumlarda Hicrî karşılık parantez içinde veya `"hijri"` alanında verilir (örn. `H. 833` / `1429–1430`).
* **Farklı rivayetler:** Bir olay veya tarih hakkında kaynaklar arasında ihtilaf varsa tek bir tarih mutlaklaştırılmaz; farklı kabuller açıkça kaydedilir.
* **Şiir nüshaları:** İlahi ve manzumelerdeki kelime/mısra farklılıkları *"Nüsha Farkları"* başlığı altında listelenir.

---

## 4. Veri Kümesi ve Şema Akışı

Tüm yapılandırılmış kayıtlar `data/` altında tutulur ve `schemas/` altındaki Draft 2020-12 JSON şemalarına uygun olmalıdır:

* `data/kronoloji.json` — `hbv-0001` .. `hbv-0099` aralığında benzersiz kimlikler
* `data/dusunurler-matrisi.json` — `hbv-0101` .. `hbv-0199` aralığında benzersiz kimlikler
* `data/secere-graf.json` — `hbv-0201` .. `hbv-0299` aralığında benzersiz düğüm kimlikleri
* `data/siirler.json` — `hbv-0301` .. `hbv-0399` aralığında benzersiz kimlikler
* `data/kavramlar-sozlugu.json` — `hbv-0401` .. `hbv-0499` aralığında benzersiz kimlikler
* `data/mekanlar-haritasi.json` — `hbv-0501` .. `hbv-0599` aralığında benzersiz mekân kimlikleri
* `data/kaynakca.json` — `hbv-0601` .. `hbv-0699` aralığında benzersiz kaynakça kimlikleri

`site/data-bundle.js` dosyası **elle düzenlenmez**; `data/*.json` güncellendikten sonra betik ile yeniden üretilir:

```bash
python scripts/build_site_data.py
python scripts/validate_archive.py
```

---

## 5. Gönderim ve PR Kontrol Listesi

Commit mesajları Conventional Commits çizgisinde, açık ve Türkçe yazılır:

```bash
git checkout -b arastirma/konu-basligi
git commit -m "docs(aydinlar): [yazar/kaynak] degerlendirmesi eklendi"
git push origin arastirma/konu-basligi
```

Pull Request açmadan önce:

- [ ] Her yeni iddiada `T1–T4` katman etiketi ve kaynak künyesi bulunuyor.
- [ ] Uydurma sayfa numarası, arşiv kodu veya birebir telifli alıntı yok.
- [ ] JSON dosyalarında yeni eklenen tüm `id` değerleri global olarak benzersiz (`^hbv-[0-9]{4}$`).
- [ ] `python scripts/build_site_data.py` çalıştırıldı ve `site/data-bundle.js` güncel.
- [ ] `python scripts/validate_archive.py` sıfır hata ile sonlandı.
- [ ] İlgili Markdown belgelerindeki göreli bağlantılar ve başlık çapaları çalışıyor.

---

## 6. Lisans

Bu depoya yapılan tüm özgün katkılar aksi belirtilmedikçe [CC BY-SA 4.0](LICENSE) lisansı kapsamında paylaşılmış sayılır.
