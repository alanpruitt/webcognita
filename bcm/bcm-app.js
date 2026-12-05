/*
 * Webcognita Encrypted Executive Workbench Loader (`WCGVLT02` CNSA 2.0 AES-256-GCM)
 * Zero plaintext business model, active bid, counselor, or capture telemetry resides in this file.
 * Decrypts `bcm.wcgvlt` strictly in browser RAM via W3C WebCrypto (`PBKDF2-HMAC-SHA-512` 600,000 rounds).
 */
(() => {
  'use strict';

  const ITERATIONS = 600000;
  let unlocked = false;
  let shellEl = null;

  function resolveEncryptedBlobUrl() {
    return window.location.pathname.includes('/bcm/') ? './bcm.wcgvlt' : 'bcm/bcm.wcgvlt';
  }

  async function decryptBcmBundle(passphrase) {
    const resp = await fetch(resolveEncryptedBlobUrl(), { cache: 'no-store' });
    if (!resp.ok) throw new Error('Encrypted workbench artifact not found (' + resp.status + ').');
    const buf = new Uint8Array(await resp.arrayBuffer());
    const hdr = buf.byteLength >= 37 ? new TextDecoder('ascii').decode(buf.subarray(0, 8)) : '';
    const hashAlg = hdr === 'WCGVLT02' ? 'SHA-512' : (hdr === 'WCGVLT01' ? 'SHA-256' : null);
    if (!hashAlg) {
      throw new Error('Invalid WCGVLT02 header.');
    }
    const baseKey = await window.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase.trim()),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const aesKey = await window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: buf.subarray(8, 24), iterations: ITERATIONS, hash: hashAlg },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: buf.subarray(24, 36), tagLength: 128 },
      aesKey,
      buf.subarray(36)
    );
    return JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(plainBuf)));
  }

  function mountUnlockPrompt() {
    if (unlocked && window.WebcognitaBcmRealWorkbench) {
      window.WebcognitaBcmRealWorkbench.mount();
      return;
    }
    if (shellEl) {
      shellEl.hidden = false;
      return;
    }
    shellEl = document.createElement('div');
    shellEl.id = 'wcg-bcm-vault-gate';
    shellEl.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#FAF7F2;color:#0B1D3A;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;';
    shellEl.innerHTML = `
      <main style="max-width:460px;width:100%;background:#FFFFFF;color:#0B1D3A;border:2.5px solid #0B1D3A;border-radius:10px;padding:24px;box-shadow:0 16px 38px rgba(11,29,58,0.18);">
        <span style="display:inline-block;background:#0B1D3A;color:#FFFFFF;font-size:0.72rem;font-weight:800;padding:3px 9px;border-radius:4px;text-transform:uppercase;letter-spacing:0.04em;">WCGVLT02 &bull; CNSA 2.0 AES-256-GCM</span>
        <h1 style="margin:10px 0 6px;font-size:1.25rem;color:#0B1D3A;background:#FFFFFF;">Unlock Encrypted Principal Workbench</h1>
        <p style="margin:0 0 14px;font-size:0.88rem;line-height:1.45;color:#0B1D3A;background:#FFFFFF;">
          Protected against automated scraping and competitor inspection. Enter your Contracting Vault passphrase to decrypt and mount in browser RAM (<code>600,000</code> <code>PBKDF2-HMAC-SHA-512</code> iterations).
        </p>
        <form id="wcg-bcm-unlock-form" method="post" action="#">
          <label for="wcg-bcm-user" style="position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;">Vault Identifier</label>
          <input type="text" id="wcg-bcm-user" name="username" value="webcognita-contracting-vault" autocomplete="username" readonly tabindex="-1" style="position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;">
          <label for="wcg-bcm-pass" style="display:block;font-weight:800;font-size:0.88rem;margin-bottom:6px;color:#0B1D3A;">Vault Passphrase:</label>
          <input type="password" id="wcg-bcm-pass" name="password" autocomplete="current-password" required placeholder="Enter WCGVLT02 passphrase" style="width:100%;min-height:48px;padding:10px 12px;font-size:1rem;border:2px solid #0B1D3A;border-radius:6px;background:#FFFFFF;color:#0B1D3A;margin-bottom:12px;">
          <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;">
            <a href="${window.location.pathname.includes('/bcm/') ? '../index.html' : '#'}" id="wcg-bcm-exit" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border:2px solid #0B1D3A;border-radius:6px;background:#FFFFFF;color:#0B1D3A;font-weight:800;font-size:0.86rem;text-decoration:none;">&larr; Exit</a>
            <button type="submit" id="wcg-bcm-submit" style="min-height:44px;padding:8px 18px;border:2px solid #0B1D3A;border-radius:6px;background:#0B1D3A;color:#FFFFFF;font-weight:800;font-size:0.88rem;cursor:pointer;">Decrypt &amp; Mount</button>
          </div>
          <p id="wcg-bcm-msg" role="status" aria-live="polite" style="margin:10px 0 0;font-size:0.84rem;font-weight:700;color:#7A061C;background:#FFFFFF;"></p>
        </form>
      </main>
    `;
    document.body.appendChild(shellEl);

    const exitLink = shellEl.querySelector('#wcg-bcm-exit');
    exitLink?.addEventListener('click', (ev) => {
      if (!window.location.pathname.includes('/bcm/')) {
        ev.preventDefault();
        window.location.hash = '';
        unmountUnlockPrompt();
      }
    });

    const form = shellEl.querySelector('#wcg-bcm-unlock-form');
    const passIn = shellEl.querySelector('#wcg-bcm-pass');
    const msgEl = shellEl.querySelector('#wcg-bcm-msg');
    const btn = shellEl.querySelector('#wcg-bcm-submit');
    passIn?.focus();

    form?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const pw = (passIn.value || '').trim();
      if (!pw) return;
      btn.disabled = true;
      msgEl.style.color = '#0B1D3A';
      msgEl.textContent = 'Deriving PBKDF2-SHA256 (600,000 rounds) & verifying AES-256-GCM tag...';
      try {
        const bundle = await decryptBcmBundle(pw);
        passIn.value = '';
        unlocked = true;
        shellEl.remove();
        shellEl = null;
        window.__WCG_PRELOADED_CORPUS__ = bundle.fullCorpus;
        window.__WCG_PRELOADED_IPB__ = bundle.ipbWatchboard || null;
        (0, eval)(bundle.bcmJs);
        if (window.WebcognitaBcmWorkbench && window.WebcognitaBcmWorkbench !== loaderApi) {
          window.WebcognitaBcmRealWorkbench = window.WebcognitaBcmWorkbench;
          window.WebcognitaBcmRealWorkbench.mount();
        }
      } catch (_) {
        msgEl.style.color = '#7A061C';
        msgEl.textContent = 'Decryption denied — verify Contracting Vault passphrase.';
      } finally {
        btn.disabled = false;
      }
    });
  }

  function unmountUnlockPrompt() {
    if (shellEl) shellEl.hidden = true;
    if (window.WebcognitaBcmRealWorkbench) {
      window.WebcognitaBcmRealWorkbench.unmount();
    }
  }

  const loaderApi = { mount: mountUnlockPrompt, unmount: unmountUnlockPrompt };
  window.WebcognitaBcmWorkbench = loaderApi;

  if (window.location.pathname.includes('/bcm/') || /^#\/?bcm(\/|$|\?|=)/i.test(window.location.hash || '')) {
    mountUnlockPrompt();
  }
})();
