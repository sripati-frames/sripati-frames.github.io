/**
 * Serene, Minimalist Squarespace-Style Photography & Story Journal
 */
(function () {
  'use strict';

  const THEME_KEY = 'serene_journal_theme_v4';
  const TOPIC_DESCRIPTIONS = {
    'Street & Light': 'Candid geometry, afternoon shadows, and quiet corners.',
    'Nature & Quiet': 'Early mist, still water, and landscapes before dawn.',
    'Travel & Places': 'Unfamiliar streets, blue-hour lanterns, and notes from away.',
    'Vlogs & Motion': 'Short films, ambient sound, and moving diaries.'
  };

  let journal = { profile: {}, topics: [], stories: [] };
  let activeView = 'home'; // 'home' | 'topics' | 'topic-detail' | 'about' | 'story'
  let activeTopic = '';
  let activeStoryId = null;

  let lightboxPhotos = [];
  let lightboxIdx = 0;
  let stagedPhotos = [];

  const mainEl = document.getElementById('main-content');

  let isLocalEditable = false;

  function resolveAssetUrl(u) {
    const str = String(u || '');
    // Convert leading "/uploads/..." to relative "uploads/..." so GitHub Pages project subpaths (username.github.io/repo/) work seamlessly!
    if (str.startsWith('/uploads/')) return str.slice(1);
    return str;
  }

  async function loadData() {
    try {
      const res = await fetch('api/journal', { cache: 'no-store' });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        journal = await res.json();
        isLocalEditable = true;
      } else {
        throw new Error('Static mode');
      }
    } catch (e) {
      isLocalEditable = false;
      const res2 = await fetch('data/journal.json');
      if (res2.ok) journal = await res2.json();
    }
    const authorBar = document.getElementById('local-author-bar');
    if (authorBar) {
      authorBar.style.display = isLocalEditable ? 'flex' : 'none';
    }
    const name = (journal.profile && journal.profile.name) || 'Field Notes & Frames';
    document.title = name;
    document.getElementById('home-brand-btn').textContent = name;
    document.getElementById('footer-copy').textContent = '© ' + new Date().getFullYear() + ' ' + name;
    render();
  }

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
        item.coverUrl = first ? resolveAssetUrl(first.photos[0].url) : '';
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

  // --- 1. Serene Homepage ---
  function renderHome() {
    const p = journal.profile || {};
    const stories = journal.stories || [];
    const topics = getTopicsList();
    let html = '<div class="container">';

    if (p.tagline) {
      html += '<section class="quiet-intro"><h1>' + escapeHtml(p.tagline) + '</h1></section>';
    }

    // Lead Story (Clean Gallery Print)
    if (stories.length > 0) {
      const lead = stories[0];
      html += '<article class="lead-story" data-story="' + escapeAttr(lead.id) + '">';
      html += '  <div class="lead-photo"><img src="' + escapeAttr(getCover(lead)) + '" alt="' + escapeAttr(lead.title) + '" /></div>';
      html += '  <div class="lead-caption-block">';
      html += '    <div class="meta-kicker">' + escapeHtml(lead.category || 'Story') + (lead.location ? '  ·  ' + escapeHtml(lead.location) : '') + '</div>';
      html += '    <h2 class="lead-title">' + escapeHtml(lead.title) + '</h2>';
      if (lead.subtitle) html += '    <p class="lead-subtitle">' + escapeHtml(lead.subtitle) + '</p>';
      html += '  </div>';
      html += '</article>';
    }

    // Minimalist Topic Portrait Cards
    if (topics.length > 0) {
      html += '<div class="section-divider-heading">Topics</div>';
      html += '<section class="topics-minimal-grid">';
      topics.forEach(function (tp) {
        html += '<div class="topic-minimal-card" data-topic="' + escapeAttr(tp.title) + '">';
        html += '  <div class="topic-minimal-photo"><img src="' + escapeAttr(tp.coverUrl) + '" alt="' + escapeAttr(tp.title) + '" loading="lazy" /></div>';
        html += '  <h3 class="topic-minimal-name">' + escapeHtml(tp.title) + '</h3>';
        html += '  <div class="topic-minimal-count">' + tp.stories.length + (tp.stories.length === 1 ? ' Story' : ' Stories') + '</div>';
        html += '</div>';
      });
      html += '</section>';
    }

    // Remaining Stories in Clean 2-Column Rhythm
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
      html += '  <div class="story-item-photo"><img src="' + escapeAttr(getCover(st)) + '" alt="' + escapeAttr(st.title) + '" loading="lazy" /></div>';
      html += '  <div class="meta-kicker">' + escapeHtml(st.category || 'Story') + (isVlog ? ' · Vlog' : '') + '  ·  ' + formatDate(st.date) + '</div>';
      html += '  <h3 class="story-item-title">' + escapeHtml(st.title) + '</h3>';
      html += '  <p class="story-item-excerpt">' + escapeHtml(st.subtitle || plainExcerpt(st.body, 140)) + '</p>';
      html += '</article>';
    });
    html += '</section>';
    return html;
  }

  // --- 2. Topics Overview ---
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
      html += '  <div class="topic-minimal-photo"><img src="' + escapeAttr(tp.coverUrl) + '" alt="' + escapeAttr(tp.title) + '" /></div>';
      html += '  <h2 class="topic-minimal-name">' + escapeHtml(tp.title) + '</h2>';
      html += '  <div class="topic-minimal-count">' + tp.stories.length + (tp.stories.length === 1 ? ' Story' : ' Stories') + '</div>';
      html += '</div>';
    });
    html += '</section></div>';

    mainEl.innerHTML = html;
    bindLinks();
  }

  // --- 3. Single Topic View ---
  function renderSingleTopic(topicName) {
    const topics = getTopicsList();
    const found = topics.find(function (t) { return t.title === topicName; }) || {
      title: topicName,
      description: '',
      stories: []
    };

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

  // --- 4. Pure, Uncluttered Story & Vlog Reader ---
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

    if (story.vlogUrl) {
      html += renderVideo(story.vlogUrl);
    }

    let cursor = 0;
    if (photos.length > 0) {
      html += renderPhotoFigure(photos[0], 0);
      cursor = 1;
    }

    const blocks = (story.body || '').split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
    blocks.forEach(function (blk, idx) {
      if (blk.startsWith('>')) {
        html += '<blockquote class="pullquote">“' + formatInline(escapeHtml(blk.replace(/^>\s*/, ''))) + '”</blockquote>';
      } else if (blk.startsWith('##')) {
        html += '<div class="prose"><h2>' + escapeHtml(blk.replace(/^##+\s*/, '')) + '</h2></div>';
      } else if (blk === '---' || blk === '* * *') {
        html += '<div style="text-align:center; margin:36px 0; color:var(--ink-faint); letter-spacing:0.5em;">* * *</div>';
      } else {
        html += '<div class="prose"><p>' + formatInline(escapeHtml(blk)) + '</p></div>';
      }

      if (cursor < photos.length && (idx % 2 === 1 || idx === blocks.length - 1)) {
        if ((photos.length - cursor) >= 2) {
          html += '<div class="article-diptych">';
          html += '  <figure><img src="' + escapeAttr(resolveAssetUrl(photos[cursor].url)) + '" alt="" data-lb="' + cursor + '" />' + (photos[cursor].caption ? '<figcaption class="photo-cap">' + escapeHtml(photos[cursor].caption) + '</figcaption>' : '') + '</figure>';
          html += '  <figure><img src="' + escapeAttr(resolveAssetUrl(photos[cursor + 1].url)) + '" alt="" data-lb="' + (cursor + 1) + '" />' + (photos[cursor + 1].caption ? '<figcaption class="photo-cap">' + escapeHtml(photos[cursor + 1].caption) + '</figcaption>' : '') + '</figure>';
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

    // Quiet bottom bar (keeps top completely pure!)
    html += '  <div class="article-foot">';
    html += '    <button type="button" class="quiet-link" id="back-btn">← Back to Journal</button>';
    html += '    <div style="display:flex; gap:18px;">';
    if (story.camera) html += '<span class="meta-kicker" style="margin:0;">' + escapeHtml(story.camera) + '</span>';
    if (isLocalEditable) {
      html += '      <button type="button" class="quiet-link" id="edit-btn">Edit</button>';
      html += '      <button type="button" class="quiet-link" id="del-btn">Delete</button>';
    }
    html += '    </div>';
    html += '  </div>';
    html += '</article>';

    mainEl.innerHTML = html;

    document.getElementById('back-btn').onclick = function () { setView('home'); };
    document.getElementById('article-topic-link').onclick = function () { setView('topic-detail', story.category || 'Street & Light'); };
    if (isLocalEditable) {
      document.getElementById('edit-btn').onclick = function () { openStudio(story); };
      document.getElementById('del-btn').onclick = async function () {
        if (!window.confirm('Delete this story?')) return;
        await fetch('/api/stories/' + encodeURIComponent(story.id), { method: 'DELETE' });
        await loadData();
        setView('home');
      };
    }

    mainEl.querySelectorAll('[data-lb]').forEach(function (img) {
      img.onclick = function () { openLightbox(Number(img.getAttribute('data-lb'))); };
    });
  }

  function renderPhotoFigure(ph, idx) {
    return (
      '<figure class="article-photo-wide">' +
      '  <img src="' + escapeAttr(resolveAssetUrl(ph.url)) + '" alt="" data-lb="' + idx + '" />' +
      (ph.caption ? '  <figcaption class="photo-cap">' + escapeHtml(ph.caption) + '</figcaption>' : '') +
      '</figure>'
    );
  }

  function renderVideo(u) {
    const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    const vm = u.match(/vimeo\.com\/(\d+)/);
    let inner = '';
    if (yt) inner = '<iframe src="https://www.youtube.com/embed/' + yt[1] + '?rel=0" allowfullscreen title="Vlog"></iframe>';
    else if (vm) inner = '<iframe src="https://player.vimeo.com/video/' + vm[1] + '" allowfullscreen title="Vlog"></iframe>';
    else inner = '<video controls preload="metadata" playsinline src="' + escapeAttr(u) + '"></video>';
    return '<div class="vlog-box"><div class="vlog-aspect">' + inner + '</div></div>';
  }

  // --- 5. Calm About Page ---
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

  // --- Lightbox ---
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

  // --- Minimal Writing Studio ---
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
    document.getElementById('gphotos-input').value = isEdit ? (story.googleAlbumUrl || '') : '';
    document.getElementById('story-body').value = isEdit ? (story.body || '') : '';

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
        '  <img src="' + escapeAttr(p.thumbUrl || p.url) + '" alt="" />' +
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

  // --- Helpers ---
  function getCover(st) {
    if (st.photos && st.photos.length) return resolveAssetUrl(st.photos[0].url);
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600"><rect width="900" height="600" fill="#ebe8e1"/></svg>');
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
  function formatInline(s) { return s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br/>'); }

  // --- Init Events ---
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

    document.getElementById('open-studio-btn').onclick = function () { openStudio(null); };
    document.getElementById('close-studio-btn').onclick = function () { document.getElementById('studio-modal').classList.remove('open'); };
    document.getElementById('cancel-studio-btn').onclick = function () { document.getElementById('studio-modal').classList.remove('open'); };

    document.querySelectorAll('.m-tab').forEach(function (tb) {
      tb.onclick = function () {
        const target = tb.getAttribute('data-tab');
        document.querySelectorAll('.m-tab').forEach(function (x) { x.classList.toggle('active', x === tb); });
        ['gphotos', 'upload', 'vlog'].forEach(function (k) {
          document.getElementById('tab-' + k).style.display = k === target ? 'block' : 'none';
        });
      };
    });

    document.getElementById('fetch-gphotos-btn').onclick = async function () {
      const input = document.getElementById('gphotos-input').value.trim();
      if (!input) return setStatus('Paste a Google Photos link first.');
      setStatus('Importing photos...');
      try {
        const res = await fetch('/api/google-photos/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: input, cacheLocally: true })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not import');
        (data.photos || []).forEach(function (p) { stagedPhotos.push({ url: p.fullUrl, thumbUrl: p.thumbUrl, caption: '' }); });
        renderStaged();
        setStatus('Added ' + data.count + ' photo(s).');
      } catch (err) {
        setStatus(err.message);
      }
    };

    const dz = document.getElementById('media-dropzone');
    const fp = document.getElementById('file-picker-input');
    dz.onclick = function () { fp.click(); };
    async function uploadFiles(files) {
      const arr = Array.from(files || []);
      if (!arr.length) return;
      setStatus('Uploading...');
      for (let i = 0; i < arr.length; i++) {
        const f = arr[i];
        const dataUrl = await new Promise(function (r) { const fr = new FileReader(); fr.onload = function () { r(fr.result); }; fr.readAsDataURL(f); });
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: f.name, dataUrl: dataUrl })
        });
        const out = await res.json();
        if (res.ok) {
          if (out.isVideo) document.getElementById('story-vlog-url').value = out.url;
          else stagedPhotos.push({ url: out.url, thumbUrl: out.url, caption: '' });
        }
      }
      renderStaged();
      setStatus('Ready.');
    }
    fp.onchange = function () { uploadFiles(fp.files); fp.value = ''; };
    dz.ondragover = function (e) { e.preventDefault(); };
    dz.ondrop = function (e) { e.preventDefault(); uploadFiles(e.dataTransfer.files); };

    document.getElementById('story-form').onsubmit = async function (e) {
      e.preventDefault();
      const selVal = document.getElementById('story-topic-select').value;
      const customVal = document.getElementById('story-custom-topic').value.trim();
      const category = selVal === '__custom__' ? (customVal || 'Journal') : selVal;
      const vlogUrl = document.getElementById('story-vlog-url').value.trim();
      const payload = {
        id: document.getElementById('story-id').value || undefined,
        title: document.getElementById('story-title').value.trim(),
        subtitle: document.getElementById('story-subtitle').value.trim(),
        category: category,
        type: vlogUrl ? 'vlog' : 'photo',
        location: document.getElementById('story-location').value.trim(),
        date: document.getElementById('story-date').value,
        camera: document.getElementById('story-camera').value.trim(),
        vlogUrl: vlogUrl,
        body: document.getElementById('story-body').value.trim(),
        photos: stagedPhotos
      };
      const res = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await res.json();
      if (res.ok) {
        document.getElementById('studio-modal').classList.remove('open');
        await loadData();
        setView('story', out.story.id);
      }
    };

    document.getElementById('open-profile-btn').onclick = function () {
      const p = journal.profile || {};
      document.getElementById('prof-name').value = p.name || '';
      document.getElementById('prof-tagline').value = p.tagline || '';
      document.getElementById('prof-bio').value = p.bio || '';
      document.getElementById('prof-ig').value = p.instagram || '';
      document.getElementById('prof-email').value = p.email || '';
      document.getElementById('profile-modal').classList.add('open');
    };
    document.getElementById('close-profile-btn').onclick = function () { document.getElementById('profile-modal').classList.remove('open'); };
    document.getElementById('profile-form').onsubmit = async function (e) {
      e.preventDefault();
      await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: document.getElementById('prof-name').value.trim(),
          tagline: document.getElementById('prof-tagline').value.trim(),
          bio: document.getElementById('prof-bio').value.trim(),
          instagram: document.getElementById('prof-ig').value.trim(),
          email: document.getElementById('prof-email').value.trim()
        })
      });
      document.getElementById('profile-modal').classList.remove('open');
      const pubBtn = document.getElementById('publish-live-btn');
    if (pubBtn) {
      pubBtn.onclick = async function () {
        pubBtn.disabled = true;
        pubBtn.textContent = 'Publishing...';
        try {
          const res = await fetch('/api/publish', { method: 'POST' });
          const out = await res.json();
          if (!res.ok) throw new Error(out.error || 'Publish failed');
          pubBtn.textContent = '✓ Live Updated!';
          setTimeout(function () { pubBtn.textContent = 'Publish to GitHub ↗'; pubBtn.disabled = false; }, 3000);
        } catch (err) {
          alert(err.message);
          pubBtn.textContent = 'Publish to GitHub ↗';
          pubBtn.disabled = false;
        }
      };
    }

    loadData();
    };

    document.getElementById('lb-close-btn').onclick = closeLightbox;
    document.getElementById('lb-prev-btn').onclick = function () { openLightbox(lightboxIdx - 1); };
    document.getElementById('lb-next-btn').onclick = function () { openLightbox(lightboxIdx + 1); };
    window.addEventListener('keydown', function (e) {
      if (!document.getElementById('lightbox').classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') openLightbox(lightboxIdx - 1);
      if (e.key === 'ArrowRight') openLightbox(lightboxIdx + 1);
    });

    const pubBtn = document.getElementById('publish-live-btn');
    if (pubBtn) {
      pubBtn.onclick = async function () {
        pubBtn.disabled = true;
        pubBtn.textContent = 'Publishing...';
        try {
          const res = await fetch('/api/publish', { method: 'POST' });
          const out = await res.json();
          if (!res.ok) throw new Error(out.error || 'Publish failed');
          pubBtn.textContent = '✓ Live Updated!';
          setTimeout(function () { pubBtn.textContent = 'Publish to GitHub ↗'; pubBtn.disabled = false; }, 3000);
        } catch (err) {
          alert(err.message);
          pubBtn.textContent = 'Publish to GitHub ↗';
          pubBtn.disabled = false;
        }
      };
    }

    loadData();
  }

  init();
})();
