// Sign-up, log-in, email-code verification and password reset against the app's /api/auth proxy
// (Neon Auth). Calls onSignedIn() once a session exists.
const authView = document.querySelector('#auth-view');
const forms = {
  'sign-in': document.querySelector('#sign-in-form'),
  'sign-up': document.querySelector('#sign-up-form'),
  verify: document.querySelector('#verify-form'),
  forgot: document.querySelector('#forgot-form'),
  reset: document.querySelector('#reset-form')
};

const MESSAGES = {
  INVALID_EMAIL_OR_PASSWORD: 'Incorrect email or password.',
  INVALID_OTP: 'That code is incorrect or has expired.',
  OTP_EXPIRED: 'That code is incorrect or has expired.',
  TOO_MANY_ATTEMPTS: 'That code is incorrect or has expired.',
  RESET_CODE_INVALID: 'This code is invalid or has expired.',
  RESET_CODE_SENT: 'If an account exists for that email, we sent a reset code.',
  PASSWORD_TOO_SHORT: 'Password must be at least 8 characters.',
  RATE_LIMITED: 'Too many attempts. Please wait a moment and try again.',
  UNKNOWN: 'Something went wrong. Please try again.'
};

let pendingEmail = '';
let onSignedIn = () => {};

// POST JSON to /api/auth/<path>. Resolves { ok, code } and never throws.
async function authRequest(path, body) {
  try {
    const response = await fetch(`/api/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (response.ok) return { ok: true };
    if (response.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    const data = await response.json().catch(() => ({}));
    return { ok: false, code: data.code || 'UNKNOWN' };
  } catch (error) {
    console.error(`Auth request ${path} failed:`, error);
    return { ok: false, code: 'UNKNOWN' };
  }
}

function setText(form, selector, text) {
  form.querySelector(selector).textContent = text;
}

function clearMessages(form) {
  setText(form, '.form-error', '');
  form.querySelector('.form-status')?.replaceChildren();
}

function setStatus(form, text) {
  setText(form, '.form-status', text);
}

export function showAuthView(view = 'sign-in', { focus = true } = {}) {
  authView.hidden = false;
  for (const [name, form] of Object.entries(forms)) {
    form.hidden = name !== view;
    if (name !== view) clearMessages(form);
  }
  if (focus) forms[view].querySelector('input:not([type="hidden"])').focus();
}

export function hideAuthView() {
  authView.hidden = true;
  for (const form of Object.values(forms)) {
    form.reset();
    clearMessages(form);
  }
}

function showVerify(email, { error = '' } = {}) {
  pendingEmail = email;
  showAuthView('verify');
  setText(forms.verify, '#verify-hint', `We sent a 6-digit code to ${email}.`);
  setText(forms.verify, '.form-error', error);
}

// Disable the submit button while a request is in flight (prevents double posts).
async function submitting(form, task) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  clearMessages(form);
  try {
    await task();
  } finally {
    button.disabled = false;
  }
}

forms['sign-in'].addEventListener('submit', (event) => {
  event.preventDefault();
  const form = forms['sign-in'];
  const email = form.elements.email.value.trim();
  submitting(form, async () => {
    const result = await authRequest('sign-in/email', { email, password: form.elements.password.value });
    if (result.ok) return onSignedIn();
    // Neon Auth emails a fresh code when an unverified user tries to sign in.
    if (result.code === 'EMAIL_NOT_VERIFIED') {
      return showVerify(email, { error: `Please verify your email first. We sent a new code to ${email}.` });
    }
    setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
  });
});

forms['sign-up'].addEventListener('submit', (event) => {
  event.preventDefault();
  const form = forms['sign-up'];
  const email = form.elements.email.value.trim();
  submitting(form, async () => {
    const result = await authRequest('sign-up/email', { email, password: form.elements.password.value, name: email });
    // A repeated sign-up also succeeds, so the page never reveals which emails have accounts.
    if (result.ok) return showVerify(email);
    setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
  });
});

forms.verify.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = forms.verify;
  submitting(form, async () => {
    const result = await authRequest('email-otp/verify-email', { email: pendingEmail, otp: form.elements.otp.value.trim() });
    // Verifying signs the user in (Neon Auth "auto sign-in after verification").
    if (result.ok) return onSignedIn();
    setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
    form.elements.otp.select();
  });
});

// Password reset: always the same message, so it never reveals whether an account exists.
async function sendResetCode(email) {
  pendingEmail = email;
  return authRequest('email-otp/send-verification-otp', { email, type: 'forget-password' });
}

function showReset(email) {
  showAuthView('reset');
  forms.reset.elements.username.value = email;
  setStatus(forms.reset, MESSAGES.RESET_CODE_SENT);
}

forms.forgot.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = forms.forgot;
  const email = form.elements.email.value.trim();
  submitting(form, async () => {
    const result = await sendResetCode(email);
    if (result.ok) return showReset(email);
    setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
  });
});

forms.reset.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = forms.reset;
  submitting(form, async () => {
    const result = await authRequest('email-otp/reset-password', {
      email: pendingEmail,
      otp: form.elements.otp.value.trim(),
      password: form.elements.password.value
    });
    if (result.ok) {
      showAuthView('sign-in');
      forms['sign-in'].elements.email.value = pendingEmail;
      forms['sign-in'].elements.password.focus();
      return setStatus(forms['sign-in'], 'Password updated. Please log in.');
    }
    const invalidCode = ['INVALID_OTP', 'OTP_EXPIRED', 'TOO_MANY_ATTEMPTS'].includes(result.code);
    setText(form, '.form-error', invalidCode ? MESSAGES.RESET_CODE_INVALID : MESSAGES[result.code] || MESSAGES.UNKNOWN);
  });
});

document.querySelector('#resend-reset-code').addEventListener('click', async () => {
  const form = forms.reset;
  clearMessages(form);
  const result = await sendResetCode(pendingEmail);
  if (result.ok) setStatus(form, MESSAGES.RESET_CODE_SENT);
  else setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
});

document.querySelector('#resend-code').addEventListener('click', async () => {
  const form = forms.verify;
  clearMessages(form);
  const result = await authRequest('email-otp/send-verification-otp', { email: pendingEmail, type: 'email-verification' });
  if (result.ok) setText(form, '.form-status', `We sent a new code to ${pendingEmail}.`);
  else setText(form, '.form-error', MESSAGES[result.code] || MESSAGES.UNKNOWN);
});

// "Sign up" / "Log in" / "Back to log in" switches.
authView.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-view]');
  if (target) showAuthView(target.dataset.view);
});

// Show password: one toggle button per password field, state in aria-pressed.
authView.addEventListener('click', (event) => {
  const toggle = event.target.closest('.show-password');
  if (!toggle) return;
  const input = document.getElementById(toggle.getAttribute('aria-controls'));
  const show = toggle.getAttribute('aria-pressed') !== 'true';
  input.type = show ? 'text' : 'password';
  toggle.setAttribute('aria-pressed', String(show));
});

// Reset: hide passwords again whenever forms are reset.
for (const form of Object.values(forms)) {
  form.addEventListener('reset', () => {
    for (const toggle of form.querySelectorAll('.show-password')) {
      toggle.setAttribute('aria-pressed', 'false');
      document.getElementById(toggle.getAttribute('aria-controls')).type = 'password';
    }
  });
}

// Shows the login form with a status message (e.g. after deleting the account).
export function showSignInMessage(text) {
  showAuthView('sign-in');
  setStatus(forms['sign-in'], text);
}

export function initAuth(handlers) {
  onSignedIn = handlers.onSignedIn;
}
