// Private family file. Content is never bundled here; it is read from
// public.owner_private_records, whose RLS returns the row only to gussyandgrymm@gmail.com.
import { CONFIG } from './js/config.js';
import { mountTomes } from './js/tome.js';
import { renderGranaryRecord } from './js/granary-view.js';

const SDK = 'https://esm.sh/@supabase/supabase-js@2.118.0';
const gate = document.getElementById('gate');
const gateMsg = document.getElementById('gate-msg');
const form = document.getElementById('signin');
const errEl = document.getElementById('signin-err');
const record = document.getElementById('record');


async function render(row, sb) {
  const imageUrl = await signedPlate(sb, row);
  record.innerHTML = renderGranaryRecord(row, imageUrl);
  gate.hidden = true;
  record.hidden = false;
  document.title = `${row.name} · Private family file · Twysted Deeds`;
  mountTomes(record, { openScroll: false });
}

// Short-lived signed URL for the family plate in the private owner-private bucket (RLS: owner account only).
async function signedPlate(sb, row) {
  const path = row?.card?.image_path;
  if (!path) return '';
  try {
    const { data, error } = await sb.storage.from(row.card.image_bucket || 'owner-private').createSignedUrl(path, 3600);
    return error ? '' : (data?.signedUrl || '');
  } catch { return ''; }
}

function showGate(msg, withForm) {
  record.hidden = true;
  record.innerHTML = '';
  gate.hidden = false;
  gateMsg.textContent = msg;
  form.hidden = !withForm;
}

async function main() {
  const { createClient } = await import(SDK);
  const sb = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey, { auth: { persistSession: true, detectSessionInUrl: true, storageKey: 'td-auth' } });

  async function load() {
    const { data: sess } = await sb.auth.getSession();
    if (!sess?.session) { showGate('Sign in with the Gussy & Grymm account to open this family file.', true); return; }
    const { data: userData } = await sb.auth.getUser();
    if (!userData?.user) { showGate('Sign in with the Gussy & Grymm account to open this family file.', true); return; }
    const { data, error } = await sb.from('owner_private_records')
      .select('id,name,style_theme,card,scroll,dossier,dossier_md,full_dossier_md,theme')
      .limit(1)
      .maybeSingle();
    if (error || !data) { showGate('This family file is private and is not available on this account.', false); return; }
    await render(data, sb);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    const f = new FormData(form);
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get('email') || '').trim(), password: String(f.get('password') || '') });
    if (error) { errEl.textContent = error.message; errEl.hidden = false; return; }
    form.reset();
    await load();
  });
  sb.auth.onAuthStateChange(() => { load().catch(() => {}); });
  await load();
}

main().catch((e) => { showGate('Could not open the family file: ' + (e?.message || e), false); });
