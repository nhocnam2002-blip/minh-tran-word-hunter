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
  let musicWanted = true;
  let message = '';
  const effectsKey = 'reasy.answer-sound';
  let effectsEnabled = true;
  let effectsChosen = false;
  let effectsContext;
  try {
    const saved = localStorage.getItem(effectsKey);
    if (saved === 'true' || saved === 'false') {
      effectsEnabled = saved === 'true';
      effectsChosen = true;
    }
  } catch {}

  function unlockEffects() {
    if (!effectsEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!effectsContext && AudioContext) effectsContext = new AudioContext();
      if (effectsContext?.state === 'suspended') void effectsContext.resume().catch(() => {});
    } catch {}
  }

  window.WhAnswerSound = {
    unlock: unlockEffects,
    resetDefault(value=true) {
      if (!effectsChosen) effectsEnabled = value;
      refresh();
    },
    play(correct) {
      if (!effectsEnabled) return;
      unlockEffects();
      const ctx = effectsContext;
      if (!ctx || ctx.state !== 'running') return;
      const notes = correct ? [[523.25,0,.12],[659.25,.09,.12],[783.99,.18,.20]]
        : [[293.66,0,.15],[196,.12,.22]];
      try { for (const [frequency,offset,duration] of notes) {
        const start = ctx.currentTime + offset;
        const voice = ctx.createOscillator();
        const envelope = ctx.createGain();
        voice.type = correct ? 'sine' : 'triangle';
        voice.frequency.value = frequency;
        voice.connect(envelope);
        envelope.connect(ctx.destination);
        envelope.gain.setValueAtTime(.001,start);
        envelope.gain.exponentialRampToValueAtTime(.09,start+.012);
        envelope.gain.exponentialRampToValueAtTime(.001,start+duration);
        voice.start(start);
        voice.stop(start+duration);
        voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
      } } catch {}
    },
  };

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

  async function startMusic() {
    if (starting || enabled || !musicWanted || !controls.size) return;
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
      enabled = controls.size > 0 && musicWanted;
      if (!enabled) pause();
    } catch {
      pause();
      if (musicWanted && controls.size) message = 'Bấm bật nhạc để thử lại.';
    } finally {
      starting = false;
      refresh();
    }
  }

  function toggle() {
    if (starting) return;
    if (enabled) {
      musicWanted = false;
      enabled = false;
      pause();
      refresh();
    } else {
      musicWanted = true;
      void startMusic();
    }
  }

  // A browser requires a real interaction before it can play audible media.
  function startAfterInteraction(event) {
    if (!event.isTrusted || event.target.closest?.('reasy-music')) return;
    if (controls.size && musicWanted && !enabled) void startMusic();
  }
  document.addEventListener('click', startAfterInteraction, true);
  document.addEventListener('keydown', startAfterInteraction, true);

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
          <button type="button" class="tiny ghost" data-answer-sound aria-pressed="true">🔔 Hiệu ứng</button>
        </div>
        <small role="status" data-music-status></small>`;
      this.button = this.querySelector('button');
      this.slider = this.querySelector('input');
      this.value = this.querySelector('[data-volume]');
      this.status = this.querySelector('[data-music-status]');
      this.effects = this.querySelector('[data-answer-sound]');
      this.button.onclick = () => void toggle();
      this.effects.onclick = () => {
        effectsChosen = true;
        effectsEnabled = !effectsEnabled;
        try { localStorage.setItem(effectsKey, String(effectsEnabled)); } catch {}
        if (effectsEnabled) unlockEffects();
        refresh();
      };
      this.slider.oninput = () => {
        volume = Number(this.slider.value);
        try { localStorage.setItem(volumeKey, String(volume)); } catch {}
        refresh();
      };
      controls.add(this);
      refresh();
      if (navigator.userActivation?.isActive) void startMusic();
    }

    disconnectedCallback() {
      controls.delete(this);
      // The next question replaces its controls within the same render.
      queueMicrotask(() => {
        if (controls.size) return;
        enabled = false;
        musicWanted = true;
        message = '';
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
      this.effects.setAttribute('aria-pressed', String(effectsEnabled));
      this.effects.textContent = '🔔 Hiệu ứng · ' + (effectsEnabled ? 'Bật' : 'Tắt');
    }
  }

  customElements.define('reasy-music', ReasyMusic);
})();
