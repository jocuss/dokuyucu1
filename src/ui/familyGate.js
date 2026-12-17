/**
 * DOKUYUCU - Aile Profili Giris Ekrani
 */

import { createProfile, listProfiles, activateSupabaseProfile } from '../core/family.js';
import {
  getSupabaseConfig,
  loginSupabaseRaw,
  signUpSupabase,
  applySupabaseSession,
  syncNow as syncSupabaseNow
} from '../core/supabaseSync.js';
import { escapeHtml } from '../core/utils.js';
import { showToast } from './toast.js';

function bindPasswordEnhancements(rootEl) {
  rootEl.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = btn.closest('.pw-field-wrap')?.querySelector('input');
      if (!input) return;
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      btn.textContent = hidden ? '🙈' : '👁️';
      btn.setAttribute('aria-label', hidden ? 'Şifreyi gizle' : 'Şifreyi göster');
      input.focus();
    });
  });
}

function readConfigFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const url = String(params.get('supabaseUrl') || '').trim();
  const anonKey = String(params.get('supabaseKey') || '').trim();
  if (url && anonKey) {
    localStorage.setItem('dokuyucu_supa_cfg', JSON.stringify({ url, anonKey }));
  }
}

export async function showFamilyGate() {
  readConfigFromUrl();

  const shell = document.querySelector('.app-shell');
  if (shell) shell.style.display = 'none';

  let gate = document.getElementById('family-gate');
  if (gate) gate.remove();
  gate = document.createElement('div');
  gate.id = 'family-gate';
  gate.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 0%, var(--primary-soft), transparent 55%), var(--bg);';
  document.body.appendChild(gate);

  return new Promise((resolve) => {
    const openApp = (profile) => {
      gate.remove();
      if (shell) shell.style.display = 'flex';
      showToast(`Hoş geldin, ${profile.name}!`, 'success');
      resolve(profile);
    };

    const renderProfiles = async (selectedId = null) => {
      const profiles = await listProfiles();
      const selected = profiles.find((profile) => profile.id === selectedId) || profiles[0] || null;

      gate.innerHTML = `
        <div class="card auth-card" style="max-width:500px;width:100%;">
          <div class="flex items-center gap-3 mb-4">
            <img src="./assets/icon.svg" alt="DOKUYUCU" style="width:44px;height:44px;border-radius:10px;" />
            <div>
              <h2 style="margin:0;font-size:1.3rem;font-weight:750;">Aile Fertleri</h2>
              <div class="text-xs text-muted" style="margin-top:3px;">Adınızı seçip kendi hesap şifrenizle giriş yapın</div>
            </div>
          </div>
          <p class="text-xs text-muted mb-3">
            Her ferdin Supabase hesabı ve verileri ayrıdır. Bu cihazdaki isim listesi yalnızca giriş kolaylığı içindir.
          </p>
          ${
            profiles.length
              ? `<div class="grid grid-2 mb-4" style="gap:10px;">
                  ${profiles
                    .map(
                      (profile) => `
                        <button type="button" class="auth-profile-card ${profile.id === selected?.id ? 'selected' : ''}" data-select-profile="${escapeHtml(profile.id)}">
                          <span style="font-weight:650;color:var(--text);">${escapeHtml(profile.name)}</span>
                          <span class="text-xs text-muted">${escapeHtml(profile.role || 'Aile Ferdi')}</span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
                <form id="profile-login-form" class="mb-4">
                  <div class="form-group">
                    <label class="form-label">E-posta</label>
                    <input class="input" type="email" name="email" required autocomplete="username"
                      value="${escapeHtml(selected.email || '')}" placeholder="ornek@mail.com" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Supabase hesap şifresi</label>
                    <div class="pw-field-wrap">
                      <input class="input" type="password" name="password" required autofocus autocomplete="current-password" />
                      <button type="button" class="pw-toggle-btn" data-pw-toggle aria-label="Şifreyi göster">👁️</button>
                    </div>
                  </div>
                  <button type="submit" class="btn btn-primary w-full">Giriş Yap</button>
                  <button type="button" id="create-account-btn" class="btn btn-secondary w-full" style="margin-top:8px;">Bu aile ferdi için hesap oluştur</button>
                </form>`
              : '<p class="text-sm text-muted mb-4">Henüz aile ferdi eklenmedi. İlk üyeyi aşağıdan ekleyin.</p>'
          }
          <details ${profiles.length ? '' : 'open'}>
            <summary class="btn btn-secondary w-full" style="cursor:pointer;text-align:center;">＋ Aile Ferdi Ekle</summary>
            <form id="add-family-form" style="margin-top:14px;">
              <div class="form-group">
                <label class="form-label">Ad Soyad</label>
                <input class="input" name="name" required maxlength="80" placeholder="Örn: Ayşe" />
              </div>
              <div class="form-group">
                <label class="form-label">E-posta adresi</label>
                <input class="input" type="email" name="email" required autocomplete="username" placeholder="ornek@mail.com" />
              </div>
              <button type="submit" class="btn btn-primary w-full">Aile Ferdini Ekle</button>
            </form>
          </details>
        </div>
      `;
      bindPasswordEnhancements(gate);

      gate.querySelectorAll('[data-select-profile]').forEach((button) => {
        button.addEventListener('click', () => renderProfiles(button.dataset.selectProfile));
      });

      const loginForm = gate.querySelector('#profile-login-form');
      if (loginForm) {
        const signIn = async (createAccount) => {
          if (!loginForm.reportValidity()) return;
          const fd = new FormData(loginForm);
          const email = String(fd.get('email') || '').trim();
          const password = String(fd.get('password') || '');
          if (selected.email && String(selected.email).trim().toLowerCase() !== email.toLowerCase()) {
            showToast('Seçili aile ferdinin kayıtlı e-posta adresini kullanın.', 'warning');
            return;
          }
          if (createAccount && password.length < 6) {
            showToast('Supabase hesabı için şifre en az 6 karakter olmalıdır.', 'warning');
            return;
          }
          const submit = loginForm.querySelector('[type="submit"]');
          const create = gate.querySelector('#create-account-btn');
          submit.disabled = true;
          create.disabled = true;
          submit.textContent = createAccount ? 'Hesap oluşturuluyor...' : 'Giriş yapılıyor...';

          try {
            const authData = createAccount
              ? await signUpSupabase(email, password).then((result) => {
                  if (result.needsEmailConfirm) {
                    showToast('Hesap oluşturuldu. E-postanızı doğrulayın, sonra giriş yapın.', 'info', 7000);
                    return null;
                  }
                  return result.session;
                })
              : await loginSupabaseRaw(email, password);
            if (!authData) return;

            const profile = await activateSupabaseProfile({
              email,
              name: selected.name,
              profileId: selected.id
            });
            applySupabaseSession(authData);
            try {
              await syncSupabaseNow();
            } catch (err) {
              showToast(`Giriş başarılı; bulut eşitlemesi başarısız: ${err.message}`, 'warning', 7000);
            }
            openApp(profile);
          } catch (err) {
            showToast(err.message || 'Giriş başarısız.', 'error', 6000);
          } finally {
            if (gate.isConnected) {
              submit.disabled = false;
              create.disabled = false;
              submit.textContent = 'Giriş Yap';
            }
          }
        };

        loginForm.addEventListener('submit', (event) => {
          event.preventDefault();
          signIn(false);
        });
        gate.querySelector('#create-account-btn').addEventListener('click', () => signIn(true));
      }

      gate.querySelector('#add-family-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const fd = new FormData(form);
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        submit.textContent = 'Ekleniyor...';
        try {
          const profile = await createProfile({
            name: String(fd.get('name') || ''),
            email: String(fd.get('email') || '').trim(),
            useDefaultDb: false
          });
          showToast('Aile ferdi eklendi.', 'success');
          await renderProfiles(profile.id);
        } catch (err) {
          submit.disabled = false;
          submit.textContent = 'Aile Ferdini Ekle';
          showToast(err.message || 'Aile ferdi eklenemedi.', 'error');
        }
      });
    };

    const renderInitialScreen = async () => {
      try {
        const config = getSupabaseConfig();
        if (!config.url || !config.anonKey) {
          throw new Error('Supabase bağlantısı yapılandırılmamış.');
        }
        await renderProfiles();
      } catch (err) {
        showToast(err.message || 'Giriş ekranı açılamadı.', 'error');
      }
    };

    renderInitialScreen();
  });
}
