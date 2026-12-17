/**
 * DOKUYUCU - Not Yonetimi Modulu
 * Kategoriler, arama, sabitleme, etiketler ve proje baglantisi
 */

import { db } from '../../core/db.js';
import { escapeHtml, formatDateTimeTR, debounce } from '../../core/utils.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { showToast } from '../../ui/toast.js';

const CATEGORIES = ['Tümü', 'Kişisel', 'İş', 'Fikir', 'Proje', 'Diğer'];

export const notesModule = {
  id: 'notes',
  title: 'Notlar',
  icon: '📝',
  order: 3,

  state: {
    search: '',
    category: 'Tümü'
  },

  async mount(container) {
    this.container = container;
    await this.render();
  },

  unmount() {},

  async render() {
    const [notes, projects] = await Promise.all([db.getAll('notes'), db.getAll('projects')]);
    const projectMap = new Map(projects.map((p) => [p.id, p.title]));

    const q = this.state.search.trim().toLowerCase();
    const filtered = notes
      .filter((n) => {
        if (this.state.category !== 'Tümü' && n.category !== this.state.category) return false;
        if (!q) return true;
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    this.container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex flex-wrap items-center gap-2" style="flex:1;min-width:240px;">
          <input id="note-search" class="input" style="max-width:300px;" type="search" placeholder="Notlarda ara (başlık, içerik, etiket)..." value="${escapeHtml(this.state.search)}" />
          <select id="note-cat" class="select" style="max-width:160px;">
            ${CATEGORIES.map((c) => `<option value="${c}" ${this.state.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <button id="add-note-btn" class="btn btn-primary btn-sm">+ Yeni Not</button>
      </div>

      ${
        filtered.length === 0
          ? '<div class="empty-state">Kriterlere uygun not bulunamadı.</div>'
          : `<div class="grid grid-3">
              ${filtered
                .map((n) => {
                  const projTitle = n.projectId ? projectMap.get(n.projectId) : null;
                  return `
                  <article class="card flex flex-col justify-between" style="gap:10px;">
                    <div>
                      <div class="flex items-center justify-between gap-2 mb-2">
                        <span class="badge badge-primary">${escapeHtml(n.category || 'Diğer')}</span>
                        <div class="flex gap-1">
                          <button class="btn btn-ghost btn-sm" data-pin-note="${n.id}" title="${n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}">${n.pinned ? '📌' : '📍'}</button>
                          <button class="btn btn-ghost btn-sm" data-edit-note="${n.id}" title="Düzenle">✏️</button>
                          <button class="btn btn-ghost btn-sm" data-del-note="${n.id}" title="Sil">🗑️</button>
                        </div>
                      </div>
                      <h3 class="card-title mb-2">${escapeHtml(n.title)}</h3>
                      <p class="text-sm text-muted" style="white-space:pre-line;max-height:110px;overflow:hidden;margin:0;">${escapeHtml(n.content || '')}</p>
                    </div>
                    <div>
                      <div class="flex flex-wrap gap-1 mb-2">
                        ${projTitle ? `<span class="badge">📁 ${escapeHtml(projTitle)}</span>` : ''}
                        ${(n.tags || []).map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join('')}
                      </div>
                      <div class="text-xs text-muted">Güncelleme: ${formatDateTimeTR(n.updatedAt)}</div>
                    </div>
                  </article>
                `;
                })
                .join('')}
            </div>`
      }
    `;

    const searchInput = this.container.querySelector('#note-search');
    searchInput.addEventListener(
      'input',
      debounce((e) => {
        this.state.search = e.target.value;
        this.render();
      }, 250)
    );

    this.container.querySelector('#note-cat').addEventListener('change', (e) => {
      this.state.category = e.target.value;
      this.render();
    });

    this.container.querySelector('#add-note-btn').addEventListener('click', () => this.openNoteModal());

    this.container.querySelectorAll('[data-pin-note]').forEach((b) => {
      b.addEventListener('click', async () => {
        const note = await db.get('notes', b.dataset.pinNote);
        if (!note) return;
        note.pinned = !note.pinned;
        await db.put('notes', note);
        this.render();
      });
    });

    this.container.querySelectorAll('[data-edit-note]').forEach((b) => {
      b.addEventListener('click', async () => {
        const note = await db.get('notes', b.dataset.editNote);
        if (note) this.openNoteModal(note);
      });
    });

    this.container.querySelectorAll('[data-del-note]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Notu Sil',
          message: 'Bu not kalıcı olarak silinecek. Devam edilsin mi?',
          confirmText: 'Sil',
          danger: true
        });
        if (ok) {
          await db.delete('notes', b.dataset.delNote);
          showToast('Not silindi.', 'info');
          this.render();
        }
      });
    });
  },

  async openNoteModal(note = null) {
    const projects = await db.getAll('projects');
    openModal({
      title: note ? 'Notu Düzenle' : 'Yeni Not',
      size: 'md',
      contentHtml: `
        <form id="note-form">
          <div class="form-group">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" required value="${escapeHtml(note?.title || '')}" placeholder="Not başlığı" />
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Kategori</label>
              <select class="select" name="category">
                ${CATEGORIES.filter((c) => c !== 'Tümü')
                  .map((c) => `<option value="${c}" ${note?.category === c ? 'selected' : ''}>${c}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Proje (İsteğe bağlı)</label>
              <select class="select" name="projectId">
                <option value="">— Proje Yok —</option>
                ${projects
                  .map(
                    (p) =>
                      `<option value="${p.id}" ${note?.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.title)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Etiketler (virgülle ayırın)</label>
            <input class="input" name="tags" value="${escapeHtml((note?.tags || []).join(', '))}" placeholder="örn: toplantı, alışveriş, fikir" />
          </div>
          <div class="form-group">
            <label class="form-label">İçerik *</label>
            <textarea class="textarea" name="content" style="min-height:160px;" required placeholder="Notunuzu buraya yazın...">${escapeHtml(note?.content || '')}</textarea>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-secondary" data-close>İptal</button>
            <button type="submit" class="btn btn-primary">${note ? 'Güncelle' : 'Kaydet'}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('[data-close]').addEventListener('click', close);
        body.querySelector('#note-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const tagsRaw = String(fd.get('tags') || '');
          const tags = tagsRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          await db.put('notes', {
            ...(note || {}),
            title: String(fd.get('title')).trim(),
            category: fd.get('category') || 'Kişisel',
            projectId: fd.get('projectId') || '',
            tags,
            content: String(fd.get('content') || '').trim(),
            pinned: !!note?.pinned
          });
          showToast(note ? 'Not güncellendi.' : 'Not kaydedildi.', 'success');
          close();
          this.render();
        });
      }
    });
  }
};
