// Sign-in, two-factor and account set-up. Once someone is fully signed in, it starts the app.
import { createClient } from '@supabase/supabase-js';
import { makePlatform } from './platform.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const GOOGLE = import.meta.env.VITE_GOOGLE_LOGIN !== 'off';
const DOMAIN = import.meta.env.VITE_GOOGLE_DOMAIN || 'lcx.com';
const BUILD = import.meta.env.VITE_BUILD || 'dev';
window.LCX_VERSION = { version: import.meta.env.VITE_APP_VERSION || 'dev', commit: import.meta.env.VITE_COMMIT || 'local' };

const box = document.getElementById('authBox');
const BRAND = box.querySelector('.brand').outerHTML;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// short item links from Slack (/i/lib-12) open the item
const short = location.pathname.match(/^\/i\/([\w-]+)$/);
if (short) history.replaceState(null, '', '/#i-' + short[1]);
// Claude (or another app) asking to use LCX Helm as this person: /oauth/consent?authorization_id=...
const consentId = location.pathname.startsWith('/oauth/consent') ? new URLSearchParams(location.search).get('authorization_id') : null;

// read what kind of link brought us here before the client clears it
const hashType = new URLSearchParams(location.hash.slice(1)).get('type');
const flow = new URLSearchParams(location.search).get('flow');
const hashErr = new URLSearchParams(location.hash.slice(1)).get('error_description');
let mustSetPassword = hashType === 'invite' || hashType === 'recovery' || flow === 'invite' || flow === 'recovery';

if (!URL_ || !KEY) {
  screen('Setup needed', `<p class="err">This build has no Supabase settings. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then build again.</p>`);
  throw new Error('Missing Supabase settings');
}

const sb = window.__LCX_SB || createClient(URL_, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

function screen(title, body, after) {
  box.innerHTML = `${BRAND}<h1>${esc(title)}</h1>${body}<p class="foot">LCX Helm · for LCX team members only</p>`;
  const f = box.querySelector('form');
  if (f) setTimeout(() => f.querySelector('input')?.focus(), 30);
  after && after();
}
const err = (msg) => { const e = box.querySelector('.err'); if (e) e.textContent = msg; };
const busy = (on, label) => { const b = box.querySelector('button[type=submit]'); if (b) { b.disabled = on; if (label) b.textContent = on ? 'Please wait…' : label; } };
// drop sign-in tokens from the address, but keep a link to an item (#i-...)
const tidyUrl = () => {
  const h = location.hash;
  const keep = h && !/access_token|refresh_token|error|type=/.test(h) ? h : '';
  history.replaceState(null, '', (location.pathname.startsWith('/oauth/') ? '/' : location.pathname) + keep);
};

// ---------- screens ----------
function signIn(msg = '') {
  screen('Sign in to continue', `
    <form id="f"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required>
    <label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required>
    <button class="btn pri" type="submit">Sign in</button><p class="err" role="alert">${esc(msg)}</p></form>
    ${GOOGLE ? `<div class="or">or</div><button class="btn" id="google" type="button"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg> Continue with Google</button>` : ''}
    <div class="links"><a href="#" id="forgot">Forgot password?</a></div>`, () => {
    box.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault(); busy(true, 'Sign in');
      const { error } = await sb.auth.signInWithPassword({ email: box.querySelector('#em').value.trim(), password: box.querySelector('#pw').value });
      busy(false, 'Sign in');
      if (error) { err(/invalid/i.test(error.message) ? 'That email and password don\'t match an account.' : error.message); return; }
      next();
    };
    box.querySelector('#forgot').onclick = (e) => { e.preventDefault(); forgot(); };
    const g = box.querySelector('#google');
    if (g) g.onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.search, queryParams: { hd: DOMAIN, prompt: 'select_account' } } });
      if (error) err(error.message);
    };
  });
}

