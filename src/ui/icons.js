const SPRITE_URL = new URL('../../assets/phosphor-icons.svg', import.meta.url).href;

const ICON_NAMES = new Set([
  'house', 'calendar-dots', 'note-pencil', 'lock-key', 'wallet', 'rocket-launch',
  'chart-bar', 'gear', 'calendar-blank', 'clock', 'folder-simple', 'pencil-simple',
  'trash', 'check-circle', 'flame', 'target', 'warning', 'push-pin', 'eye',
  'eye-slash', 'link-simple', 'check-square', 'cloud', 'database', 'arrows-clockwise',
  'shield-check', 'bell', 'bell-slash', 'download-simple', 'arrow-counter-clockwise',
  'sign-out', 'magnifying-glass', 'dice-five', 'user-circle', 'users-four', 'file-lock',
  'file-text', 'upload-simple', 'plugs-connected', 'moon', 'sun', 'list', 'caret-left',
  'caret-right', 'lock-key-open', 'floppy-disk', 'envelope-simple', 'cloud-arrow-up',
  'test-tube', 'plus', 'info', 'x-circle', 'square'
]);

function getIconReference(name, variant = 'regular') {
  if (!ICON_NAMES.has(name)) throw new Error(`Bilinmeyen ikon: ${name}`);
  return `${SPRITE_URL}#${name}${variant === 'fill' ? '-fill' : ''}`;
}

export function icon(name, { size = 18, className = '', variant = 'regular' } = {}) {
  const reference = getIconReference(name, variant);
  return `<svg class="ui-icon ${className}" width="${size}" height="${size}" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><use href="${reference}"></use></svg>`;
}

export function iconBadge(name, className = '') {
  return `<span class="icon-badge ${className}" aria-hidden="true">${icon(name, { size: 20 })}</span>`;
}

export function navigationIcon(name) {
  const outline = getIconReference(name);
  const solid = getIconReference(name, 'fill');
  return `<span class="icon-badge nav-icon-badge" aria-hidden="true"><svg class="ui-icon nav-icon-regular" viewBox="0 0 256 256"><use href="${outline}"></use></svg><svg class="ui-icon nav-icon-fill" viewBox="0 0 256 256"><use href="${solid}"></use></svg></span>`;
}
