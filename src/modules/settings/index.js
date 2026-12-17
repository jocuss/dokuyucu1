/**
 * DOKUYUCU - Ayarlar, Yedekleme, Disa Aktarma ve Guvenlik Modulu
 */

import { db } from '../../core/db.js';
import {
  createAutoSnapshot,
  listAutoSnapshots,
  restoreAutoSnapshot,
  exportJsonBackup,
  exportEncryptedBackup,
  parseAndRestoreBackup,
  exportTransactionsCsv,
  exportTasksCsv
} from '../../core/backup.js';
import { syncEngine } from '../../core/syncEngine.js';
import { escapeHtml, formatDateTimeTR } from '../../core/utils.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { showToast } from '../../ui/toast.js';

export const settingsModule = {
  id: 'settings',
  title: 'Yedekleme & Ayarlar',
  icon: '⚙️',
  order: 8,

  async mount(container, ctx) {
    this.container = container;
    this.ctx = ctx;
    await this.render();
  },

  unmount() {},

  async render() {
    const [theme, currency, autoLock, lastManual, snapshots] = await Promise.all([
      db.getSetting('theme', 'light'),
      db.getSetting('currency', 'TRY'),
      db.getSetting('vaultAutoLockMinutes', 5),
      db.getSetting('lastManualBackupAt', null),
      listAutoSnapshots()
    ]);

    const syncInfo = syncEngine.getStatus();

    this.container.innerHTML = `
      <div class="grid grid-2 mb-4">
        <div class="card">
          <div class="card-header"><h3 class="card-title">🎨 Görünüm & Tercihler</h3></div>
          <div class="form-group">
            <label class="form-label">Tema</label>
            <select id="set-theme" class="select">
              <option value="light" ${theme === 'light' ? 'selected' : ''}>Açık Tema</option>
              <option value="dark" ${theme === 'dark' ? 'selected' : ''}>Koyu Tema</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Para Birimi</label>
            <select id="set-currency" class="select">
              <option value="TRY" ${currency === 'TRY' ? 'selected' : ''}>Türk Lirası (₺ TRY)</option>
              <option value="USD" ${currency === 'USD' ? 'selected' : ''}>ABD Doları ($ USD)</option>
              <option value="EUR" ${currency === 'EUR' ? 'selected' : ''}>Euro (€ EUR)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Parola Kasası Otomatik Kilitleme</label>
            <select id="set-autolock" class="select">
              <option value="1" ${Number(autoLock) === 1 ? 'selected' : ''}>1 dakika</option>
              <option value="5" ${Number(autoLock) === 5 ? 'selected' : ''}>5 dakika (Önerilen)</option>
              <option value="15" ${Number(autoLock) === 15 ? 'selected' : ''}>15 dakika</option>
              <option value="30" ${Number(autoLock) === 30 ? 'selected' : ''}>30 dakika</option>
              <option value="0" ${Number(autoLock) === 0 ? 'selected' : ''}>Kapalı</option>
            </select>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title">💾 Manuel Yedekleme & Dışa Aktarma</h3></div>
          <p class="text-sm text-muted mb-3">
            Son manuel yedek: <strong>${lastManual ? formatDateTimeTR(lastManual) : 'Henüz alınmadı'}</strong>
          </p>
          <div class="flex flex-col gap-2">
            <button id="exp-enc-btn" class="btn btn-primary">🔐 Şifreli Tam Yedek İndir (.dokuyucu)</button>
            <button id="exp-json-btn" class="btn btn-secondary">📦 Standart JSON Yedek İndir (.json)</button>
            <div class="grid grid-2">
              <button id="exp-csv-budget" class="btn btn-secondary btn-sm">📊 Bütçe CSV İndir</button>
              <button id="exp-csv-tasks" class="btn btn-secondary btn-sm">✅ Görevler CSV İndir</button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2 mb-4">
        <div class="card">
          <div class="card-header"><h3 class="card-title">📥 Yedekten Geri Yükle</h3></div>
          <p class="text-sm text-muted mb-3">
            Daha önce aldığınız <code>.dokuyucu</code> (şifreli) veya <code>.json</code> yedek dosyasını seçin.
            Geri yüklemeden önce mevcut verileriniz otomatik anlık görüntü olarak korunur.
          </p>
          <div class="form-group">
            <label class="form-label">Geri Yükleme Modu</label>
            <select id="restore-mode" class="select">
              <option value="replace">Mevcut verilerin üzerine yaz (Tam Geri Yükleme)</option>
              <option value="merge">Mevcut verilerle birleştir</option>
            </select>
          </div>
          <input id="restore-file" type="file" accept=".json,.dokuyucu" class="input" />
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title">🌐 Çevrimdışı & Senkronizasyon Durumu</h3></div>
          <div class="mb-2">
            <span class="badge badge-success">${escapeHtml(syncInfo.label)}</span>
          </div>
          <p class="text-sm text-muted">${escapeHtml(syncInfo.note)}</p>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">🕒 Otomatik Yerel Anlık Görüntüler (Son 10)</h3>
          <button id="take-snap-btn" class="btn btn-primary btn-sm">+ Şimdi Anlık Görüntü Al</button>
        </div>
        ${
          snapshots.length === 0
            ? '<div class="text-sm text-muted">Henüz anlık görüntü yok.</div>'
            : `<div class="list">
                ${snapshots
                  .map(
                    (s) => `
                  <div class="list-item flex-wrap">
                    <div>
                      <strong>${formatDateTimeTR(s.createdAt)}</strong>
                      <div class="text-xs text-muted">
                        ${escapeHtml(s.reason || 'Otomatik')} —
                        Görev: ${s.summary?.tasks ?? 0}, Not: ${s.summary?.notes ?? 0},
                        İşlem: ${s.summary?.transactions ?? 0}, Proje: ${s.summary?.projects ?? 0}
                      </div>
                    </div>
                    <button class="btn btn-secondary btn-sm" data-restore-snap="${s.id}">Bu Noktaya Dön</button>
                  </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    this.container.querySelector('#set-theme').addEventListener('change', async (e) => {
      await db.setSetting('theme', e.target.value);
      this.ctx.applyTheme(e.target.value);
      showToast('Tema güncellendi.', 'success');
    });

    this.container.querySelector('#set-currency').addEventListener('change', async (e) => {
      await db.setSetting('currency', e.target.value);
      showToast('Para birimi güncellendi.', 'success');
    });

    this.container.querySelector('#set-autolock').addEventListener('change', async (e) => {
      await db.setSetting('vaultAutoLockMinutes', Number(e.target.value));
      showToast('Otomatik kilitleme süresi güncellendi.', 'success');
    });

    this.container.querySelector('#exp-json-btn').addEventListener('click', async () => {
      const f = await exportJsonBackup();
      showToast(`Yedek indirildi: ${f}`, 'success');
      this.render();
    });

    this.container.querySelector('#exp-enc-btn').addEventListener('click', () => {
      openModal({
        title: 'Şifreli Yedek Oluştur',
        size: 'sm',
        contentHtml: `
          <form id="enc-backup-form">
            <p class="text-sm text-muted mb-3">Yedek dosyasını AES-GCM 256-bit ile korumak için bir parola belirleyin (en az 6 karakter).</p>
            <div class="form-group">
              <label class="form-label">Yedek Parolası *</label>
              <input class="input" type="password" name="pw" minlength="6" required />
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="btn btn-secondary" data-close>İptal</button>
              <button type="submit" class="btn btn-primary">Şifrele ve İndir</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          body.querySelector('[data-close]').addEventListener('click', close);
          body.querySelector('#enc-backup-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const pw = String(new FormData(e.target).get('pw'));
            try {
              const f = await exportEncryptedBackup(pw);
              showToast(`Şifreli yedek indirildi: ${f}`, 'success');
              close();
              this.render();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      });
    });

    this.container.querySelector('#exp-csv-budget').addEventListener('click', async () => {
      const f = await exportTransactionsCsv();
      showToast(`CSV indirildi: ${f}`, 'success');
    });

    this.container.querySelector('#exp-csv-tasks').addEventListener('click', async () => {
      const f = await exportTasksCsv();
      showToast(`CSV indirildi: ${f}`, 'success');
    });

    this.container.querySelector('#take-snap-btn').addEventListener('click', async () => {
      await createAutoSnapshot('Kullanıcı tarafından alınan anlık görüntü');
      showToast('Anlık görüntü kaydedildi.', 'success');
      this.render();
    });

    this.container.querySelectorAll('[data-restore-snap]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Anlık Görüntüye Dön',
          message: 'Mevcut veriler seçilen anlık görüntüyle değiştirilecek. Devam edilsin mi?',
          confirmText: 'Geri Yükle',
          danger: true
        });
        if (ok) {
          await restoreAutoSnapshot(b.dataset.restoreSnap, 'replace');
          showToast('Veritabanı geri yüklendi!', 'success');
          this.render();
        }
      });
    });

    this.container.querySelector('#restore-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const mode = this.container.querySelector('#restore-mode').value;
      const text = await file.text();
      e.target.value = '';

      const runRestore = async (password = '') => {
        try {
          await parseAndRestoreBackup(text, { password, mode });
          showToast('Yedek başarıyla geri yüklendi!', 'success');
          this.render();
        } catch (err) {
          if (err.message === 'ENCRYPTED_NEEDS_PASSWORD') {
            openModal({
              title: 'Şifreli Yedek Parolası',
              size: 'sm',
              contentHtml: `
                <form id="dec-backup-form">
                  <div class="form-group">
                    <label class="form-label">Yedek Parolası</label>
                    <input class="input" type="password" name="pw" required autofocus />
                  </div>
                  <div class="flex justify-end gap-2">
                    <button type="button" class="btn btn-secondary" data-close>İptal</button>
                    <button type="submit" class="btn btn-primary">Çöz ve Yükle</button>
                  </div>
                </form>
              `,
              onMount: (body, close) => {
                body.querySelector('[data-close]').addEventListener('click', close);
                body.querySelector('#dec-backup-form').addEventListener('submit', async (ev) => {
                  ev.preventDefault();
                  const pw = String(new FormData(ev.target).get('pw'));
                  close();
                  await runRestore(pw);
                });
              }
            });
          } else {
            showToast(err.message || 'Geri yükleme başarısız.', 'error');
          }
        }
      };

      await runRestore();
    });
  }
};