function forgot() {
  screen('Reset your password', `
    <p class="note" style="text-align:center">We'll email you a link to set a new password.</p>
    <form id="f"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required>
    <button class="btn pri" type="submit">Send reset link</button><p class="err" role="alert"></p></form>
    <div class="links"><a href="#" id="back">Back to sign in</a></div>`, () => {
    box.querySelector('#back').onclick = (e) => { e.preventDefault(); signIn(); };
    box.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault(); busy(true, 'Send reset link');
      await sb.auth.resetPasswordForEmail(box.querySelector('#em').value.trim(), { redirectTo: location.origin + location.pathname + '?flow=recovery' });
      busy(false, 'Send reset link');
      // same answer whether or not the account exists
      box.querySelector('.err').outerHTML = '<p class="ok" role="status">If that email has an account, a reset link is on its way. Check your inbox.</p>';
    };
  });
}

function setPassword(name) {
  screen(name ? `Welcome, ${name.split(' ')[0]}` : 'Set a new password', `
    <p class="note" style="text-align:center">Choose a password with at least 10 characters.</p>
    <form id="f"><label for="pw">New password</label><input id="pw" type="password" autocomplete="new-password" minlength="10" required>
    <label for="pw2">Type it again</label><input id="pw2" type="password" autocomplete="new-password" minlength="10" required>
    <button class="btn pri" type="submit">Save password</button><p class="err" role="alert"></p></form>`, () => {
    box.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault();
      const pw = box.querySelector('#pw').value, pw2 = box.querySelector('#pw2').value;
      if (pw.length < 10) return err('Use at least 10 characters.');
      if (pw !== pw2) return err('The two passwords are different.');
      busy(true, 'Save password');
      const { error } = await sb.auth.updateUser({ password: pw, data: { must_change_password: false } });
      busy(false, 'Save password');
      if (error) return err(error.message);
      mustSetPassword = false; tidyUrl(); next();
    };
  });
}

async function enrol() {
  // clear half-finished set-ups so a fresh QR code is shown
  const { data: fl } = await sb.auth.mfa.listFactors();
  for (const f of fl?.all ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'LCX Helm ' + new Date().toISOString().slice(0, 10) });
  if (error) { screen('Two-factor set-up', `<p class="err">${esc(error.message)}</p>`); return; }
  const qr = data.totp.qr_code.startsWith('data:') ? data.totp.qr_code : 'data:image/svg+xml;utf-8,' + encodeURIComponent(data.totp.qr_code);
  screen('Set up two-factor sign-in', `
    <p class="note" style="text-align:center">Scan this with Google Authenticator, Microsoft Authenticator or 1Password, then enter the 6-digit code it shows.</p>
    <div class="qr"><img src="${esc(qr)}" alt="QR code for your authenticator app"></div>
    <p class="note" style="text-align:center;margin-bottom:4px">Can't scan? Enter this key instead:</p><div class="secret">${esc(data.totp.secret)}</div>
    <form id="f"><label for="code">6-digit code</label><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
    <button class="btn pri" type="submit">Turn on and continue</button><p class="err" role="alert"></p></form>
    <div class="links"><a href="#" id="out">Sign out</a></div>`, () => {
    box.querySelector('#out').onclick = (e) => { e.preventDefault(); sb.auth.signOut().then(() => signIn()); };
    box.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault(); busy(true, 'Turn on and continue');
      const { error: vErr } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: box.querySelector('#code').value.trim() });
      busy(false, 'Turn on and continue');
      if (vErr) return err('That code didn\'t work. Check the time on your phone and try the newest code.');
      next();
    };
  });
}

function verify(factors) {
  screen('Enter your two-factor code', `
    <p class="note" style="text-align:center">Open your authenticator app and enter the 6-digit code for LCX Helm.</p>
    <form id="f"><label for="code">6-digit code</label><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
    <button class="btn pri" type="submit">Verify</button><p class="err" role="alert"></p></form>
    <div class="links"><a href="#" id="out">Use a different account</a></div>
    <p class="note" style="text-align:center;margin-top:12px">Lost your phone? Ask an LCX Helm admin to reset your two-factor.</p>`, () => {
    box.querySelector('#out').onclick = (e) => { e.preventDefault(); sb.auth.signOut().then(() => signIn()); };
    box.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault(); busy(true, 'Verify');
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factors[0].id, code: box.querySelector('#code').value.trim() });
      busy(false, 'Verify');
      if (error) return err('That code didn\'t work. Try the newest code in your app.');
      next();
    };
  });
}

