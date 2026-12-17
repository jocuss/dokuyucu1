/**
 * DOKUYUCU - Standart E-posta / Sifre Giris Ekrani
 */

import { activateSupabaseProfile } from '../core/family.js';
import { db } from '../core/db.js';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  loginSupabaseRaw,
  signUpSupabase,
  applySupabaseSession,
  syncNow as syncSupabaseNow
} from '../core/supabaseSync.js';
import { showToast } from './toast.js';

function bindPasswordEnhancements(rootEl) {
  rootEl.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wrap = btn.closest('.pw-field-wrap');
      const input = wrap?.querySelector('input');
      if (!input) return;
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      btn.textContent = hidden ? '🙈' : '👁️';
      btn.setAttribute('aria-label', hidden ? 'Şifreyi gizle' : 'Şifreyi göster');
      input.focus();
    });
  });

  rootEl.querySelectorAll('input[type="password"]').forEach((inp) => {
    const capsEl = inp.closest('.form-group')?.querySelector('.caps-warning');
    if (!capsEl) return;
    const checkCaps = (e) => {
      if (typeof e.getModifierState === 'function') {
        capsEl.classList.toggle('visible', e.getModifierState('CapsLock'));
      }
    };
    inp.addEventListener('keydown', checkCaps);
    inp.addEventListener('keyup', checkCaps);
    inp.addEventListener('blur', () => capsEl.classList.remove('visible'));
  });
}

function readConfigFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const url = String(params.get('supabaseUrl') || '').trim();
  const anonKey = String(params.get('supabaseKey') || '').trim();
  if (url && anonKey) saveSupabaseConfig({ url, anonKey });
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
  gate.innerHTML = `
    <div class="card auth-card" style="max-width:420px;width:100%;">
      <div class="flex items-center gap-3 mb-5">
        <img src="./assets/icon.svg" alt="DOKUYUCU" style="width:46px;height:46px;border-radius:10px;" />
        <div>
          <h2 style="margin:0;font-size:1.35rem;font-weight:750;letter-spacing:-0.02em;">DOKUYUCU</h2>
          <div class="text-xs text-muted" style="margin-top:2px;">Hesabınıza giriş yapın</div>
        </div>
      </div>

      <form id="email-login-form">
        ${
          !getSupabaseConfig().url || !getSupabaseConfig().anonKey
            ? `<div class="card mb-4" style="background:var(--bg);padding:14px;">
                <div class="text-sm font-bold mb-2">Bulut bağlantısını yapılandırın</div>
                <div class="form-group">
                  <label class="form-label">Supabase Project URL</label>
                  <input class="input" type="url" name="supabaseUrl" required
                    placeholder="https://xxxx.supabase.co" />
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Supabase Anon / Publishable Key</label>
                  <input class="input" name="supabaseKey" required
                    placeholder="Supabase public key" />
                </div>
              </div>`
            : ''
        }
        <div class="form-group">
          <label class="form-label">E-Posta</label>
          <input class="input" id="login-email-input" type="email" name="email" required
            autocomplete="username" autofocus placeholder="ornek@mail.com" />
        </div>
        <div class="form-group">
          <label class="form-label">Şifre</label>
          <div class="pw-field-wrap" id="login-pw-wrap">
            <input class="input" id="login-pw-input" type="password" name="password" required
              autocomplete="current-password" placeholder="Şifrenizi girin..." />
            <button type="button" class="pw-toggle-btn" data-pw-toggle aria-label="Şifreyi göster">👁️</button>
          </div>
          <div class="caps-warning">⚠️ Caps Lock açık</div>
        </div>
        <button type="submit" id="login-submit-btn" class="btn btn-primary w-full" style="padding:11px 16px;">Giriş Yap</button>
        <button type="button" id="create-account-btn" class="btn btn-secondary w-full" style="margin-top:10px;">Hesap Oluştur / Yerel Veriyi Taşı</button>
      </form>
      <div id="login-config-note" class="text-xs text-muted" style="text-align:center;margin-top:14px;"></div>
    </div>
  `;
  document.body.appendChild(gate);
  bindPasswordEnhancements(gate);

  const cfg = getSupabaseConfig();
  const configNote = gate.querySelector('#login-config-note');
  if (!cfg.url || !cfg.anonKey) {
    configNote.textContent = 'Bulut bağlantısı bu uygulama üzerinde henüz yapılandırılmamış.';
  }

  return new Promise((resolve) => {
    gate.querySelector('#create-account-btn').addEventListener('click', async () => {
      const form = gate.querySelector('#email-login-form');
      if (!form.reportValidity()) return;

      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const supabaseUrl = String(fd.get('supabaseUrl') || '').trim();
      const supabaseKey = String(fd.get('supabaseKey') || '').trim();
      const submitBtn = gate.querySelector('#login-submit-btn');
      const createBtn = gate.querySelector('#create-account-btn');

      if (password.length < 6) {
        showToast('Supabase hesabı için şifre en az 6 karakter olmalıdır.', 'error');
        return;
      }

      submitBtn.disabled = true;
      createBtn.disabled = true;
      createBtn.textContent = 'Hesap oluşturuluyor...';

      try {
        if (supabaseUrl || supabaseKey) {
          if (!supabaseUrl || !supabaseKey) {
            throw new Error('Supabase Project URL ve public key alanlarının ikisini de doldurun.');
          }
          saveSupabaseConfig({ url: supabaseUrl, anonKey: supabaseKey });
        }

        await db.open();
        const result = await signUpSupabase(email, password);
        if (result.needsEmailConfirm) {
          showToast('Hesap oluşturuldu. E-postanızı doğrulayın, sonra aynı bilgilerle giriş yapın.', 'info', 7000);
          return;
        }

        const authData = result.session;
        const profile = await activateSupabaseProfile({
          email,
          name: email.split('@')[0],
          password
        });
        applySupabaseSession(authData);
        await syncSupabaseNow();
        gate.remove();
        if (shell) shell.style.display = 'flex';
        showToast(`Hesap oluşturuldu. Hoş geldin, ${profile.name}!`, 'success');
        resolve(profile);
      } catch (err) {
        showToast(err.message || 'Hesap oluşturulamadı.', 'error', 5000);
      } finally {
        submitBtn.disabled = false;
        createBtn.disabled = false;
        createBtn.textContent = 'Hesap Oluştur / Yerel Veriyi Taşı';
      }
    });

    gate.querySelector('#email-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const submitBtn = gate.querySelector('#login-submit-btn');
      const pwWrap = gate.querySelector('#login-pw-wrap');
      const supabaseUrl = String(fd.get('supabaseUrl') || '').trim();
      const supabaseKey = String(fd.get('supabaseKey') || '').trim();

      submitBtn.disabled = true;
      submitBtn.textContent = 'Giriş yapılıyor...';

      try {
        if (supabaseUrl || supabaseKey) {
          if (!supabaseUrl || !supabaseKey) {
            throw new Error('Supabase Project URL ve public key alanlarının ikisini de doldurun.');
          }
          saveSupabaseConfig({ url: supabaseUrl, anonKey: supabaseKey });
        }
        const authData = await loginSupabaseRaw(email, password);
        const profile = await activateSupabaseProfile({
          email,
          name: authData.user?.email ? String(authData.user.email).split('@')[0] : email.split('@')[0],
          password
        });
        applySupabaseSession(authData);
        await syncSupabaseNow();

        gate.remove();
        if (shell) shell.style.display = 'flex';
        showToast(`Hoş geldin, ${profile.name}! Verilerin eşitlendi.`, 'success');
        resolve(profile);
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Giriş Yap';
        pwWrap.classList.remove('auth-shake');
        void pwWrap.offsetWidth;
        pwWrap.classList.add('auth-shake');
        gate.querySelector('#login-pw-input').select();
        gate.querySelector('#login-pw-input').focus();
        showToast(err.message || 'Giriş başarısız.', 'error', 5000);
      }
    });
  });
}
