# DOKUYUCU — Ücretsiz Supabase (PostgreSQL) Kurulum Rehberi

DOKUYUCU verilerinizi cihazdan bağımsız olarak otomatik biçimde **Supabase PostgreSQL** veritabanında saklamak için şu adımları izleyin:

## 1. Ücretsiz Supabase Projesi Oluşturun
1. [supabase.com](https://supabase.com) üzerinden ücretsiz hesap açın ve **New Project** deyin.
2. Proje adını `dokuyucu` yazın, güçlü bir veritabanı parolası belirleyin, bölgeyi **Frankfurt / Europe** seçip oluşturun.

## 2. SQL Tablosunu ve Güvenlik Kurallarını Oluşturun
1. Sol menüden **SQL Editor** ekranına girin.
2. [SUPABASE_SCHEMA.sql](./SUPABASE_SCHEMA.sql) dosyasının içindeki tüm SQL kodunu kopyalayıp yapıştırın ve **Run** butonuna tıklayın.
3. Bu işlem `dokuyucu_items` tablosunu ve her kullanıcının sadece kendi verisini görebildiği **RLS (Row Level Security)** kurallarını otomatik oluşturur.

## 3. Yönetici Fonksiyonunu Güvenli Şekilde Kurun
Hesap oluşturma için Supabase'in `service_role` anahtarını kullanan sunucu tarafı Edge Function gerekir. Bu anahtarı uygulamanın tarayıcı koduna veya GitHub Pages'a **asla** koymayın.

1. Supabase Dashboard → **Authentication → Settings** bölümünde e-posta/şifre girişinin açık olduğunu doğrulayın.
2. Bilgisayarda Supabase CLI kurulu değilse kurup terminalde `supabase login` komutuyla oturum açın.
3. Proje kök dizininde aşağıdaki komutları çalıştırın. `ADMIN_EMAIL`, yönetici olarak kullanılacak mevcut Supabase hesabının e-posta adresi olmalıdır:

   ```powershell
   supabase link --project-ref upjedyugshvvkaghwuey
   supabase secrets set ADMIN_EMAIL="yonetici@example.com"
   supabase functions deploy admin-family-user
   ```

4. Function, Supabase'in kendi `SUPABASE_URL`, `SUPABASE_ANON_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` ortam değişkenlerini kullanır. Gateway JWT kontrolü CORS preflight için kapalıdır; function her işlemde oturumu kendisi doğrular ve yöneticiyi denetler. `service_role` anahtarını ayrıca istemciye eklemeyin veya paylaşmayın.
5. Function deploy edildikten ve yönetici panelinin yetkisi doğrulandıktan sonra **Allow new users to sign up / Enable sign ups** ayarını kapatın. Böylece kullanıcılar kendi kendine hesap açamaz; hesapları yalnızca yönetici paneli oluşturur.
6. Function'ın CORS izin listesinde GitHub Pages ve `http://localhost:8080` tanımlıdır. Uygulama farklı bir domainde yayımlanırsa `supabase/functions/admin-family-user/index.ts` içindeki izinli origin listesini güncelleyip function'ı yeniden deploy edin.

## 4. Yönetici Panelinden Aile Hesabı Oluşturun
1. DOKUYUCU'ya `ADMIN_EMAIL` olarak tanımlanan mevcut hesapla giriş yapın.
2. **Ayarlar → Yönetici Paneli — Aile Hesapları → Hesap Oluştur** bölümünde aile ferdinin adını, e-postasını ve ilk şifresini belirleyip kaydedin.
3. Hesap Supabase Auth'a onaylı olarak eklenir ve cihazdaki aile listesine kaydedilir. İlk şifre uygulamada saklanmaz; aile ferdine güvenli şekilde iletin.
4. Her cihazdaki aile listesi yereldir. Yeni cihazda yönetici hesabıyla giriş yaptıktan sonra aile üyeleri mevcut hesaplarıyla bir kez giriş yapabilir; böylece hesapları o cihazın listesine eklenir.

## 5. DOKUYUCU'yu Supabase'e Bağlayın
1. Supabase'de **Project Settings → API** ekranından şu iki bilgiyi kopyalayın:
   * **Project URL** (`https://xxxx.supabase.co`)
   * **Publishable key** veya eski **anon public key** (tarayıcıda kullanılabilir; `service_role` anahtarını kullanmayın).
2. Bu proje dağıtımında bağlantı bilgileri önceden yapılandırılmıştır. Yönetici ilk hesabı Supabase Dashboard'dan oluşturup e-posta adresini `ADMIN_EMAIL` olarak tanımlamalıdır.
3. Her aile ferdinin verileri kendi Supabase hesabına göre ayrılır ve cihazlar arasında otomatik eşitlenir.
