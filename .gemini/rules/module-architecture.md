# Modül Mimarisi, Admin Yönetimi ve Backend Kuralları

Bu projede geliştirilecek her yeni ürün ve modül aşağıdaki kurallara uymak zorundadır:

1. **Admin Panelinden Yönetilebilir Modül Tasarımı:**
   - Her yeni özellik/modül, Admin Paneli (`/admin`) üzerinden **açılıp/kapatılabilir, düzenlenebilir ve tüm kullanıcılara/genele uygulanabilir** bir modül olarak tasarlanır.
2. **İlk Test Admin Workspace'inde Yapılır:**
   - Müşterilerin göreceği deneyimi doğrulamak için her yeni modül ilk olarak **Admin'in kendi workspace hesabında** test edilir ve doğrulanır.
3. **Frontend-Only / Mock Veri Yasağı:**
   - Hiçbir iş verisi yalnızca frontend state'inde veya `localStorage`'da bırakılmaz; tüm kalıcı veriler **Supabase (PostgreSQL)** tablolarına bağlanır.
4. **Raporlama Zorunluluğu:**
   - Her ürün/modül geliştirildiğinde kullanıcıya özet rapor sunulur ve Admin Paneli'ndeki modül yönetim ekranı güncellenir.
