# DOKUYUCU — Ücretsiz Supabase (PostgreSQL) Kurulum Rehberi

DOKUYUCU verilerinizi cihazdan bağımsız olarak otomatik biçimde **Supabase PostgreSQL** veritabanında saklamak için şu 4 adımı izleyin:

## 1. Ücretsiz Supabase Projesi Oluşturun
1. [supabase.com](https://supabase.com) üzerinden ücretsiz hesap açın ve **New Project** deyin.
2. Proje adını `dokuyucu` yazın, güçlü bir veritabanı parolası belirleyin, bölgeyi **Frankfurt / Europe** seçip oluşturun.

## 2. SQL Tablosunu ve Güvenlik Kurallarını Oluşturun
1. Sol menüden **SQL Editor** ekranına girin.
2. [SUPABASE_SCHEMA.sql](./SUPABASE_SCHEMA.sql) dosyasının içindeki tüm SQL kodunu kopyalayıp yapıştırın ve **Run** butonuna tıklayın.
3. Bu işlem `dokuyucu_items` tablosunu ve her kullanıcının sadece kendi verisini görebildiği **RLS (Row Level Security)** kurallarını otomatik oluşturur.

## 3. Aile Üyelerinin Hesapları
1. **Authentication → Providers → Email** altında e-posta/şifre girişinin açık olduğunu doğrulayın.
2. Her aile ferdi için ayrı bir Supabase Auth hesabı oluşturun. Böylece veriler veritabanında da hesap bazında ayrılır.
3. E-posta doğrulaması açıksa, her kullanıcı hesap oluşturduktan sonra gelen doğrulama e-postasını onaylamalıdır.

## 4. DOKUYUCU'ya Bağlayın
1. Supabase'de **Project Settings → API** ekranından şu iki bilgiyi kopyalayın:
   * **Project URL** (`https://xxxx.supabase.co`)
   * **Publishable key** veya eski **anon public key** (tarayıcıda kullanılabilir; `service_role` anahtarını kullanmayın).
2. Bu proje dağıtımında bağlantı bilgileri önceden yapılandırılmıştır. İlk giriş ekranında her aile ferdini adı ve Supabase e-postasıyla ekleyin; kişi adını seçip kendi Supabase şifresiyle giriş yapar.
3. Her cihazdaki aile isim listesi yereldir; yeni cihazda isim/e-posta kaydını bir kez ekleyin. Supabase hesabına bağlı veriler cihazlar arasında otomatik eşitlenir.
