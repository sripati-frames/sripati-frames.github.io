/**
 * Serene Minimalist Photography & Story Journal — with Encrypted Web Author Vault!
 * Edit stories, change your bio, create topics, and upload high-res photos
 * DIRECTLY in your browser at https://sripati-frames.github.io/ (no Terminal or localhost needed!).
 */
(function () {
  'use strict';

  const THEME_KEY = 'serene_journal_theme_v6';
  const VAULT_STORAGE_KEY = 'sripati_frames_encrypted_vault_v1';
  const GDRIVE_BRIDGE_KEY = 'sripati_frames_gdrive_bridge_v1';
  const DEFAULT_REPO = 'sripati-frames/sripati-frames.github.io';

  function extractDriveFileId(urlStr) {
    const s = String(urlStr || '').trim();
    const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/);
    if (m1) return m1[1];
    const m2 = s.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#\s]*id=([a-zA-Z0-9_-]{15,})/);
    if (m2) return m2[1];
    const m3 = s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{15,})/);
    if (m3) return m3[1];
    return null;
  }

  function getGDriveBridgeConfig() {
    try {
      const raw = localStorage.getItem(GDRIVE_BRIDGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  const TOPIC_DESCRIPTIONS = {
    'Street & Light': 'Candid geometry, afternoon shadows, and quiet corners.',
    'Nature & Quiet': 'Early mist, still water, and landscapes before dawn.',
    'Travel & Places': 'Unfamiliar streets, blue-hour lanterns, and notes from away.',
    'Vlogs & Motion': 'Short films, ambient sound, and moving diaries.'
  };

  let journal = { profile: {}, topics: [], stories: [] };
  let activeView = 'home';
  let activeTopic = '';
  let activeStoryId = null;

  // Unlocked Author Session (lives in memory only while unlocked!)
  let vaultSession = {
    unlocked: false,
    mode: 'none', // 'github' | 'local'
    token: '',
    repo: DEFAULT_REPO
  };

  // Instant preview cache for newly uploaded images while GitHub Pages CDN rebuilds (~30s)
  const sessionImagePreviewMap = {};

  let lightboxPhotos = [];
  let lightboxIdx = 0;
  let stagedPhotos = [];
  let currentEditorAlign = 'justify';
  let bannerDismissedInSession = false;
  let bannerAnimRunning = false;
  let bannerSparks = [];

  function startBannerSparkleAnimation() {
    if (bannerAnimRunning) return;
    const banner = document.getElementById('celebration-banner');
    const canvas = document.getElementById('ny-sparkle-canvas');
    if (!banner || !canvas) return;
    bannerAnimRunning = true;

    const ctx = canvas.getContext('2d');
    const motes = [];
    for (let i = 0; i < 38; i++) {
      motes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.7,
        vy: 0.002 + Math.random() * 0.005,
        vx: (Math.random() - 0.5) * 0.0015,
        phase: Math.random() * Math.PI * 2,
        speed: 0.02 + Math.random() * 0.04
      });
    }

    function spawnFireworkBurst(px, py, count) {
      const colors = ['#f5dc9d', '#e6c173', '#fff6dc', '#d4a359'];
      for (let i = 0; i < (count || 22); i++) {
        const angle = (Math.PI * 2 * i) / (count || 22) + (Math.random() - 0.5) * 0.25;
        const speed = 0.6 + Math.random() * 1.9;
        bannerSparks.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.2,
          life: 1,
          decay: 0.014 + Math.random() * 0.014,
          r: 1.0 + Math.random() * 1.5,
          color: colors[i % colors.length]
        });
      }
    }

    banner.onclick = function (ev) {
      if (ev.target && ev.target.id === 'ny-dismiss-btn') return;
      const rect = banner.getBoundingClientRect();
      spawnFireworkBurst(ev.clientX - rect.left, ev.clientY - rect.top, 28);
    };

    let frameCount = 0;
    function tick() {
      if (banner.style.display === 'none') {
        bannerAnimRunning = false;
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      const w = banner.clientWidth || 800;
      const h = banner.clientHeight || 48;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Gentle ambient golden stardust
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.y -= m.vy;
        m.x += m.vx;
        m.phase += m.speed;
        if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
        if (m.x < 0) m.x = 1;
        if (m.x > 1) m.x = 0;
        const alpha = 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(m.phase));
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(235, 202, 138, ' + alpha.toFixed(3) + ')';
        ctx.fill();
      }

      // Periodic delicate micro-firework blooms near left/right margins
      frameCount++;
      if (frameCount % 135 === 20) {
        const sideX = Math.random() < 0.5 ? (w * (0.06 + Math.random() * 0.14)) : (w * (0.80 + Math.random() * 0.14));
        spawnFireworkBurst(sideX, h * (0.28 + Math.random() * 0.45), 18);
      }

      // Render firework burst particles
      for (let k = bannerSparks.length - 1; k >= 0; k--) {
        const sp = bannerSparks[k];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.025; // soft gravity
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          bannerSparks.splice(k, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  const mainEl = document.getElementById('main-content');

  // =========================================================================
  // 1. WEB CRYPTO AES-GCM VAULT (Encrypts GitHub Token with Your Password)
  // =========================================================================
  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function deriveAesKey(password, saltBytes) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function saveEncryptedVault(repo, token, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const payload = JSON.stringify({ repo: repo, token: token });
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      new TextEncoder().encode(payload)
    );
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify({
      salt: bufToB64(salt.buffer),
      iv: bufToB64(iv.buffer),
      cipher: bufToB64(cipherBuf)
    }));
  }

  async function decryptSavedVault(password) {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) throw new Error('No Vault configured on this browser yet.');
    const parsed = JSON.parse(raw);
    const key = await deriveAesKey(password, new Uint8Array(b64ToBuf(parsed.salt)));
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(b64ToBuf(parsed.iv)) },
      key,
      b64ToBuf(parsed.cipher)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  function hasSavedVault() {
    return Boolean(localStorage.getItem(VAULT_STORAGE_KEY));
  }

  // =========================================================================
  // 2. DIRECT GITHUB REST API CLIENT (100% In-Browser CMS!)
  // =========================================================================
  async function ghApi(path, options) {
    const opts = options || {};
    const headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + vaultSession.token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, opts.headers || {});

    const res = await fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });

    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      throw new Error(data.message || ('GitHub API HTTP ' + res.status));
    }
    return data;
  }

  async function verifyGitHubWriteAccess(repo, token) {
    const res = await fetch('https://api.github.com/repos/' + repo, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + token
      },
      cache: 'no-store'
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      throw new Error('Could not access ' + repo + ': ' + (data.message || res.status));
    }
    if (data.permissions && data.permissions.push === false) {
      throw new Error('This token has read access, but not write (repo/Contents) permission.');
    }
    return true;
  }

  async function fetchFreshJournalFromGitHub() {
    const file = await ghApi('/repos/' + vaultSession.repo + '/contents/data/journal.json');
    const jsonStr = b64ToUtf8(file.content);
    return { data: JSON.parse(jsonStr), sha: file.sha };
  }

  async function commitJournalToGitHub(updatedJournal, commitMessage) {
    // Always fetch latest sha first to prevent conflicts
    let currentSha = undefined;
    try {
      const existing = await ghApi('/repos/' + vaultSession.repo + '/contents/data/journal.json');
      currentSha = existing.sha;
    } catch (e) {
      currentSha = undefined;
    }

    const prettyJson = JSON.stringify(updatedJournal, null, 2);
    await ghApi('/repos/' + vaultSession.repo + '/contents/data/journal.json', {
      method: 'PUT',
      body: {
        message: commitMessage || 'Update journal via Web Vault',
        content: utf8ToB64(prettyJson),
        sha: currentSha,
        branch: 'main'
      }
    });

    journal = updatedJournal;
  }

  // Client-side High-Res Image Optimizer (resizes huge 20MB camera RAW/JPEGs to crisp 2200px JPEG)
  function optimizeImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read image file')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Unsupported image format')); };
        img.onload = function () {
          const maxDim = 2200;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          const base64Content = dataUrl.split(',')[1];
          resolve({ dataUrl: dataUrl, base64Content: base64Content });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadPhotoFile(file) {
    const cleanBase = String(file.name || 'photo')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 40)
      .toLowerCase() || 'frame';
    const fileName = Date.now().toString(36) + '-' + cleanBase + '.jpg';
    const relPath = 'uploads/' + fileName;

    const optimized = await optimizeImageFile(file);

    // Priority 1: If user connected their Google Drive Bridge, upload directly to Google Drive (0 bytes on GitHub!)
    const driveBridge = getGDriveBridgeConfig();
    if (driveBridge && driveBridge.url) {
      const resp = await fetch(driveBridge.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          secret: driveBridge.secret || '',
          filename: fileName,
          mimeType: 'image/jpeg',
          base64: optimized.base64Content
        })
      });
      const resJson = await resp.json().catch(function () { return {}; });
      if (!resp.ok || !resJson.fileId) {
        throw new Error(resJson.error || 'Google Drive bridge error — check your bridge URL & secret.');
      }
      const driveImgUrl = 'https://lh3.googleusercontent.com/d/' + resJson.fileId + '=w2200';
      sessionImagePreviewMap[driveImgUrl] = optimized.dataUrl;
      return driveImgUrl;
    }

    if (vaultSession.mode === 'github') {
      await ghApi('/repos/' + vaultSession.repo + '/contents/' + relPath, {
        method: 'PUT',
        body: {
          message: 'Upload photograph ' + fileName,
          content: optimized.base64Content,
          branch: 'main'
        }
      });
      // Cache instant dataUrl preview so the author sees it immediately before Pages finishes rebuilding!
      sessionImagePreviewMap[relPath] = optimized.dataUrl;
      return relPath;
    }

    // Local dev server fallback (localhost:8788)
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: fileName, dataUrl: optimized.dataUrl })
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'Local upload failed');
    return out.url.replace(/^\//, '');
  }

  // =========================================================================
  // 3. DATA LOADING & ASSET RESOLUTION
  // =========================================================================
  function resolveAssetUrl(u) {
    const str = String(u || '');
    const normalized = str.startsWith('/uploads/') ? str.slice(1) : str;
    if (sessionImagePreviewMap[normalized]) {
      return sessionImagePreviewMap[normalized];
    }
    return normalized;
  }

  // Fallback to Google Drive thumbnail endpoint or raw.githubusercontent.com if needed
  window.__imgRawFallback = function (imgEl, relUrl) {
    if (imgEl.dataset.triedRaw) return;
    imgEl.dataset.triedRaw = '1';
    const rawStr = String(relUrl || '');
    const driveId = extractDriveFileId(rawStr);
    if (driveId) {
      imgEl.src = 'https://drive.google.com/thumbnail?id=' + driveId + '&sz=w2200';
      return;
    }
    const clean = rawStr.replace(/^\//, '');
    if (clean.startsWith('uploads/')) {
      imgEl.src = 'https://raw.githubusercontent.com/' + (vaultSession.repo || DEFAULT_REPO) + '/main/' + clean;
    }
  };

  async function loadData() {
    // When unlocked via Web Vault, read directly from GitHub API so edits appear instantaneously
    if (vaultSession.unlocked && vaultSession.mode === 'github') {
      try {
        const fresh = await fetchFreshJournalFromGitHub();
        journal = fresh.data;
        syncChrome();
        render();
        return;
      } catch (e) {
        // Fall through to static fetch if offline
      }
    }

    const res2 = await fetch('data/journal.json?t=' + Date.now(), { cache: 'no-store' });
    if (res2.ok) journal = await res2.json();
    syncChrome();
    render();
  }

  function syncChrome() {
    const p = journal.profile || {};
    const name = p.name || 'Field Notes & Frames';
    document.title = name;
    document.getElementById('home-brand-btn').textContent = name;
    document.getElementById('footer-copy').textContent = '© ' + new Date().getFullYear() + ' ' + name;

    // Celebration / Announcement Banner
    const bannerEl = document.getElementById('celebration-banner');
    if (bannerEl) {
      if (p.bannerEnabled && !bannerDismissedInSession) {
        document.getElementById('ny-banner-kicker').textContent = p.bannerKicker || '✦ 2027 ✦';
        document.getElementById('ny-banner-text').textContent = p.bannerText || 'Happy New Year — Wishing you warm light, quiet moments, and beautiful journeys ahead.';
        bannerEl.style.display = 'block';
        startBannerSparkleAnimation();
      } else {
        bannerEl.style.display = 'none';
      }
    }

    const bar = document.getElementById('author-studio-bar');
    const badge = document.getElementById('studio-mode-badge');
    const vaultBtn = document.getElementById('open-vault-btn');

    if (vaultSession.unlocked) {
      bar.style.display = 'flex';
      badge.textContent = '● Vault Live';
      vaultBtn.textContent = 'Vault Active';
    } else {
      bar.style.display = 'none';
      vaultBtn.textContent = 'Vault';
    }
    const barEditBtn = document.getElementById('bar-edit-story-btn');
    if (barEditBtn) {
      barEditBtn.style.display = (vaultSession.unlocked && activeView === 'story' && activeStoryId) ? 'inline-block' : 'none';
    }
    const gdriveBtn = document.getElementById('open-gdrive-btn');
    const storageHint = document.getElementById('upload-storage-hint');
    const bridge = getGDriveBridgeConfig();
    if (gdriveBtn) {
      gdriveBtn.textContent = (bridge && bridge.url) ? '☁ Drive: Connected' : '☁ Drive Storage';
    }
    if (storageHint) {
      storageHint.textContent = (bridge && bridge.url)
        ? '✓ Connected to your Google Drive — photos upload directly to your Drive (0 bytes on GitHub!)'
        : 'Currently saving uploads to GitHub (Click "☁ Drive Storage" on the bottom bar to store uploads in your Google Drive instead!)';
    }
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  // =========================================================================
  // 4. VIEWS & RENDERING
  // =========================================================================
  function getTopicsList() {
    const map = {};
    (journal.topics || []).forEach(function (t) {
      map[t.title] = {
        title: t.title,
        description: t.description || TOPIC_DESCRIPTIONS[t.title] || '',
        coverUrl: resolveAssetUrl(t.coverUrl || ''),
        stories: []
      };
    });
    (journal.stories || []).forEach(function (st) {
      const c = st.category || 'Journal';
      if (!map[c]) {
        map[c] = { title: c, description: TOPIC_DESCRIPTIONS[c] || '', coverUrl: '', stories: [] };
      }
      map[c].stories.push(st);
      if (!map[c].coverUrl && st.photos && st.photos.length) {
        map[c].coverUrl = resolveAssetUrl(st.photos[0].url);
      }
      if ((st.type === 'vlog' || st.vlogUrl) && c !== 'Vlogs & Motion' && map['Vlogs & Motion']) {
        map['Vlogs & Motion'].stories.push(st);
      }
    });
    return Object.keys(map).map(function (k) {
      const item = map[k];
      if (!item.coverUrl) {
        const first = (journal.stories || []).find(function (s) { return s.photos && s.photos.length; });
        item.coverUrl = first ? resolveAssetUrl(first.photos[0].url) : getFallbackSvg();
      }
      return item;
    });
  }

  function setView(view, param) {
    activeView = view;
    if (view === 'story') activeStoryId = param;
    if (view === 'topic-detail') activeTopic = param;

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      const v = btn.getAttribute('data-view');
      const isAct = (v === view) || (v === 'topics' && view === 'topic-detail') || (v === 'home' && view === 'story');
      btn.classList.toggle('active', isAct);
    });
    const barEditBtn = document.getElementById('bar-edit-story-btn');
    if (barEditBtn) {
      barEditBtn.style.display = (vaultSession.unlocked && activeView === 'story' && activeStoryId) ? 'inline-block' : 'none';
    }
    const gdriveBtn = document.getElementById('open-gdrive-btn');
    const storageHint = document.getElementById('upload-storage-hint');
    const bridge = getGDriveBridgeConfig();
    if (gdriveBtn) {
      gdriveBtn.textContent = (bridge && bridge.url) ? '☁ Drive: Connected' : '☁ Drive Storage';
    }
    if (storageHint) {
      storageHint.textContent = (bridge && bridge.url)
        ? '✓ Connected to your Google Drive — photos upload directly to your Drive (0 bytes on GitHub!)'
        : 'Currently saving uploads to GitHub (Click "☁ Drive Storage" on the bottom bar to store uploads in your Google Drive instead!)';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    render();
  }

  function render() {
    if (activeView === 'story' && activeStoryId) return renderStory(activeStoryId);
    if (activeView === 'topics') return renderTopicsOverview();
    if (activeView === 'topic-detail') return renderSingleTopic(activeTopic);
    if (activeView === 'about') return renderAbout();
    renderHome();
  }

  function imgTag(rawUrl, altText, extraAttrs) {
    const src = escapeAttr(resolveAssetUrl(rawUrl));
    const raw = escapeAttr(String(rawUrl || ''));
    return '<img src="' + src + '" alt="' + escapeAttr(altText || '') + '" onerror="window.__imgRawFallback(this,\'' + raw + '\')" ' + (extraAttrs || '') + ' />';
  }

  function renderHome() {
    const p = journal.profile || {};
    const stories = journal.stories || [];
    const topics = getTopicsList();
    let html = '<div class="container">';

    if (p.tagline) {
      html += '<section class="quiet-intro"><h1>' + escapeHtml(p.tagline) + '</h1></section>';
    }

    if (stories.length > 0) {
      const lead = stories[0];
      html += '<article class="lead-story" data-story="' + escapeAttr(lead.id) + '">';
      html += '  <div class="lead-photo">' + imgTag(getRawCover(lead), lead.title) + '</div>';
      html += '  <div class="lead-caption-block">';
      html += '    <div class="meta-kicker">' + escapeHtml(lead.category || 'Story') + (lead.location ? '  ·  ' + escapeHtml(lead.location) : '') + '</div>';
      html += '    <h2 class="lead-title">' + escapeHtml(lead.title) + '</h2>';
      if (lead.subtitle) html += '    <p class="lead-subtitle">' + escapeHtml(lead.subtitle) + '</p>';
      html += '  </div>';
      html += '</article>';
    }

    if (topics.length > 0) {
      html += '<div class="section-divider-heading">Topics</div>';
      html += '<section class="topics-minimal-grid">';
      topics.forEach(function (tp) {
        html += '<div class="topic-minimal-card" data-topic="' + escapeAttr(tp.title) + '">';
        html += '  <div class="topic-minimal-photo">' + imgTag(tp.coverUrl, tp.title, 'loading="lazy"') + '</div>';
        html += '  <h3 class="topic-minimal-name">' + escapeHtml(tp.title) + '</h3>';
        html += '  <div class="topic-minimal-count">' + tp.stories.length + (tp.stories.length === 1 ? ' Story' : ' Stories') + '</div>';
        html += '</div>';
      });
      html += '</section>';
    }

    const rest = stories.slice(1);
    if (rest.length > 0) {
      html += '<div class="section-divider-heading">Recent Stories</div>';
      html += renderTwoColStories(rest);
    }

    html += '</div>';
    mainEl.innerHTML = html;
    bindLinks();
  }

  function renderTwoColStories(list) {
    if (!list.length) {
      return '<p style="text-align:center; color:var(--ink-muted); padding:48px 0; font-family:var(--serif-body);">No stories in this topic yet.</p>';
    }
    let html = '<section class="stories-two-col">';
    list.forEach(function (st) {
      const isVlog = st.type === 'vlog' || Boolean(st.vlogUrl);
      html += '<article class="story-item" data-story="' + escapeAttr(st.id) + '">';
      html += '  <div class="story-item-photo">' + imgTag(getRawCover(st), st.title, 'loading="lazy"') + '</div>';
      html += '  <div class="meta-kicker">' + escapeHtml(st.category || 'Story') + (isVlog ? ' · Vlog' : '') + '  ·  ' + formatDate(st.date) + '</div>';
      html += '  <h3 class="story-item-title">' + escapeHtml(st.title) + '</h3>';
      html += '  <p class="story-item-excerpt">' + escapeHtml(st.subtitle || plainExcerpt(st.body, 140)) + '</p>';
      html += '</article>';
    });
    html += '</section>';
    return html;
  }

  function renderTopicsOverview() {
    const topics = getTopicsList();
    let html = '<div class="container">';
    html += '<header class="topic-page-header">';
    html += '  <div class="meta-kicker">Collections</div>';
    html += '  <h1 class="topic-page-title">Topics</h1>';
    html += '  <p class="topic-page-desc">Photographs, essays, and short films grouped by theme.</p>';
    html += '</header>';
    html += '<section class="topics-minimal-grid">';
    topics.forEach(function (tp) {
      html += '<div class="topic-minimal-card" data-topic="' + escapeAttr(tp.title) + '">';
      html += '  <div class="topic-minimal-photo">' + imgTag(tp.coverUrl, tp.title) + '</div>';
      html += '  <h2 class="topic-minimal-name">' + escapeHtml(tp.title) + '</h2>';
      html += '  <div class="topic-minimal-count">' + tp.stories.length + (tp.stories.length === 1 ? ' Story' : ' Stories') + '</div>';
      html += '</div>';
    });
    html += '</section></div>';
    mainEl.innerHTML = html;
    bindLinks();
  }

  function renderSingleTopic(topicName) {
    const topics = getTopicsList();
    const found = topics.find(function (t) { return t.title === topicName; }) || { title: topicName, description: '', stories: [] };
    let html = '<div class="container">';
    html += '<header class="topic-page-header">';
    html += '  <div class="meta-kicker">Topic</div>';
    html += '  <h1 class="topic-page-title">' + escapeHtml(found.title) + '</h1>';
    if (found.description) html += '  <p class="topic-page-desc">' + escapeHtml(found.description) + '</p>';
    html += '  <div class="topic-inline-links">';
    topics.forEach(function (tp) {
      html += '<button type="button" class="topic-word-btn' + (tp.title === found.title ? ' active' : '') + '" data-topic="' + escapeAttr(tp.title) + '">' + escapeHtml(tp.title) + '</button>';
    });
    html += '  </div>';
    html += '</header>';
    html += renderTwoColStories(found.stories);
    html += '</div>';
    mainEl.innerHTML = html;
    bindLinks();
  }

  function renderStory(id) {
    const stories = journal.stories || [];
    const story = stories.find(function (s) { return s.id === id; });
    if (!story) return setView('home');

    const photos = story.photos || [];
    lightboxPhotos = photos;

    let html = '<article class="article-wrap">';
    html += '  <header class="article-head">';
    html += '    <div class="meta-kicker" style="cursor:pointer;" id="article-topic-link">' + escapeHtml(story.category || 'Journal') + '  ·  ' + formatDate(story.date) + (story.location ? '  ·  ' + escapeHtml(story.location) : '') + '</div>';
    html += '    <h1 class="article-title">' + escapeHtml(story.title) + '</h1>';
    if (story.subtitle) html += '    <p class="article-sub">' + escapeHtml(story.subtitle) + '</p>';
    html += '  </header>';

    if (story.vlogUrl) html += renderVideo(story.vlogUrl);

    let cursor = 0;
    if (photos.length > 0) {
      html += renderPhotoFigure(photos[0], 0);
      cursor = 1;
    }

    const p = journal.profile || {};
    const proseCls = [
      'prose',
      'align-' + (story.textAlign || p.defaultAlign || 'justify'),
      'font-' + (story.fontStyle || p.defaultFont || 'editorial'),
      (story.fontSize || p.defaultSize) === 'large' ? 'size-large' : ''
    ].filter(Boolean).join(' ');

    const blocks = (story.body || '').split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
    blocks.forEach(function (blk, idx) {
      if (blk.startsWith('>')) {
        html += '<blockquote class="pullquote">“' + formatInline(escapeHtml(blk.replace(/^>\s*/, ''))) + '”</blockquote>';
      } else if (blk.startsWith('##')) {
        html += '<div class="' + proseCls + '"><h2>' + escapeHtml(blk.replace(/^##+\s*/, '')) + '</h2></div>';
      } else if (blk === '---' || blk === '* * *') {
        html += '<div style="text-align:center; margin:36px 0; color:var(--ink-faint); letter-spacing:0.5em;">* * *</div>';
      } else if (/^[-•]\s+/m.test(blk)) {
        const items = blk.split(/\n/).map(function (line) {
          return '<li>' + formatInline(escapeHtml(line.replace(/^[-•]\s+/, ''))) + '</li>';
        }).join('');
        html += '<div class="' + proseCls + '"><ul>' + items + '</ul></div>';
      } else {
        html += '<div class="' + proseCls + '"><p>' + formatInline(escapeHtml(blk)) + '</p></div>';
      }

      if (cursor < photos.length && (idx % 2 === 1 || idx === blocks.length - 1)) {
        if ((photos.length - cursor) >= 2) {
          html += '<div class="article-diptych">';
          html += '  <figure>' + imgTag(photos[cursor].url, '', 'data-lb="' + cursor + '"') + (photos[cursor].caption ? '<figcaption class="photo-cap">' + escapeHtml(photos[cursor].caption) + '</figcaption>' : '') + '</figure>';
          html += '  <figure>' + imgTag(photos[cursor + 1].url, '', 'data-lb="' + (cursor + 1) + '"') + (photos[cursor + 1].caption ? '<figcaption class="photo-cap">' + escapeHtml(photos[cursor + 1].caption) + '</figcaption>' : '') + '</figure>';
          html += '</div>';
          cursor += 2;
        } else {
          html += renderPhotoFigure(photos[cursor], cursor);
          cursor += 1;
        }
      }
    });

    while (cursor < photos.length) {
      html += renderPhotoFigure(photos[cursor], cursor);
      cursor += 1;
    }

    html += '  <div class="article-foot">';
    html += '    <button type="button" class="quiet-link" id="back-btn">← Back to Journal</button>';
    html += '    <div style="display:flex; gap:18px; align-items:center;">';
    if (story.camera) html += '<span class="meta-kicker" style="margin:0;">' + escapeHtml(story.camera) + '</span>';
    if (vaultSession.unlocked) {
      html += '      <button type="button" class="quiet-link" id="edit-btn">Edit</button>';
      html += '      <button type="button" class="quiet-link" id="del-btn" style="color:#b91c1c;">Delete</button>';
    }
    html += '    </div>';
    html += '  </div>';
    html += '</article>';

    mainEl.innerHTML = html;

    document.getElementById('back-btn').onclick = function () { setView('home'); };
    document.getElementById('article-topic-link').onclick = function () { setView('topic-detail', story.category || 'Street & Light'); };
    if (vaultSession.unlocked) {
      document.getElementById('edit-btn').onclick = function () { openStudio(story); };
      document.getElementById('del-btn').onclick = function () { deleteStoryLive(story.id); };
    }
    mainEl.querySelectorAll('[data-lb]').forEach(function (img) {
      img.onclick = function () { openLightbox(Number(img.getAttribute('data-lb'))); };
    });
  }

  function renderPhotoFigure(ph, idx) {
    return (
      '<figure class="article-photo-wide">' +
      imgTag(ph.url, ph.caption || '', 'data-lb="' + idx + '"') +
      (ph.caption ? '<figcaption class="photo-cap">' + escapeHtml(ph.caption) + '</figcaption>' : '') +
      '</figure>'
    );
  }

  function renderVideo(u) {
    const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    const vm = u.match(/vimeo\.com\/(\d+)/);
    const driveId = extractDriveFileId(u);
    let inner = '';
    if (yt) inner = '<iframe src="https://www.youtube.com/embed/' + yt[1] + '?rel=0" allowfullscreen title="Vlog"></iframe>';
    else if (vm) inner = '<iframe src="https://player.vimeo.com/video/' + vm[1] + '" allowfullscreen title="Vlog"></iframe>';
    else if (driveId) inner = '<iframe src="https://drive.google.com/file/d/' + driveId + '/preview" allow="autoplay; fullscreen" allowfullscreen title="Vlog"></iframe>';
    else inner = '<video controls preload="metadata" playsinline src="' + escapeAttr(resolveAssetUrl(u)) + '"></video>';
    return '<div class="vlog-box"><div class="vlog-aspect">' + inner + '</div></div>';
  }

  function renderAbout() {
    const p = journal.profile || {};
    const paras = String(p.bio || '').split(/\n\s*\n/).filter(Boolean);
    let html = '<section class="about-minimal">';
    html += '  <div class="meta-kicker" style="margin-bottom:12px;">About</div>';
    html += '  <h1>' + escapeHtml(p.name || 'Field Notes & Frames') + '</h1>';
    paras.forEach(function (t) { html += '<p>' + escapeHtml(t) + '</p>'; });
    if (p.instagram || p.email) {
      html += '<div style="margin-top:36px; display:flex; justify-content:center; gap:24px;">';
      if (p.instagram) html += '<a class="quiet-link" href="' + escapeAttr(p.instagram) + '" target="_blank" rel="noopener">Instagram ↗</a>';
      if (p.email) html += '<a class="quiet-link" href="mailto:' + escapeAttr(p.email) + '">Email ↗</a>';
      html += '</div>';
    }
    html += '</section>';
    mainEl.innerHTML = html;
  }

  function bindLinks() {
    mainEl.querySelectorAll('[data-story]').forEach(function (el) {
      el.onclick = function () { setView('story', el.getAttribute('data-story')); };
    });
    mainEl.querySelectorAll('[data-topic]').forEach(function (el) {
      el.onclick = function () { setView('topic-detail', el.getAttribute('data-topic')); };
    });
  }

  // =========================================================================
  // 5. VAULT MODAL & IN-BROWSER PUBLISHING LOGIC
  // =========================================================================
  function openVaultModal(forceSetup) {
    const unlockForm = document.getElementById('vault-unlock-form');
    const setupForm = document.getElementById('vault-setup-form');
    document.getElementById('vault-unlock-err').style.display = 'none';
    document.getElementById('vault-setup-err').style.display = 'none';

    if (!forceSetup && hasSavedVault()) {
      unlockForm.style.display = 'block';
      setupForm.style.display = 'none';
      document.getElementById('vault-unlock-pass').value = '';
    } else {
      unlockForm.style.display = 'none';
      setupForm.style.display = 'block';
    }
    document.getElementById('vault-modal').classList.add('open');
  }

  async function saveStoryLive(e) {
    e.preventDefault();
    const selVal = document.getElementById('story-topic-select').value;
    const customVal = document.getElementById('story-custom-topic').value.trim();
    const category = selVal === '__custom__' ? (customVal || 'Journal') : selVal;
    const vlogUrl = document.getElementById('story-vlog-url').value.trim();
    const id = document.getElementById('story-id').value || ('story-' + Date.now().toString(36));

    const storyObj = {
      id: id,
      title: document.getElementById('story-title').value.trim(),
      subtitle: document.getElementById('story-subtitle').value.trim(),
      category: category,
      type: vlogUrl ? 'vlog' : 'photo',
      location: document.getElementById('story-location').value.trim(),
      date: document.getElementById('story-date').value || todayStr(),
      camera: document.getElementById('story-camera').value.trim(),
      layout: 'editorial',
      textAlign: currentEditorAlign || 'justify',
      fontStyle: document.getElementById('story-font-style').value || 'editorial',
      fontSize: document.getElementById('story-font-size').value || 'normal',
      vlogUrl: vlogUrl,
      body: document.getElementById('story-body').value.trim(),
      photos: stagedPhotos.map(function (p) {
        return { url: p.url, thumbUrl: p.thumbUrl || p.url, caption: p.caption || '' };
      })
    };

    const btn = document.getElementById('save-story-btn');
    btn.disabled = true;
    btn.textContent = 'Publishing...';

    try {
      if (vaultSession.mode === 'github') {
        const fresh = await fetchFreshJournalFromGitHub();
        const updated = fresh.data;
        updated.stories = updated.stories || [];
        const existingIdx = updated.stories.findIndex(function (s) { return s.id === id; });
        if (existingIdx >= 0) updated.stories[existingIdx] = storyObj;
        else updated.stories.unshift(storyObj);

        await commitJournalToGitHub(updated, 'Publish story: ' + storyObj.title);
      } else {
        const res = await fetch('/api/stories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(storyObj)
        });
        if (!res.ok) throw new Error('Local save failed');
        await loadData();
      }

      document.getElementById('studio-modal').classList.remove('open');
      render();
      setView('story', storyObj.id);
      showToast('Published Live!');
    } catch (err) {
      alert('Publish error: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Publish Live';
    }
  }

  async function deleteStoryLive(storyId) {
    if (!window.confirm('Delete this story from your live site?')) return;
    try {
      if (vaultSession.mode === 'github') {
        const fresh = await fetchFreshJournalFromGitHub();
        const updated = fresh.data;
        updated.stories = (updated.stories || []).filter(function (s) { return s.id !== storyId; });
        await commitJournalToGitHub(updated, 'Delete story ' + storyId);
        render();
      } else {
        await fetch('/api/stories/' + encodeURIComponent(storyId), { method: 'DELETE' });
        await loadData();
      }
      setView('home');
      showToast('Story Deleted');
    } catch (err) {
      alert('Delete error: ' + err.message);
    }
  }

  async function saveProfileLive(e) {
    e.preventDefault();
    const btn = document.getElementById('save-profile-btn');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const newFields = {
      name: document.getElementById('prof-name').value.trim(),
      tagline: document.getElementById('prof-tagline').value.trim(),
      bio: document.getElementById('prof-bio').value.trim(),
      instagram: document.getElementById('prof-ig').value.trim(),
      email: document.getElementById('prof-email').value.trim(),
      bannerEnabled: document.getElementById('prof-banner-enabled').checked,
      bannerKicker: document.getElementById('prof-banner-kicker').value.trim() || '✦ 2027 ✦',
      bannerText: document.getElementById('prof-banner-text').value.trim() || 'Happy New Year — Wishing you warm light, quiet moments, and beautiful journeys ahead.'
    };
    if (newFields.bannerEnabled) bannerDismissedInSession = false;

    try {
      if (vaultSession.mode === 'github') {
        const fresh = await fetchFreshJournalFromGitHub();
        const updated = fresh.data;
        updated.profile = Object.assign({}, updated.profile || {}, newFields);
        await commitJournalToGitHub(updated, 'Update site bio & title');
        syncChrome();
        render();
      } else {
        await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newFields)
        });
        await loadData();
      }
      document.getElementById('profile-modal').classList.remove('open');
      showToast('Bio Updated Live!');
    } catch (err) {
      alert('Save error: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Live';
    }
  }

  // =========================================================================
  // 6. STUDIO COMPOSER & PHOTO UPLOADER UI
  // =========================================================================
  function openStudio(story) {
    const isEdit = Boolean(story && story.id);
    document.getElementById('studio-modal-title').textContent = isEdit ? 'Edit Story' : 'New Story';
    document.getElementById('story-id').value = isEdit ? story.id : '';
    document.getElementById('story-title').value = isEdit ? (story.title || '') : '';
    document.getElementById('story-subtitle').value = isEdit ? (story.subtitle || '') : '';
    document.getElementById('story-location').value = isEdit ? (story.location || '') : '';
    document.getElementById('story-date').value = isEdit ? (story.date || todayStr()) : todayStr();
    document.getElementById('story-camera').value = isEdit ? (story.camera || '') : '';
    document.getElementById('story-vlog-url').value = isEdit ? (story.vlogUrl || '') : '';
    document.getElementById('gphotos-input').value = '';
    document.getElementById('story-body').value = isEdit ? (story.body || '') : '';

    const p = journal.profile || {};
    currentEditorAlign = (isEdit && story.textAlign) ? story.textAlign : (p.defaultAlign || 'justify');
    document.getElementById('story-font-style').value = (isEdit && story.fontStyle) ? story.fontStyle : (p.defaultFont || 'editorial');
    document.getElementById('story-font-size').value = (isEdit && story.fontSize) ? story.fontSize : (p.defaultSize || 'normal');
    syncEditorPreviewStyle();
    updateEditorWordCount();

    const sel = document.getElementById('story-topic-select');
    const custom = document.getElementById('story-custom-topic');
    const topics = getTopicsList().map(function (t) { return t.title; });
    ['Street & Light', 'Nature & Quiet', 'Travel & Places', 'Vlogs & Motion'].forEach(function (d) {
      if (topics.indexOf(d) === -1) topics.push(d);
    });
    const cur = isEdit ? story.category : 'Street & Light';
    if (cur && topics.indexOf(cur) === -1) topics.unshift(cur);
    sel.innerHTML = topics.map(function (t) {
      return '<option value="' + escapeAttr(t) + '"' + (t === cur ? ' selected' : '') + '>' + escapeHtml(t) + '</option>';
    }).join('') + '<option value="__custom__">+ New Topic...</option>';
    custom.style.display = 'none';
    custom.value = '';
    sel.onchange = function () { custom.style.display = sel.value === '__custom__' ? 'block' : 'none'; };

    stagedPhotos = isEdit && Array.isArray(story.photos)
      ? story.photos.map(function (p) { return Object.assign({}, p); })
      : [];
    document.getElementById('media-status').style.display = 'none';
    renderStaged();
    document.getElementById('studio-modal').classList.add('open');
  }

  function renderStaged() {
    const grid = document.getElementById('staged-photos-grid');
    if (!stagedPhotos.length) { grid.innerHTML = ''; return; }
    grid.innerHTML = stagedPhotos.map(function (p, i) {
      return (
        '<div class="staged-thumb">' +
        '  ' + imgTag(p.thumbUrl || p.url, '') +
        '  <button type="button" class="staged-remove" data-rm="' + i + '">✕</button>' +
        '  <input type="text" placeholder="Caption..." data-cap="' + i + '" value="' + escapeAttr(p.caption || '') + '" />' +
        '</div>'
      );
    }).join('');
    grid.querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () { stagedPhotos.splice(Number(b.getAttribute('data-rm')), 1); renderStaged(); };
    });
    grid.querySelectorAll('[data-cap]').forEach(function (inp) {
      inp.oninput = function () { stagedPhotos[Number(inp.getAttribute('data-cap'))].caption = inp.value; };
    });
  }

  function setStatus(msg) {
    const el = document.getElementById('media-status');
    el.style.display = 'block';
    el.textContent = msg;
  }

  // Lightbox
  function openLightbox(idx) {
    if (!lightboxPhotos.length) return;
    lightboxIdx = (idx + lightboxPhotos.length) % lightboxPhotos.length;
    document.getElementById('lb-img').src = resolveAssetUrl(lightboxPhotos[lightboxIdx].url);
    document.getElementById('lb-caption').textContent = lightboxPhotos[lightboxIdx].caption || '';
    document.getElementById('lightbox').classList.add('open');
  }
  function closeLightbox() {
    document.getElementById('lightbox').classList.remove('open');
    document.getElementById('lb-img').src = '';
  }

  // Formatting Helpers
  function getFallbackSvg() {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600"><rect width="900" height="600" fill="#ebe8e1"/></svg>');
  }
  function getRawCover(st) {
    return (st.photos && st.photos.length) ? st.photos[0].url : getFallbackSvg();
  }
  function plainExcerpt(t, n) {
    const c = String(t || '').replace(/^##+\s*/gm, '').replace(/^>\s*/gm, '').replace(/\s+/g, ' ').trim();
    return c.length > n ? c.slice(0, n).trim() + '…' : c;
  }
  function formatDate(s) {
    const d = new Date(s + 'T12:00:00');
    return Number.isNaN(d.getTime()) ? (s || '') : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  function todayStr() { return new Date().toISOString().slice(0, 10); }
  function escapeHtml(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function escapeAttr(s) { return escapeHtml(s); }
  function formatInline(s) {
    return s
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<u>$1</u>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br/>');
  }

  function syncEditorPreviewStyle() {
    const ta = document.getElementById('story-body');
    const font = document.getElementById('story-font-style').value || 'editorial';
    ta.className = 'story-textarea align-' + currentEditorAlign + ' font-' + font;
    document.querySelectorAll('[data-align]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-align') === currentEditorAlign);
    });
  }

  function updateEditorWordCount() {
    const raw = document.getElementById('story-body').value || '';
    const words = raw.trim().split(/\s+/).filter(Boolean).length;
    const el = document.getElementById('editor-word-count');
    if (el) el.textContent = words + (words === 1 ? ' word' : ' words');
  }

  function applyEditorFormat(fmt) {
    const ta = document.getElementById('story-body');
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    const sel = ta.value.slice(start, end);
    let insert = '';

    if (fmt === 'bold') insert = '**' + (sel || 'bold text') + '**';
    else if (fmt === 'italic') insert = '*' + (sel || 'italic text') + '*';
    else if (fmt === 'underline') insert = '__' + (sel || 'underlined text') + '__';
    else if (fmt === 'h2') insert = '\n\n## ' + (sel || 'Section Heading') + '\n\n';
    else if (fmt === 'quote') insert = '\n\n> ' + (sel || 'Quote or highlight...') + '\n\n';
    else if (fmt === 'list') insert = '\n\n- ' + (sel ? sel.replace(/\n/g, '\n- ') : 'First point\n- Second point') + '\n\n';
    else if (fmt === 'divider') insert = '\n\n---\n\n';

    ta.value = ta.value.slice(0, start) + insert + ta.value.slice(end);
    ta.focus();
    updateEditorWordCount();
  }

  // =========================================================================
  // 7. INITIALIZATION
  // =========================================================================
  function init() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'paper';
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.getElementById('theme-btn').onclick = function () {
      const next = document.documentElement.getAttribute('data-theme') === 'darkroom' ? 'paper' : 'darkroom';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(THEME_KEY, next);
    };

    document.getElementById('home-brand-btn').onclick = function () { setView('home'); };
    document.querySelectorAll('.nav-item').forEach(function (b) {
      b.onclick = function () { setView(b.getAttribute('data-view')); };
    });

    // Vault Modal Wiring
    document.getElementById('open-vault-btn').onclick = function () { openVaultModal(false); };
    document.getElementById('close-vault-btn').onclick = function () { document.getElementById('vault-modal').classList.remove('open'); };
    document.getElementById('vault-reset-link').onclick = function () { openVaultModal(true); };

    document.getElementById('lock-vault-btn').onclick = function () {
      vaultSession = { unlocked: false, mode: 'none', token: '', repo: DEFAULT_REPO };
      syncChrome();
      render();
      showToast('Vault Locked');
    };

    document.getElementById('vault-setup-form').onsubmit = async function (e) {
      e.preventDefault();
      const repo = document.getElementById('vault-repo-input').value.trim();
      const token = document.getElementById('vault-token-input').value.trim();
      const pass = document.getElementById('vault-new-pass').value;
      const errEl = document.getElementById('vault-setup-err');
      const btn = document.getElementById('vault-setup-submit');

      errEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Verifying Key...';

      try {
        await verifyGitHubWriteAccess(repo, token);
        await saveEncryptedVault(repo, token, pass);
        vaultSession = { unlocked: true, mode: 'github', token: token, repo: repo };
        document.getElementById('vault-token-input').value = '';
        document.getElementById('vault-new-pass').value = '';
        document.getElementById('vault-modal').classList.remove('open');
        await loadData();
        showToast('Vault Unlocked!');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Verify & Create Vault';
      }
    };

    document.getElementById('vault-unlock-form').onsubmit = async function (e) {
      e.preventDefault();
      const pass = document.getElementById('vault-unlock-pass').value;
      const errEl = document.getElementById('vault-unlock-err');
      const btn = document.getElementById('vault-unlock-submit');

      errEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Unlocking...';

      try {
        const creds = await decryptSavedVault(pass);
        await verifyGitHubWriteAccess(creds.repo, creds.token);
        vaultSession = { unlocked: true, mode: 'github', token: creds.token, repo: creds.repo };
        document.getElementById('vault-unlock-pass').value = '';
        document.getElementById('vault-modal').classList.remove('open');
        await loadData();
        showToast('Vault Unlocked!');
      } catch (err) {
        errEl.textContent = 'Incorrect password or expired token. Try again or set up a new key.';
        errEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Unlock Vault';
      }
    };

    // Studio & Photo Uploader Wiring
    document.getElementById('open-studio-btn').onclick = function () { openStudio(null); };
    document.getElementById('close-studio-btn').onclick = function () { document.getElementById('studio-modal').classList.remove('open'); };
    document.getElementById('cancel-studio-btn').onclick = function () { document.getElementById('studio-modal').classList.remove('open'); };
    document.getElementById('story-form').onsubmit = saveStoryLive;

    document.getElementById('story-font-style').onchange = syncEditorPreviewStyle;
    document.getElementById('story-body').addEventListener('input', updateEditorWordCount);
    document.querySelectorAll('[data-align]').forEach(function (btn) {
      btn.onclick = function () {
        currentEditorAlign = btn.getAttribute('data-align');
        syncEditorPreviewStyle();
      };
    });
    document.querySelectorAll('[data-fmt]').forEach(function (btn) {
      btn.onclick = function () {
        applyEditorFormat(btn.getAttribute('data-fmt'));
      };
    });

    document.querySelectorAll('.m-tab').forEach(function (tb) {
      tb.onclick = function () {
        const target = tb.getAttribute('data-tab');
        document.querySelectorAll('.m-tab').forEach(function (x) { x.classList.toggle('active', x === tb); });
        ['upload', 'gphotos', 'vlog'].forEach(function (k) {
          document.getElementById('tab-' + k).style.display = k === target ? 'block' : 'none';
        });
      };
    });

    const dz = document.getElementById('media-dropzone');
    const fp = document.getElementById('file-picker-input');
    dz.onclick = function () { fp.click(); };

    async function handleWebFiles(files) {
      const arr = Array.from(files || []).filter(function (f) { return f.type.startsWith('image/'); });
      if (!arr.length) return;
      for (let i = 0; i < arr.length; i++) {
        setStatus('Optimizing & uploading photo ' + (i + 1) + ' of ' + arr.length + '...');
        try {
          const uploadedUrl = await uploadPhotoFile(arr[i]);
          stagedPhotos.push({ url: uploadedUrl, thumbUrl: uploadedUrl, caption: '' });
          renderStaged();
        } catch (err) {
          setStatus('Upload failed: ' + err.message);
          return;
        }
      }
      setStatus('✓ Uploaded ' + arr.length + ' photo(s) straight to your site!');
    }

    fp.onchange = function () { handleWebFiles(fp.files); fp.value = ''; };
    dz.ondragover = function (e) { e.preventDefault(); };
    dz.ondrop = function (e) { e.preventDefault(); handleWebFiles(e.dataTransfer.files); };

    // Paste Google Drive Share Links / Google Photos Image Address
    document.getElementById('fetch-gphotos-btn').onclick = async function () {
      const input = document.getElementById('gphotos-input').value.trim();
      if (!input) return setStatus('Paste a Google Drive share link or image URL first.');

      // 1. Check for one or multiple Google Drive share links!
      const tokens = input.split(/[\s,\n]+/).filter(Boolean);
      const driveIds = [];
      tokens.forEach(function (tok) {
        const id = extractDriveFileId(tok);
        if (id && driveIds.indexOf(id) === -1) driveIds.push(id);
      });
      if (driveIds.length > 0) {
        driveIds.forEach(function (id) {
          stagedPhotos.push({
            url: 'https://lh3.googleusercontent.com/d/' + id + '=w2200',
            thumbUrl: 'https://lh3.googleusercontent.com/d/' + id + '=w800',
            caption: ''
          });
        });
        document.getElementById('gphotos-input').value = '';
        renderStaged();
        return setStatus('✓ Linked ' + driveIds.length + ' photo(s) directly from your Google Drive (0 GitHub storage used)!');
      }

      // 2. Check for Google Photos lh3.googleusercontent.com image addresses
      const lh3 = input.match(/https:\/\/lh3\.googleusercontent\.com\/[A-Za-z0-9_/-]{30,}/g);
      if (lh3 && lh3.length) {
        lh3.forEach(function (u) {
          const base = u.split('=')[0];
          stagedPhotos.push({ url: base + '=w1920-h1440-no', thumbUrl: base + '=w720-h540-no', caption: '' });
        });
        document.getElementById('gphotos-input').value = '';
        renderStaged();
        return setStatus('✓ Linked ' + lh3.length + ' Google Photos frame(s).');
      }

      if (/^https?:\/\/\S+/i.test(input)) {
        stagedPhotos.push({ url: input, thumbUrl: input, caption: '' });
        document.getElementById('gphotos-input').value = '';
        renderStaged();
        setStatus('✓ External image link added.');
      }
    };

    // Google Drive Storage Bridge Modal Wiring
    document.getElementById('open-gdrive-btn').onclick = function () {
      const cfg = getGDriveBridgeConfig() || {};
      document.getElementById('gdrive-script-url').value = cfg.url || '';
      document.getElementById('gdrive-secret-input').value = cfg.secret || '';
      document.getElementById('gdrive-modal').classList.add('open');
    };
    document.getElementById('close-gdrive-btn').onclick = function () {
      document.getElementById('gdrive-modal').classList.remove('open');
    };
    document.getElementById('copy-gas-btn').onclick = function () {
      const code = document.getElementById('apps-script-code').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code);
      showToast('Script Copied!');
    };
    document.getElementById('clear-gdrive-btn').onclick = function () {
      localStorage.removeItem(GDRIVE_BRIDGE_KEY);
      document.getElementById('gdrive-script-url').value = '';
      document.getElementById('gdrive-secret-input').value = '';
      document.getElementById('gdrive-modal').classList.remove('open');
      syncChrome();
      showToast('Switched to GitHub Storage');
    };
    document.getElementById('gdrive-form').onsubmit = function (e) {
      e.preventDefault();
      const url = document.getElementById('gdrive-script-url').value.trim();
      const secret = document.getElementById('gdrive-secret-input').value;
      if (!url) {
        localStorage.removeItem(GDRIVE_BRIDGE_KEY);
      } else {
        localStorage.setItem(GDRIVE_BRIDGE_KEY, JSON.stringify({ url: url, secret: secret }));
      }
      document.getElementById('gdrive-modal').classList.remove('open');
      syncChrome();
      showToast(url ? 'Google Drive Storage Connected!' : 'Using GitHub Storage');
    };

    // Profile & Global Typeset Modal Wiring
    document.getElementById('bar-edit-story-btn').onclick = function () {
      const st = (journal.stories || []).find(function (s) { return s.id === activeStoryId; });
      if (st) openStudio(st);
    };

    document.getElementById('open-typeset-btn').onclick = function () {
      const p = journal.profile || {};
      document.getElementById('global-font-select').value = p.defaultFont || 'editorial';
      document.getElementById('global-align-select').value = p.defaultAlign || 'justify';
      document.getElementById('global-size-select').value = p.defaultSize || 'normal';
      document.getElementById('typeset-modal').classList.add('open');
    };
    document.getElementById('close-typeset-btn').onclick = function () {
      document.getElementById('typeset-modal').classList.remove('open');
    };
    document.getElementById('typeset-form').onsubmit = async function (e) {
      e.preventDefault();
      const btn = document.getElementById('save-typeset-btn');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      const font = document.getElementById('global-font-select').value;
      const align = document.getElementById('global-align-select').value;
      const size = document.getElementById('global-size-select').value;
      try {
        const fresh = await fetchFreshJournalFromGitHub();
        const updated = fresh.data;
        updated.profile = Object.assign({}, updated.profile || {}, {
          defaultFont: font,
          defaultAlign: align,
          defaultSize: size
        });
        // Also update existing stories if they didn't have a custom override or apply site-wide
        (updated.stories || []).forEach(function (s) {
          s.fontStyle = font;
          s.textAlign = align;
          s.fontSize = size;
        });
        await commitJournalToGitHub(updated, 'Update site typeset & font style');
        document.getElementById('typeset-modal').classList.remove('open');
        render();
        showToast('Site Typeset Updated!');
      } catch (err) {
        alert('Typeset save error: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Apply & Save Live';
      }
    };

    document.getElementById('open-profile-btn').onclick = function () {
      const p = journal.profile || {};
      document.getElementById('prof-name').value = p.name || '';
      document.getElementById('prof-tagline').value = p.tagline || '';
      document.getElementById('prof-bio').value = p.bio || '';
      document.getElementById('prof-ig').value = p.instagram || '';
      document.getElementById('prof-email').value = p.email || '';
      document.getElementById('prof-banner-enabled').checked = Boolean(p.bannerEnabled);
      document.getElementById('prof-banner-kicker').value = p.bannerKicker || '✦ 2027 ✦';
      document.getElementById('prof-banner-text').value = p.bannerText || 'Happy New Year — Wishing you warm light, quiet moments, and beautiful journeys ahead.';
      document.getElementById('profile-modal').classList.add('open');
    };
    const nyDismiss = document.getElementById('ny-dismiss-btn');
    if (nyDismiss) {
      nyDismiss.onclick = function () {
        bannerDismissedInSession = true;
        document.getElementById('celebration-banner').style.display = 'none';
      };
    }
    document.getElementById('close-profile-btn').onclick = function () { document.getElementById('profile-modal').classList.remove('open'); };
    document.getElementById('profile-form').onsubmit = saveProfileLive;

    // Lightbox Wiring
    document.getElementById('lb-close-btn').onclick = closeLightbox;
    document.getElementById('lb-prev-btn').onclick = function () { openLightbox(lightboxIdx - 1); };
    document.getElementById('lb-next-btn').onclick = function () { openLightbox(lightboxIdx + 1); };
    window.addEventListener('keydown', function (e) {
      if (!document.getElementById('lightbox').classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') openLightbox(lightboxIdx - 1);
      if (e.key === 'ArrowRight') openLightbox(lightboxIdx + 1);
    });

    // Support visiting https://sripati-frames.github.io/#vault directly!
    if (window.location.hash === '#vault' || window.location.hash === '#login') {
      openVaultModal(false);
    }

    loadData();
  }

  init();
})();
