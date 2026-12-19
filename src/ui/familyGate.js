/**
 * DOKUYUCU - Aile Profili Giris Ekrani
 */

import { listProfiles, activateSupabaseProfile } from '../core/family.js';
import {
  getSupabaseConfig,
  loginSupabaseRaw,
  applySupabaseSession,
  syncNow as syncSupabaseNow
} from '../core/supabaseSync.js';
import { escapeHtml } from '../core/utils.js';
import { showToast } from './toast.js';
import { icon, iconBadge } from './icons.js';

function bindPasswordEnhancements(rootEl) {
  rootEl.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = btn.closest('.pw-field-wrap')?.querySelector('input');
      if (!input) return;
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      btn.innerHTML = icon(hidden ? 'eye-slash' : 'eye', { size: 18 });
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
      const selected = selectedId === 'other'
        ? null
        : profiles.find((profile) => profile.id === selectedId) || profiles[0] || null;

      gate.innerHTML = `
        <div class="card auth-card" style="max-width:500px;width:100%;">
          <div class="flex items-center gap-3 mb-4">
            <img src="./assets/icon.svg" alt="DOKUYUCU" style="width:44px;height:44px;border-radius:10px;" />
            <div>
              <h2 style="margin:0;font-size:1.3rem;font-weight:750;">DOKUYUCU Girişi</h2>
              <div class="text-xs text-muted" style="margin-top:3px;">E-posta ve şifrenizle giriş yapın</div>
            </div>
          </div>
          <p class="text-xs text-muted mb-3">
            Hesaplar yönetici tarafından oluşturulur. Aile üyesi listesi bu cihazda saklanır.
          </p>
          ${
            profiles.length
              ? `<div class="grid grid-2 mb-4" style="gap:10px;">
                  ${profiles
                    .map(
                      (profile) => `
                        <button type="button" class="auth-profile-card ${profile.id === selected?.id ? 'selected' : ''}" data-select-profile="${escapeHtml(profile.id)}">
                          ${iconBadge('user-circle', 'icon-badge-sm')}
                          <span class="auth-profile-identity">
                            <span style="font-weight:650;color:var(--text);">${escapeHtml(profile.name)}</span>
                            <span class="text-xs text-muted">${escapeHtml(profile.role || 'Aile Ferdi')}</span>
                          </span>
                        </button>
                      `
                    )
                    .join('')}
                </div>`
              : '<p class="text-sm text-muted mb-4">Henüz bu cihazda aile üyesi yok. Yönetici hesabıyla giriş yapın.</p>'
          }
          <form id="profile-login-form">
            <div class="form-group">
              <label class="form-label">E-posta</label>
              <input class="input" type="email" name="email" required autocomplete="username"
                value="${escapeHtml(selected?.email || '')}" placeholder="ornek@mail.com" />
            </div>
            <div class="form-group">
              <label class="form-label">Şifre</label>
              <div class="pw-field-wrap">
                <input class="input" type="password" name="password" required autofocus autocomplete="current-password" />
                <button type="button" class="pw-toggle-btn" data-pw-toggle aria-label="Şifreyi göster">${icon('eye', { size: 18 })}</button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary w-full">Giriş Yap</button>
            ${
              profiles.length
                ? '<button type="button" id="other-account-btn" class="btn btn-secondary w-full" style="margin-top:8px;">Yönetici / farklı hesap ile giriş</button>'
                : ''
            }
          </form>
        </div>
      `;
      bindPasswordEnhancements(gate);

      gate.querySelectorAll('[data-select-profile]').forEach((button) => {
        button.addEventListener('click', () => renderProfiles(button.dataset.selectProfile));
      });
      gate.querySelector('#other-account-btn')?.addEventListener('click', () => renderProfiles('other'));

      const loginForm = gate.querySelector('#profile-login-form');
      const signIn = async () => {
        if (!loginForm.reportValidity()) return;
        const fd = new FormData(loginForm);
        const email = String(fd.get('email') || '').trim();
        const submit = loginForm.querySelector('[type="submit"]');
        submit.disabled = true;
        submit.textContent = 'Giriş yapılıyor...';

        try {
          const authData = await loginSupabaseRaw(email, String(fd.get('password') || ''));
          const profile = await activateSupabaseProfile({
            email,
            name: selected?.name || email.split('@')[0],
            profileId: selected?.id || '',
            authUserId: authData.user.id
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
            submit.textContent = 'Giriş Yap';
          }
        }
      };
      loginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        signIn();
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
