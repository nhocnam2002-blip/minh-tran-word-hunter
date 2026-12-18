'use strict';

(() => {
  const controls = new Set();
  const track = document.createElement('audio');
  track.preload = 'none';
  track.loop = true;

  const volumeKey = 'reasy.music.volume';
  let volume = 35;
  try {
    const saved = localStorage.getItem(volumeKey);
    if (saved !== null && /^\d{1,3}$/.test(saved)) volume = Math.min(100, Number(saved));
  } catch {}

  let context, gain;
  let enabled = false;
  let starting = false;
  let message = '';

  function updateVolume() {
    const lobby = [...controls].some(control => control.getAttribute('phase') === 'lobby');
    const level = volume / 100 * (lobby ? 1 : 0.55);
    if (gain) gain.gain.setTargetAtTime(level, context.currentTime, 0.03);
    else track.volume = level;
  }

  function refresh() {
    updateVolume();
    for (const control of controls) control.update();
  }

  function pause() {
    track.pause();
  }

  async function toggle() {
    if (starting) return;
    if (enabled) {
      enabled = false;
      pause();
      refresh();
      return;
    }
    message = '';
    starting = true;
    refresh();
    try {
      if (!track.src || track.error) track.src = '/cipher.mp3';
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!context && AudioContext) {
        context = new AudioContext();
        const source = context.createMediaElementSource(track);
        gain = context.createGain();
        source.connect(gain);
        gain.connect(context.destination);
      }
      updateVolume();
      await Promise.all([track.play(), context?.resume()]);
      enabled = controls.size > 0;
      if (!enabled) pause();
    } catch {
      pause();
      message = 'Chưa phát được nhạc. Bấm bật để thử lại.';
    } finally {
      starting = false;
      refresh();
    }
  }

  track.addEventListener('error', () => {
    enabled = false;
    message = 'Chưa tải được nhạc. Bấm bật để thử lại.';
    refresh();
  });

  class ReasyMusic extends HTMLElement {
    static observedAttributes = ['phase'];

    connectedCallback() {
      this.innerHTML = `
        <div class="game-music-controls">
          <button type="button" class="tiny ghost" aria-pressed="false">♫ Nhạc nền</button>
          <label><span>Âm lượng</span><input type="range" min="0" max="100" step="1"><span data-volume></span></label>
        </div>
        <small class="game-music-credit"><a href="https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100844" target="_blank" rel="noopener">Cipher · Kevin MacLeod</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></small>
        <small role="status" data-music-status></small>`;
      this.button = this.querySelector('button');
      this.slider = this.querySelector('input');
      this.value = this.querySelector('[data-volume]');
      this.status = this.querySelector('[data-music-status]');
      this.button.onclick = () => void toggle();
      this.slider.oninput = () => {
        volume = Number(this.slider.value);
        try { localStorage.setItem(volumeKey, String(volume)); } catch {}
        refresh();
      };
      controls.add(this);
      refresh();
    }

    disconnectedCallback() {
      controls.delete(this);
      // The next question replaces its controls within the same render.
      queueMicrotask(() => {
        if (controls.size) return;
        enabled = false;
        pause();
      });
    }

    attributeChangedCallback() {
      if (controls.has(this)) refresh();
    }

    update() {
      this.button.setAttribute('aria-pressed', String(enabled));
      this.button.disabled = starting;
      this.button.textContent = starting ? 'Đang tải nhạc…' : '♫ Nhạc nền · ' + (enabled ? 'Bật' : 'Tắt');
      this.slider.value = String(volume);
      this.slider.setAttribute('aria-valuetext', volume + '%');
      this.value.textContent = volume + '%';
      this.status.textContent = message;
      this.status.hidden = !message;
    }
  }

  customElements.define('reasy-music', ReasyMusic);
})();