function noAccess(email) {
  screen('No access yet', `
    <p style="text-align:center">${esc(email)} doesn't have an LCX Helm account, or it has been disabled.</p>
    <p class="note" style="text-align:center">Ask an LCX Helm admin to invite you.</p>
    <button class="btn" id="out" type="button">Sign out</button>`, () => {
    box.querySelector('#out').onclick = () => sb.auth.signOut().then(() => signIn());
  });
}

// "Allow Claude to use LCX Helm as you?"
async function consent(id, me) {
  const { data, error } = await sb.auth.oauth.getAuthorizationDetails(id);
  if (error) { screen('Connection request expired', `<p class="err">${esc(error.message)}</p><p class="note" style="text-align:center">Go back to Claude and connect LCX Helm again.</p>`); return; }
  if (data.redirect_url) { location.replace(data.redirect_url); return; }   // approved before
  const app = data.client?.name || data.client?.client_name || 'An app';
  const canEdit = me.role !== 'viewer';
  screen(`Allow ${app} to use LCX Helm?`, `
    <p class="note" style="text-align:center">${esc(app)} will act as <b>${esc(me.name)}</b> (${esc(me.role)}), with the same access you have.</p>
    <ul class="consent">
      <li>See workspaces, items, sprints, releases and the team list</li>
      ${canEdit ? '<li>Create and update items, assign people and add comments</li>' : '<li>View only: your role can\'t change anything</li>'}
      <li>Every change shows in the history under your name</li>
    </ul>
    <p class="note" style="text-align:center">Only allow this if you started it from ${esc(app)} just now.</p>
    <button class="btn pri" id="allow" type="button">Allow</button>
    <button class="btn" id="deny" type="button" style="margin-top:8px">Cancel</button><p class="err" role="alert"></p>`, () => {
    const decide = async (ok) => {
      box.querySelectorAll('button').forEach((b) => (b.disabled = true));
      const r = ok ? await sb.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }) : await sb.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
      if (r.error) { box.querySelectorAll('button').forEach((b) => (b.disabled = false)); return err(r.error.message); }
      screen(ok ? 'Connected' : 'Cancelled', `<p class="note" style="text-align:center">${ok ? `Taking you back to ${esc(app)}…` : 'Nothing was shared.'}</p>`);
      if (r.data?.redirect_url) location.replace(r.data.redirect_url);
    };
    box.querySelector('#allow').onclick = () => decide(true);
    box.querySelector('#deny').onclick = () => decide(false);
  });
}

// ---------- the decision ----------
let started = false;
async function next() {
  if (started) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { signIn(hashErr ? hashErr.replace(/\+/g, ' ') : ''); return; }

  const { data: me } = await sb.from('members').select('user_id,email,name,role,active').eq('user_id', session.user.id).maybeSingle();
  if (!me || !me.active) { noAccess(session.user.email); return; }

  if (session.user.user_metadata?.must_change_password) mustSetPassword = true;
  if (mustSetPassword) { setPassword(hashType === 'invite' || flow === 'invite' ? me.name : ''); return; }

  const { data: lvl } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (lvl.currentLevel !== 'aal2') {
    const { data: fl } = await sb.auth.mfa.listFactors();
    const totp = (fl?.totp ?? []).filter((f) => f.status === 'verified');
    if (totp.length) verify(totp); else enrol();
    return;
  }

  // fully signed in (with two-factor): approve a connection request, or start the app
  if (consentId) { started = true; consent(consentId, me); return; }
  const { data: members } = await sb.from('members').select('user_id,email,name,role,active').order('name');
  started = true;
  tidyUrl();
  try { localStorage.setItem('lcx.me', JSON.stringify(me.name)); } catch { /* private mode */ }
  makePlatform(sb, session, me, members || [me]);
  document.body.classList.remove('authing');
  for (const f of ['core', 'views', 'ui']) {
    await new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = `/app/${f}.js?v=${BUILD}`; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + f));
      document.body.appendChild(s);
    });
  }
}

sb.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') { mustSetPassword = true; if (!started) next(); }
  if (event === 'SIGNED_OUT' && started) location.replace(location.pathname);
});

next().catch((e) => screen('Something went wrong', `<p class="err">${esc(e.message || e)}</p><button class="btn" id="again" type="button">Try again</button>`, () => { box.querySelector('#again').onclick = () => location.reload(); }));
