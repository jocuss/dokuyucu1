/**
 * DOKUYUCU - Cevrimdisi ve Senkronizasyon Durum Katmani
 * Tum veriler yerel IndexedDB'de saklanir. Bu katman cevrimdisi durumu izler
 * ve gelecekte E2EE (uctan uca sifreli) uzak senkronizasyon icin temel saglar.
 */

import { eventBus } from './eventBus.js';

class SyncEngine {
  constructor() {
    this.online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.mode = 'local-only';
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.online = true;
        eventBus.emit('network:changed', { online: true });
      });
      window.addEventListener('offline', () => {
        this.online = false;
        eventBus.emit('network:changed', { online: false });
      });
    }
  }

  getStatus() {
    return {
      online: this.online,
      mode: this.mode,
      label: this.online ? 'Yerel Depolama (Çevrimiçi)' : 'Çevrimdışı Mod (Tam Erişim)',
      syncSupported: false,
      note: 'Verileriniz yalnızca bu cihazdaki IndexedDB veritabanında saklanır. Bulut senkronizasyonu henüz etkin değildir; cihazlar arası taşıma için Şifreli Yedekleme kullanabilirsiniz.'
    };
  }
}

export const syncEngine = new SyncEngine();
