/**
 * DOKUYUCU - Zengin Not Yonetimi Modulu
 * Kategoriler, arama, sabitleme, Markdown onizleme ve kontrol listesi
 */

import { db } from '../../core/db.js';
import { renderMarkdown } from '../../core/markdown.js';
import { escapeHtml, formatDateTimeTR, debounce, uuid } from '../../core/utils.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { showToast } from '../../ui/toast.js';
import { icon } from '../../ui/icons.js';

const CATEGORIES = ['Tümü', 'Kişisel', 'İş', 'Fikir', 'Proje', 'Diğer'];

export const notesModule = {
  id: 'notes',
  title: 'Notlar',
  icon: 'note-pencil',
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
    const [notes, projects] = await Promise.all([
      db.getAll('notes'),
      db.getAll('projects')
    ]);
    const projectMap = new Map(projects.map((p) => [p.id, p.title]));

    const q = this.state.search.trim().toLowerCase();
    const filtered = notes
      .filter((n) => {
        if (this.state.category !== 'Tümü' && n.category !== this.state.category) return false;
        if (!q) return true;
        const clMatch = (n.checklist || []).some((c) => (c.text || '').toLowerCase().includes(q));
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          clMatch
        );
      })
      .sort((a, b) => {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    this.container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex flex-wrap items-center gap-2" style="flex:1;min-width:240px;">
          <input id="note-search" class="input" style="max-width:300px;" type="search" placeholder="Notlarda ara (başlık, içerik, madde, etiket)..." value="${escapeHtml(this.state.search)}" />
          <select id="note-cat" class="select" style="max-width:160px;">
            ${CATEGORIES.map((c) => `<option value="${c}" ${this.state.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <button id="add-note-btn" class="btn btn-primary btn-sm">${icon('plus')} Yeni Not</button>
      </div>

      ${
        filtered.length === 0
          ? '<div class="empty-state">Kriterlere uygun not bulunamadı.</div>'
          : `<div class="grid grid-3">
              ${filtered
                .map((n) => {
                  const projTitle = n.projectId ? projectMap.get(n.projectId) : null;
                  const cl = n.checklist || [];
                  const clDone = cl.filter((c) => c.done).length;

                  return `
                  <article class="card flex flex-col justify-between" style="gap:10px;">
                    <div>
                      <div class="flex items-center justify-between gap-2 mb-2">
                        <span class="badge badge-primary">${escapeHtml(n.category || 'Diğer')}</span>
                        <div class="flex gap-1">
                          <button class="btn btn-ghost btn-sm" data-view-note="${n.id}" title="Önizle" aria-label="Önizle">${icon('eye')}</button>
                          <button class="btn btn-ghost btn-sm ${n.pinned ? 'text-primary' : ''}" data-pin-note="${n.id}" title="${n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}" aria-label="${n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}">${icon('push-pin')}</button>
                          <button class="btn btn-ghost btn-sm" data-edit-note="${n.id}" title="Düzenle" aria-label="Düzenle">${icon('pencil-simple')}</button>
                          <button class="btn btn-ghost btn-sm" data-del-note="${n.id}" title="Sil" aria-label="Sil">${icon('trash')}</button>
                        </div>
                      </div>
                      <h3 class="card-title mb-2" style="cursor:pointer;" data-view-note="${n.id}">${escapeHtml(n.title)}</h3>
                      <div class="text-sm text-muted" style="max-height:108px;overflow:hidden;">
                        ${renderMarkdown(n.content || '')}
                      </div>
                    </div>
                    <div>
                      <div class="flex flex-wrap gap-1 mb-2">
                        ${cl.length ? `<span class="badge badge-success">${icon('check-square')} ${clDone}/${cl.length}</span>` : ''}
                        ${projTitle ? `<span class="badge">${icon('folder-simple')} ${escapeHtml(projTitle)}</span>` : ''}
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

    this.container.querySelector('#note-search').addEventListener(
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

    this.container.querySelectorAll('[data-view-note]').forEach((el) => {
      el.addEventListener('click', async () => {
        const note = await db.get('notes', el.dataset.viewNote);
        if (note) this.openPreviewModal(note);
      });
    });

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
          message: 'Bu not ve ekleri kalıcı olarak silinecek. Devam edilsin mi?',
          confirmText: 'Sil',
          danger: true
        });
        if (ok) {
          const noteId = b.dataset.delNote;
          const atts = await db.getByIndex('note_attachments', 'noteId', noteId);
          for (const a of atts) {
            await db.delete('note_attachments', a.id, { silent: true });
          }
          await db.delete('notes', noteId);
          showToast('Not ve ekleri silindi.', 'info');
          this.render();
        }
      });
    });
  },

  async openPreviewModal(note) {
    const cl = note.checklist || [];

    openModal({
      title: escapeHtml(note.title),
      size: 'lg',
      contentHtml: `
        <div class="flex flex-wrap gap-2 mb-3">
          <span class="badge badge-primary">${escapeHtml(note.category || 'Diğer')}</span>
          ${(note.tags || []).map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join('')}
        </div>

        <div class="card mb-3" style="background:var(--card-bg);">
          ${note.content ? renderMarkdown(note.content) : '<span class="text-sm text-muted">İçerik yok.</span>'}
        </div>

        ${
          cl.length
            ? `<div class="mb-3">
                <div class="form-label mb-2">Kontrol Listesi</div>
                <div class="list" id="preview-checklist">
                  ${cl
                    .map(
                      (c) => `
                    <label class="checklist-row ${c.done ? 'done' : ''}" style="cursor:pointer;">
                      <input type="checkbox" data-pv-check="${c.id}" ${c.done ? 'checked' : ''} />
                      <span>${escapeHtml(c.text)}</span>
                    </label>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }

        <div class="flex justify-end gap-2 mt-4">
          <button type="button" class="btn btn-secondary" data-edit-from-pv>${icon('pencil-simple')} Düzenle</button>
          <button type="button" class="btn btn-primary" data-close>Kapat</button>
        </div>
      `,
      onMount: (body, close) => {
        body.querySelector('[data-close]').addEventListener('click', close);
        body.querySelector('[data-edit-from-pv]').addEventListener('click', () => {
          close();
          this.openNoteModal(note);
        });

        body.querySelectorAll('[data-pv-check]').forEach((cb) => {
          cb.addEventListener('change', async () => {
            const item = (note.checklist || []).find((x) => x.id === cb.dataset.pvCheck);
            if (!item) return;
            item.done = cb.checked;
            cb.closest('.checklist-row').classList.toggle('done', cb.checked);
            await db.put('notes', note);
            this.render();
          });
        });
      }
    });
  },

  async openNoteModal(note = null) {
    const projects = await db.getAll('projects');
    const checklistDraft = (note?.checklist || []).map((c) => ({ ...c }));

    openModal({
      title: note ? 'Notu Düzenle' : 'Yeni Zengin Not',
      size: 'lg',
      contentHtml: `
        <form id="note-form">
          <div class="form-group">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" required value="${escapeHtml(note?.title || '')}" placeholder="Not başlığı" />
          </div>
          <div class="grid grid-3">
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
            <div class="form-group">
              <label class="form-label">Etiketler (virgülle)</label>
              <input class="input" name="tags" value="${escapeHtml((note?.tags || []).join(', '))}" placeholder="toplantı, fikir" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">İçerik</label>
            <div class="editor-shell">
              <div class="editor-topbar">
                <div class="editor-toolbar" id="md-toolbar">
                  <button type="button" class="editor-tool-btn" data-md-act="bold" title="Kalın (Ctrl+B)"><strong>B</strong></button>
                  <button type="button" class="editor-tool-btn" data-md-act="italic" title="İtalik (Ctrl+I)"><em>I</em></button>
                  <button type="button" class="editor-tool-btn" data-md-act="strike" title="Üstü Çizili"><s>S</s></button>
                  <span class="editor-tool-sep"></span>
                  <button type="button" class="editor-tool-btn" data-md-act="h1" title="Büyük Başlık">H1</button>
                  <button type="button" class="editor-tool-btn" data-md-act="h2" title="Alt Başlık">H2</button>
                  <span class="editor-tool-sep"></span>
                  <button type="button" class="editor-tool-btn" data-md-act="ul" title="Madde Listesi">• Liste</button>
                  <button type="button" class="editor-tool-btn" data-md-act="ol" title="Numaralı Liste">1. Liste</button>
                  <button type="button" class="editor-tool-btn" data-md-act="check" title="Görev Maddesi">${icon('check-square')}</button>
                  <span class="editor-tool-sep"></span>
                  <button type="button" class="editor-tool-btn" data-md-act="quote" title="Alıntı">${icon('file-text')}</button>
                  <button type="button" class="editor-tool-btn" data-md-act="code" title="Kod">&lt;/&gt;</button>
                  <button type="button" class="editor-tool-btn" data-md-act="link" title="Bağlantı">${icon('link-simple')}</button>
                </div>
                <div class="editor-mode-tabs">
                  <button type="button" class="editor-mode-btn active" data-ed-mode="write">${icon('pencil-simple')} Yaz</button>
                  <button type="button" class="editor-mode-btn" data-ed-mode="split">${icon('list')} Bölünmüş</button>
                  <button type="button" class="editor-mode-btn" data-ed-mode="preview">${icon('eye')} Önizle</button>
                </div>
              </div>
              <div id="editor-body-area" class="editor-body-area">
                <textarea id="note-content-input" class="editor-textarea" name="content" placeholder="Notunuzu buraya yazın...">${escapeHtml(note?.content || '')}</textarea>
                <div id="note-md-preview" class="editor-preview-pane" style="display:none;"></div>
              </div>
              <div class="editor-footer">
                <span id="editor-stats">0 kelime • 0 karakter</span>
                <span>Biçimlendirme: Ctrl+B / Ctrl+I</span>
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Kontrol Listesi (Checklist)</label>
            <div class="flex gap-2 mb-2">
              <input id="cl-new-input" class="input" type="text" placeholder="Yeni kontrol maddesi yazın..." />
              <button type="button" id="cl-add-btn" class="btn btn-secondary btn-sm">${icon('plus')} Ekle</button>
            </div>
            <div id="cl-list" class="list"></div>
          </div>

          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-secondary" data-close>İptal</button>
            <button type="submit" class="btn btn-primary">${note ? 'Güncelle' : 'Kaydet'}</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        const contentInput = body.querySelector('#note-content-input');
        const previewBox = body.querySelector('#note-md-preview');
        const editorArea = body.querySelector('#editor-body-area');
        const statsEl = body.querySelector('#editor-stats');
        let editorMode = 'write';

        const updateEditorMeta = () => {
          const val = contentInput.value;
          const words = val.trim() ? val.trim().split(/\s+/).length : 0;
          statsEl.textContent = `${words} kelime • ${val.length} karakter`;
          if (editorMode === 'preview' || editorMode === 'split') {
            previewBox.innerHTML = val.trim()
              ? renderMarkdown(val)
              : '<span class="text-sm text-muted">Önizlenecek içerik yok.</span>';
          }
        };

        const setEditorMode = (mode) => {
          editorMode = mode;
          body.querySelectorAll('[data-ed-mode]').forEach((b) => {
            b.classList.toggle('active', b.dataset.edMode === mode);
          });
          editorArea.classList.toggle('split', mode === 'split');
          contentInput.style.display = mode === 'preview' ? 'none' : 'block';
          previewBox.style.display = mode === 'write' ? 'none' : 'block';
          updateEditorMeta();
        };

        body.querySelectorAll('[data-ed-mode]').forEach((b) => {
          b.addEventListener('click', () => setEditorMode(b.dataset.edMode));
        });

        const applyFormat = (act) => {
          const start = contentInput.selectionStart;
          const end = contentInput.selectionEnd;
          const val = contentInput.value;
          const sel = val.slice(start, end);

          const wrap = (before, after, placeholder) => {
            const inner = sel || placeholder;
            const next = val.slice(0, start) + before + inner + after + val.slice(end);
            contentInput.value = next;
            contentInput.focus();
            contentInput.setSelectionRange(start + before.length, start + before.length + inner.length);
          };

          const linePrefix = (prefix, placeholder) => {
            const lineStart = val.lastIndexOf('\n', start - 1) + 1;
            const insert = sel ? sel.split('\n').map((l) => `${prefix}${l}`).join('\n') : `${prefix}${placeholder}`;
            const replaceFrom = sel ? start : lineStart;
            const replaceTo = sel ? end : start;
            contentInput.value = val.slice(0, replaceFrom) + insert + val.slice(replaceTo);
            contentInput.focus();
          };

          if (act === 'bold') wrap('**', '**', 'kalın metin');
          else if (act === 'italic') wrap('*', '*', 'italik metin');
          else if (act === 'strike') wrap('~~', '~~', 'üstü çizili');
          else if (act === 'h1') linePrefix('# ', 'Başlık');
          else if (act === 'h2') linePrefix('## ', 'Alt Başlık');
          else if (act === 'ul') linePrefix('- ', 'Liste maddesi');
          else if (act === 'ol') linePrefix('1. ', 'Numaralı madde');
          else if (act === 'check') linePrefix('- [ ] ', 'Yapılacak madde');
          else if (act === 'quote') linePrefix('> ', 'Alıntı');
          else if (act === 'code') {
            if (sel.includes('\n')) wrap('\n```\n', '\n```\n', 'kod');
            else wrap('`', '`', 'kod');
          } else if (act === 'link') wrap('[', '](https://)', sel || 'Bağlantı metni');

          updateEditorMeta();
        };

        body.querySelectorAll('[data-md-act]').forEach((b) => {
          b.addEventListener('click', () => applyFormat(b.dataset.mdAct));
        });

        contentInput.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            applyFormat('bold');
          } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
            e.preventDefault();
            applyFormat('italic');
          }
        });
        contentInput.addEventListener('input', updateEditorMeta);
        updateEditorMeta();

        const renderChecklist = () => {
          const host = body.querySelector('#cl-list');
          if (!checklistDraft.length) {
            host.innerHTML = '<div class="text-xs text-muted">Henüz kontrol maddesi eklenmedi.</div>';
            return;
          }
          host.innerHTML = checklistDraft
            .map(
              (c) => `
            <div class="checklist-row ${c.done ? 'done' : ''}">
              <input type="checkbox" data-cl-toggle="${c.id}" ${c.done ? 'checked' : ''} />
              <span style="flex:1;">${escapeHtml(c.text)}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-cl-del="${c.id}" aria-label="Maddeden sil">${icon('x-circle')}</button>
            </div>`
            )
            .join('');

          host.querySelectorAll('[data-cl-toggle]').forEach((cb) => {
            cb.addEventListener('change', () => {
              const item = checklistDraft.find((x) => x.id === cb.dataset.clToggle);
              if (item) {
                item.done = cb.checked;
                renderChecklist();
              }
            });
          });
          host.querySelectorAll('[data-cl-del]').forEach((b) => {
            b.addEventListener('click', () => {
              const idx = checklistDraft.findIndex((x) => x.id === b.dataset.clDel);
              if (idx >= 0) {
                checklistDraft.splice(idx, 1);
                renderChecklist();
              }
            });
          });
        };

        const addClItem = () => {
          const inp = body.querySelector('#cl-new-input');
          const txt = inp.value.trim();
          if (!txt) return;
          checklistDraft.push({ id: uuid(), text: txt, done: false });
          inp.value = '';
          renderChecklist();
        };

        body.querySelector('#cl-add-btn').addEventListener('click', addClItem);
        body.querySelector('#cl-new-input').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addClItem();
          }
        });
        renderChecklist();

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
            checklist: checklistDraft,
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
