
let savedIds=new Set();
function saveButton(id){return '<button type="button" class="btn-outline btn-sm fc-save" data-save-id="'+Number(id)+'" aria-pressed="'+savedIds.has(Number(id))+'">'+(savedIds.has(Number(id))?'♥ Tersimpan':'♡ Simpan')+'</button>';}
function refreshSaveButtons(){document.querySelectorAll('[data-save-id]').forEach(b=>{const on=savedIds.has(Number(b.dataset.saveId));b.setAttribute('aria-pressed',String(on));b.textContent=on?'♥ Tersimpan':'♡ Simpan';});}
async function refreshSaved(page){try{const r=await apiFetch('/tersimpan'+(page?'?page='+Number(page):'?ids=1'));savedIds=new Set(r.ids.map(Number));refreshSaveButtons();return r;}catch(e){return null;}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-save-id]');if(!b)return;e.preventDefault();const id=Number(b.dataset.saveId);b.disabled=true;try{const removing=savedIds.has(id);await apiFetch('/tersimpan/'+id,{method:removing?'DELETE':'PUT'});if(removing)savedIds.delete(id);else savedIds.add(id);refreshSaveButtons();document.dispatchEvent(new Event('savedchange'));}catch(e){toast(e.message,'error');}finally{b.disabled=false;}});
document.addEventListener('DOMContentLoaded',()=>{if(localStorage.getItem('token'))refreshSaved();});
