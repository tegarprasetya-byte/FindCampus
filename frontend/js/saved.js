let savedIds = new Set();
// Keep the original text-style button on detail/saved pages, but use a compact
// bookmark icon for catalog cards (as in the approved card design).
function saveButton(id, { compact = false } = {}) {
  const key = Number(id);
  const on = savedIds.has(key);
  const label = on ? 'Hapus dari tersimpan' : 'Simpan laporan';
  const icon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4.5h12a1.5 1.5 0 0 1 1.5 1.5v15L12 16l-7.5 5V6A1.5 1.5 0 0 1 6 4.5Z"/></svg>';
  return '<button type="button" class="' + (compact ? 'fc-save pc-save-icon' : 'btn-outline btn-sm fc-save') +
    '" data-save-id="' + key + '" data-save-compact="' + (compact ? '1' : '0') +
    '" aria-label="' + label + '" title="' + label + '" aria-pressed="' + on + '">' +
    (compact ? icon : (on ? '♥ Tersimpan' : '♡ Simpan')) + '</button>';
}
function refreshSaveButtons() {
  document.querySelectorAll('[data-save-id]').forEach(b => {
    const on = savedIds.has(Number(b.dataset.saveId));
    const label = on ? 'Hapus dari tersimpan' : 'Simpan laporan';
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', label);
    b.title = label;
    if (b.dataset.saveCompact !== '1') b.textContent = on ? '♥ Tersimpan' : '♡ Simpan';
  });
}
async function refreshSaved(page) {
  try {
    const r = await apiFetch('/tersimpan' + (page ? '?page=' + Number(page) : '?ids=1'));
    savedIds = new Set(r.ids.map(Number));
    refreshSaveButtons();
    return r;
  } catch (e) { return null; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-save-id]');
  if (!b) return;
  e.preventDefault();
  const id = Number(b.dataset.saveId);
  b.disabled = true;
  try {
    const removing = savedIds.has(id);
    await apiFetch('/tersimpan/' + id, { method: removing ? 'DELETE' : 'PUT' });
    if (removing) savedIds.delete(id);
    else savedIds.add(id);
    refreshSaveButtons();
    document.dispatchEvent(new Event('savedchange'));
  } catch (e) { toast(e.message, 'error'); }
  finally { b.disabled = false; }
});
document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('token')) refreshSaved();
});
