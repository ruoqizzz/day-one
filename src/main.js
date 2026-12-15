import { Soundscape } from './audio.js';
import { CHAPTERS, ENDLESS_TWISTS } from './chapters.js';
import { StorybookRenderer } from './renderer.js';

const STORAGE_KEY = 'day_one_game_save_v1';

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

class DayOneGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new StorybookRenderer(this.canvas);
    this.audio = new Soundscape();

    this.ui = {
      titleScreen: document.getElementById('title-screen'),
      btnStart: document.getElementById('btn-start'),
      hud: document.getElementById('hud'),
      dayLabel: document.getElementById('day-label'),
      chapterSub: document.getElementById('chapter-sub'),
      keepsakesTray: document.getElementById('keepsakes-tray'),
      progressText: document.getElementById('progress-text'),
      btnAudio: document.getElementById('btn-audio'),
      audioIcon: document.getElementById('audio-icon'),
      btnChapters: document.getElementById('btn-chapters'),
      noticeCard: document.getElementById('notice-card'),
      noticeTag: document.getElementById('notice-tag'),
      noticeTitle: document.getElementById('notice-title'),
      noticeBody: document.getElementById('notice-body'),
      flipCalendar: document.getElementById('flip-calendar'),
      flipCard: document.getElementById('flip-card'),
      flipFace: document.getElementById('flip-face'),
      btnAck: document.getElementById('btn-ack'),
      ackText: document.getElementById('ack-text'),
      btnContinue: document.getElementById('btn-continue'),
      continueText: document.getElementById('continue-text'),
      controlHint: document.getElementById('control-hint'),
      endingChoices: document.getElementById('ending-choices'),
      btnRest: document.getElementById('btn-rest'),
      btnEndless: document.getElementById('btn-endless'),
      endingFooter: document.getElementById('ending-footer'),
      btnPostcard: document.getElementById('btn-postcard'),
      btnPlayEndless: document.getElementById('btn-play-endless'),
      btnRestart: document.getElementById('btn-restart'),
      keepsakeToast: document.getElementById('keepsake-toast'),
      toastIcon: document.getElementById('toast-icon'),
      toastText: document.getElementById('toast-text'),
      chapterModal: document.getElementById('chapter-modal'),
      btnCloseModal: document.getElementById('btn-close-modal'),
      chapterList: document.getElementById('chapter-list'),
      modalKeepsakeList: document.getElementById('modal-keepsake-list'),
      rotateHint: document.getElementById('rotate-hint'),
      btnIgnoreRotate: document.getElementById('btn-ignore-rotate'),
    };

    this.save = this._loadSave();
    this.ignoreRotate = false;
    this.input = {
      keyPush: false,
      pointerPush: false,
      pulseBoost: 0,
    };

    this.state = this._createInitialState();
    this.pendingAckCallback = null;
    this.pendingContinueCallback = null;
    this.timers = [];

    this._bindEvents();
    this._handleResize();
    this._renderKeepsakesUI();
    this._loadChapter(0, { showHud: false });

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _createInitialState() {
    return {
      mode: 'title', // title | playing | cutscene | await_continue | choice | resting | endless
      chapterIndex: 0,
      chapter: CHAPTERS[0],
      activeTriggerAt: 0.99,
      endlessCount: 1,
      time: 0,
      slopeAngle: (20 * Math.PI) / 180,
      targetSlopeAngle: (20 * Math.PI) / 180,
      slopeLerpSpeed: 2.0,
      waveAmp: 0,
      targetWaveAmp: 0,
      wavePhase: 0,

      startU: 0.08,
      flagU: 0.94,
      targetFlagU: 0.94,
      boulderU: 0.14,
      boulderVel: 0,
      boulderRot: 0,
      boulderRadius: 46,
      boulderSplit: 0,
      handProgress: 0,

      boyU: 0.05,
      boyPose: 'standing',
      walkPhase: 0,
      stepAccum: 0,
      stamina: 1.0,
      strain: 0,
      slipCooldown: 0,
      effortSpent: 0,
      hasPushedOnce: false,

      windStrength: 0.08,
      targetWind: 0.08,
      rainLevel: 0,
      targetRain: 0,
      endingWarmth: 0,
      restingGlow: 0,
      catAlpha: 0,
      isResting: false,
      shake: 0,

      triggered: false,
      lockedByAck: false,
      midTiltDone: false,
      milestoneIdx: 0,
      noteIdx: 0,
      clutterIdx: 0,
      stuckNotes: [],
      clutter: [],

      crow: {
        visible: true,
        perched: false,
        flyingIn: false,
        flyingOut: false,
        x: -60,
        y: 80,
        vx: 0,
        vy: 0,
        facing: 1,
        landedOnce: false,
      },

      whisperText: '',
      whisperAlpha: 0,
      whisperTimer: 0,
      thoughtText: '',
      thoughtAlpha: 0,
      thoughtTimer: 0,

      particles: [],
      boulderScreen: null,
      boyScreen: null,
    };
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          keepsakes: Array.isArray(parsed.keepsakes) ? parsed.keepsakes : [],
          endlessBest: parsed.endlessBest || 0,
        };
      }
    } catch (_) {}
    return { keepsakes: [], endlessBest: 0 };
  }

  _persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save));
    } catch (_) {}
  }

  _clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
  }

  _after(ms, fn) {
    const id = setTimeout(() => {
      this.timers = this.timers.filter((t) => t !== id);
      fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));

    this.ui.btnStart.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playFeltNote(261.63, 2.2, 0.08);
      this.ui.titleScreen.classList.add('hidden');
      this.ui.hud.classList.remove('hidden');
      this.ui.controlHint.classList.remove('hidden');
      this.state.mode = 'playing';
      this._loadChapter(0, { showHud: true });
    });

    this.ui.btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.ui.audioIcon.textContent = muted ? '🔇' : '🔊';
    });

    this.ui.btnChapters.addEventListener('click', (e) => {
      e.stopPropagation();
      this._openChapterModal();
    });
    this.ui.btnCloseModal.addEventListener('click', () => {
      this.ui.chapterModal.classList.add('hidden');
    });
    this.ui.chapterModal.addEventListener('click', (e) => {
      if (e.target === this.ui.chapterModal) {
        this.ui.chapterModal.classList.add('hidden');
      }
    });

    this.ui.btnAck.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleAckClick();
    });

    this.ui.btnContinue.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleContinueClick();
    });

    this.ui.btnRest.addEventListener('click', () => this._enterRestingEnding());
    this.ui.btnEndless.addEventListener('click', () => this._startEndlessMode());
    this.ui.btnPlayEndless.addEventListener('click', () => this._startEndlessMode());
    this.ui.btnRestart.addEventListener('click', () => {
      this._hideEndingUI();
      this._loadChapter(0, { showHud: true });
    });
    this.ui.btnPostcard.addEventListener('click', () => this._downloadPostcard());

    this.ui.btnIgnoreRotate.addEventListener('click', () => {
      this.ignoreRotate = true;
      this.ui.rotateHint.classList.add('hidden');
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Space') {
        if (this.state.mode === 'title') return;
        if (this.pendingContinueCallback && e.code === 'Space') {
          e.preventDefault();
          this._handleContinueClick();
          return;
        }
        e.preventDefault();
        this.audio.unlock();
        if (!this.input.keyPush) {
          this.input.pulseBoost = Math.min(0.16, this.input.pulseBoost + 0.075);
        }
        this.input.keyPush = true;
      } else if (e.code === 'Enter' || e.code === 'KeyE') {
        if (this.pendingAckCallback) {
          e.preventDefault();
          this._handleAckClick();
        } else if (this.pendingContinueCallback) {
          e.preventDefault();
          this._handleContinueClick();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Space') {
        this.input.keyPush = false;
      }
    });

    const startPush = (e) => {
      if (this.state.mode !== 'playing' && this.state.mode !== 'endless') return;
      if (e.target !== this.canvas) return;
      e.preventDefault();
      this.audio.unlock();
      this.input.pointerPush = true;
      this.input.pulseBoost = Math.min(0.16, this.input.pulseBoost + 0.075);
    };
    const endPush = () => {
      this.input.pointerPush = false;
    };

    this.canvas.addEventListener('pointerdown', startPush);
    window.addEventListener('pointerup', endPush);
    window.addEventListener('pointercancel', endPush);
    window.addEventListener('blur', () => {
      this.input.keyPush = false;
      this.input.pointerPush = false;
    });
  }

  _handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h, window.devicePixelRatio || 1);

    const isPortraitPhone = h > w * 1.15 && w < 640;
    if (isPortraitPhone && !this.ignoreRotate) {
      this.ui.rotateHint.classList.remove('hidden');
    } else {
      this.ui.rotateHint.classList.add('hidden');
    }
  }

  _computeTriggerAt(ch) {
    // Chapter 1 hits 99% (touches DAY 2 then flips back); others randomize starting from 55%!
    if (ch.mechanic === 'day1_flip') return 0.99;
    if (ch.mechanic === 'slope_flip') return randRange(0.55, 0.72);
    if (ch.mechanic === 'raise_bar') return randRange(0.78, 0.90);
    if (ch.mechanic === 'polite_notes') return randRange(0.70, 0.85);
    if (ch.mechanic === 'clutter_split') return randRange(0.74, 0.88);
    if (ch.mechanic === 'wave_rain') return randRange(0.60, 0.78);
    return randRange(0.55, 0.95);
  }

  _loadChapter(index, { showHud = true } = {}) {
    this._clearTimers();
    this._hideNotice();
    this._hideAck();
    this._hideContinue();
    this._hideEndingUI();

    const ch = CHAPTERS[index];
    const s = this.state;

    s.chapterIndex = index;
    s.chapter = ch;
    s.activeTriggerAt = this._computeTriggerAt(ch);
    s.mode = showHud ? 'playing' : 'title';
    s.triggered = false;
    s.lockedByAck = false;
    s.midTiltDone = false;
    s.milestoneIdx = 0;
    s.noteIdx = 0;
    s.clutterIdx = 0;
    s.stuckNotes = [];
    s.clutter = [];
    s.particles = [];
    s.boulderSplit = 0;
    s.handProgress = 0;
    s.isResting = false;
    s.endingWarmth = 0;
    s.restingGlow = 0;
    s.catAlpha = 0;

    s.startU = 0.08;
    s.flagU = 0.94;
    s.targetFlagU = 0.94;
    s.boulderU = 0.14;
    s.boulderVel = 0;
    s.boyU = 0.05;
    s.boyPose = 'standing';
    s.stamina = 1.0;
    s.strain = 0;
    s.slipCooldown = 0;
    s.effortSpent = 0;

    s.slopeAngle = (ch.baseSlopeDeg * Math.PI) / 180;
    s.targetSlopeAngle = s.slopeAngle;
    s.slopeLerpSpeed = 1.8;

    s.targetWaveAmp = ch.mechanic === 'wave_rain' ? 1.05 : 0;
    s.waveAmp = s.targetWaveAmp * 0.45;
    s.targetRain = ch.rain ? 0.85 : 0;
    s.targetWind = ch.rain ? 0.25 : 0.09;

    s.crow = {
      visible: true,
      perched: false,
      flyingIn: false,
      flyingOut: false,
      x: -60,
      y: this.renderer.height * 0.22,
      vx: 0,
      vy: 0,
      facing: 1,
      landedOnce: false,
    };

    this.ui.dayLabel.textContent = ch.dayLabel;
    this.ui.chapterSub.textContent = ch.subtitle;
    this.ui.progressText.textContent = '0%';

    if (showHud) {
      this.ui.hud.classList.remove('hidden');
      if (ch.introWhisper) {
        this._showWhisper(ch.introWhisper, 4.2);
      } else if (index > 0) {
        this._showWhisper(`${ch.code} · ${ch.name}`, 2.6);
      }
    }
  }

  _startEndlessMode() {
    this._clearTimers();
    this._hideEndingUI();
    this._hideNotice();
    this._hideAck();
    this._hideContinue();

    const s = this.state;
    s.mode = 'endless';
    s.isResting = false;
    s.endingWarmth = 0;
    s.restingGlow = 0;
    s.catAlpha = 0;

    const randomWave = Math.random() < 0.5;
    const baseDeg = randRange(18, 25);

    s.chapter = {
      id: 99,
      code: '∞',
      dayLabel: 'DAY 1',
      name: '又是第一天',
      subtitle: `第 ${s.endlessCount} 次第一天`,
      baseSlopeDeg: baseDeg,
      crowAt: randRange(0.2, 0.42),
      weight: randRange(1.04, 1.18),
      flagText: 'DAY 2',
      mechanic: 'endless',
      continueLabel: '继续 Day 1',
    };
    s.activeTriggerAt = randRange(0.55, 0.96);
    s.triggered = false;
    s.boulderSplit = 0;
    s.handProgress = 0;
    s.stuckNotes = [];
    s.clutter = [];
    s.particles = [];
    s.boulderU = 0.14;
    s.boulderVel = 0;
    s.boyU = 0.05;
    s.boyPose = 'standing';
    s.stamina = 1.0;
    s.strain = 0;
    s.flagU = 0.94;
    s.targetFlagU = 0.94;
    s.targetSlopeAngle = (baseDeg * Math.PI) / 180;
    s.targetWaveAmp = randomWave ? randRange(0.55, 1.05) : 0;
    s.targetRain = randomWave ? 0.45 : 0;
    s.targetWind = 0.12;

    this.ui.dayLabel.textContent = 'DAY 1';
    this.ui.chapterSub.textContent = `第 ${s.endlessCount} 次第一天`;
    this.ui.hud.classList.remove('hidden');
    this._showWhisper(`第 ${s.endlessCount} 次第一天`, 2.4);
  }

  _hideEndingUI() {
    this.ui.endingChoices.classList.add('hidden');
    this.ui.endingFooter.classList.add('hidden');
  }

  _showNotice({ tag, title, body, flipCalendar = false }) {
    this.ui.noticeTag.textContent = tag || '';
    this.ui.noticeTitle.textContent = title || '';
    this.ui.noticeBody.textContent = body || '';
    if (flipCalendar) {
      this.ui.flipCalendar.classList.remove('hidden');
      this.ui.flipFace.textContent = 'DAY 2';
      this.ui.flipCard.classList.remove('flipping');
      void this.ui.flipCard.offsetWidth;
      this._after(520, () => {
        this.ui.flipCard.classList.add('flipping');
        this.audio.playAckClick();
        this._after(390, () => {
          this.ui.flipFace.textContent = 'DAY 1';
        });
      });
    } else {
      this.ui.flipCalendar.classList.add('hidden');
    }
    this.ui.noticeCard.classList.remove('hidden');
    this.audio.playNoticeChime();
  }

  _hideNotice() {
    this.ui.noticeCard.classList.add('hidden');
  }

  _showAck(label, callback) {
    this.ui.ackText.textContent = label || '好的';
    this.ui.btnAck.classList.remove('hidden');
    this.pendingAckCallback = callback;
  }

  _hideAck() {
    this.ui.btnAck.classList.add('hidden');
    this.pendingAckCallback = null;
  }

  _handleAckClick() {
    if (!this.pendingAckCallback) return;
    this.audio.unlock();
    this.audio.playAckClick();
    const cb = this.pendingAckCallback;
    this._hideAck();
    cb();
  }

  _showContinue(label, callback) {
    this.state.mode = 'await_continue';
    this.ui.continueText.textContent = label || '站起来';
    this.ui.btnContinue.classList.remove('hidden');
    this.pendingContinueCallback = callback;
  }

  _hideContinue() {
    this.ui.btnContinue.classList.add('hidden');
    this.pendingContinueCallback = null;
  }

  _handleContinueClick() {
    if (!this.pendingContinueCallback) return;
    this.audio.unlock();
    this.audio.playAckClick();
    const cb = this.pendingContinueCallback;
    this._hideContinue();
    cb();
  }

  _showWhisper(text, seconds = 3.0) {
    this.state.whisperText = text;
    this.state.whisperTimer = seconds;
  }

  _showThought(text, seconds = 6.5) {
    if (!text) return;
    this.state.thoughtText = text;
    this.state.thoughtTimer = seconds;
  }

  _collectKeepsake(ks) {
    if (!ks) return;
    const isNew = !this.save.keepsakes.includes(ks.id);
    if (isNew) {
      this.save.keepsakes.push(ks.id);
      this._persistSave();
      this._renderKeepsakesUI();
    }
    this.ui.toastIcon.textContent = ks.icon;
    this.ui.toastText.textContent = `兜里多了：${ks.name}`;
    this.ui.keepsakeToast.classList.remove('hidden');
    this._after(3400, () => {
      this.ui.keepsakeToast.classList.add('hidden');
    });
  }

  _renderKeepsakesUI() {
    this.ui.keepsakesTray.innerHTML = '';
    for (const ch of CHAPTERS) {
      if (this.save.keepsakes.includes(ch.keepsake.id)) {
        const span = document.createElement('span');
        span.className = 'keepsake-pip';
        span.textContent = ch.keepsake.icon;
        span.title = `${ch.keepsake.name} — ${ch.keepsake.desc}`;
        this.ui.keepsakesTray.appendChild(span);
      }
    }
  }

  _openChapterModal() {
    this.ui.chapterList.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-item' + (this.state.chapterIndex === idx && this.state.mode !== 'endless' ? ' active' : '');
      btn.innerHTML = `<div class="chapter-item-num">DAY 1 · ${ch.code}</div><div class="chapter-item-name">${ch.name}</div>`;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.ui.chapterModal.classList.add('hidden');
        this.ui.titleScreen.classList.add('hidden');
        this._loadChapter(idx, { showHud: true });
      });
      this.ui.chapterList.appendChild(btn);
    });

    this.ui.modalKeepsakeList.innerHTML = '';
    if (this.save.keepsakes.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'keepsake-chip empty';
      empty.textContent = '兜里还是空的，先去推推石头吧。';
      this.ui.modalKeepsakeList.appendChild(empty);
    } else {
      for (const ch of CHAPTERS) {
        if (this.save.keepsakes.includes(ch.keepsake.id)) {
          const chip = document.createElement('span');
          chip.className = 'keepsake-chip';
          chip.textContent = `${ch.keepsake.icon} ${ch.keepsake.name}`;
          this.ui.modalKeepsakeList.appendChild(chip);
        }
      }
    }

    this.ui.chapterModal.classList.remove('hidden');
  }

  _triggerChapterEvent() {
    const s = this.state;
    if (s.triggered) return;
    s.triggered = true;
    s.mode = 'cutscene';
    this.input.keyPush = false;
    this.input.pointerPush = false;
    s.boyPose = 'standing';

    this._crowFlyOff();
    const ch = s.chapter;

    if (ch.mechanic === 'day1_flip') {
      // Brief pause right at 100% DAY 2 so the contrast actually lands!
      this.ui.progressText.textContent = '100%';
      this._after(320, () => {
        this._showNotice(ch.notice);
        s.targetWind = 0.88;
      });
      this._after(1450, () => {
        s.boulderVel = -0.36;
        this._spawnWindBurst(18);
        s.boyPose = 'sitting';
        s.shake = 0.55;
      });
      this._after(3400, () => {
        s.targetWind = 0.09;
        this._showThought(ch.afterThought, 99);
        this._collectKeepsake(ch.keepsake);
        this._showContinue(ch.continueLabel, () => this._loadChapter(1, { showHud: true }));
      });
    } else if (ch.mechanic === 'slope_flip') {
      this._showNotice(ch.notice);
      this._after(800, () => {
        s.slopeLerpSpeed = 1.45;
        s.targetSlopeAngle = (-16 * Math.PI) / 180;
        this.audio.playThud(0.55);
      });
      this._after(2900, () => {
        this._showThought(ch.afterThought, 99);
        this._collectKeepsake(ch.keepsake);
        this._showContinue(ch.continueLabel, () => this._loadChapter(2, { showHud: true }));
      });
    } else if (ch.mechanic === 'raise_bar') {
      this._showNotice(ch.notice);
      this._after(750, () => {
        s.slopeLerpSpeed = 2.2;
        s.targetSlopeAngle = (68 * Math.PI) / 180;
        s.targetFlagU = 1.04;
        s.boulderVel = -0.45;
        s.boyPose = 'sitting';
        s.shake = 0.95;
        this.audio.playThud(0.78);
      });
      this._after(2900, () => {
        s.targetSlopeAngle = (19 * Math.PI) / 180;
        this._showThought(ch.afterThought, 99);
        this._collectKeepsake(ch.keepsake);
        this._showContinue(ch.continueLabel, () => this._loadChapter(3, { showHud: true }));
      });
    } else if (ch.mechanic === 'polite_notes') {
      this._showNotice(ch.notice);
      this._after(900, () => {
        s.boulderVel = -0.38;
        s.boyPose = 'sitting';
        this.audio.playThud(0.55);
      });
      this._after(2200, () => {
        this._showAck(ch.finalAck || '好的', () => {
          this._hideNotice();
          this._showThought(ch.afterThought, 99);
          this._collectKeepsake(ch.keepsake);
          this._showContinue(ch.continueLabel, () => this._loadChapter(4, { showHud: true }));
        });
      });
    } else if (ch.mechanic === 'clutter_split') {
      this._showNotice(ch.notice);
      const start = performance.now();
      const animHands = (now) => {
        const t = (now - start) / 1000;
        if (s.chapterIndex !== 4) return;
        s.handProgress = Math.min(1, t / 0.85);
        if (t > 0.95) {
          s.boulderSplit = Math.min(1.6, (t - 0.95) * 0.95);
        }
        if (t < 2.8) requestAnimationFrame(animHands);
      };
      requestAnimationFrame(animHands);

      this._after(1300, () => {
        s.boulderVel = -0.36;
        s.boyPose = 'sitting';
        s.shake = 0.7;
        this.audio.playThud(0.75);
      });
      this._after(3300, () => {
        this._showThought(ch.afterThought, 99);
        this._collectKeepsake(ch.keepsake);
        this._showContinue(ch.continueLabel, () => this._loadChapter(5, { showHud: true }));
      });
    } else if (ch.mechanic === 'wave_rain') {
      s.boulderVel = -0.32;
      s.targetWaveAmp = 1.4;
      this._after(2400, () => {
        s.targetWaveAmp = 0.0;
        s.targetSlopeAngle = (5 * Math.PI) / 180;
        s.targetRain = 0.22;
      });
      this._after(3600, () => {
        s.mode = 'choice';
        s.boyPose = 'standing';
        this.ui.endingChoices.classList.remove('hidden');
      });
    } else if (ch.mechanic === 'endless') {
      const twist = ENDLESS_TWISTS[Math.floor(Math.random() * ENDLESS_TWISTS.length)];
      this._showNotice({
        tag: `DAY 1 · #${s.endlessCount}`,
        title: twist.title,
        body: twist.body,
        flipCalendar: twist.kind === 'breeze',
      });
      if (twist.kind === 'flip') {
        this._after(700, () => {
          s.targetSlopeAngle = (-15 * Math.PI) / 180;
        });
      } else if (twist.kind === 'steep') {
        this._after(700, () => {
          s.targetSlopeAngle = (64 * Math.PI) / 180;
          s.boulderVel = -0.4;
          s.boyPose = 'sitting';
        });
      } else {
        s.targetWind = 0.8;
        this._after(800, () => {
          s.boulderVel = -0.36;
          s.boyPose = 'sitting';
          this._spawnWindBurst(14);
        });
      }
      this._after(2800, () => {
        s.endlessCount += 1;
        this.save.endlessBest = Math.max(this.save.endlessBest, s.endlessCount);
        this._persistSave();
        this._showContinue(`开始第 ${s.endlessCount} 次第一天`, () => this._startEndlessMode());
      });
    }
  }

  _enterRestingEnding() {
    this._clearTimers();
    const s = this.state;
    s.mode = 'resting';
    s.isResting = true;
    s.boyPose = 'resting';
    s.targetRain = 0.0;
    s.targetWind = 0.04;
    s.targetSlopeAngle = (3.5 * Math.PI) / 180;
    s.targetWaveAmp = 0;

    s.boulderU = 0.56;
    s.boyU = 0.485;
    s.boulderVel = 0;

    this.ui.endingChoices.classList.add('hidden');
    this.ui.controlHint.classList.add('hidden');
    this.audio.playEndingChord();
    this._collectKeepsake(CHAPTERS[5].keepsake);

    this._after(1400, () => {
      this.ui.endingFooter.classList.remove('hidden');
    });
  }

  _downloadPostcard() {
    const out = document.createElement('canvas');
    out.width = 1600;
    out.height = 900;
    const g = out.getContext('2d');

    g.fillStyle = '#f2ede4';
    g.fillRect(0, 0, out.width, out.height);

    const pad = 44;
    const frameW = out.width - pad * 2;
    const frameH = out.height - pad * 2 - 74;
    const src = this.canvas;
    const srcAspect = src.width / src.height;
    const dstAspect = frameW / frameH;
    let sx = 0, sy = 0, sw = src.width, sh = src.height;
    if (srcAspect > dstAspect) {
      sw = src.height * dstAspect;
      sx = (src.width - sw) / 2;
    } else {
      sh = src.width / dstAspect;
      sy = (src.height - sh) / 2;
    }
    g.drawImage(src, sx, sy, sw, sh, pad, pad, frameW, frameH);

    g.strokeStyle = 'rgba(60, 54, 49, 0.22)';
    g.lineWidth = 2;
    g.strokeRect(pad, pad, frameW, frameH);

    g.fillStyle = '#3c3631';
    g.font = '400 26px "Songti SC", "STSong", Georgia, serif';
    g.fillText('山坡还会变，石头还会滚。但今天，先靠一会儿。', pad + 4, out.height - 46);

    g.fillStyle = '#8b7f74';
    g.font = '600 18px -apple-system, sans-serif';
    g.textAlign = 'right';
    g.fillText('第一天 · DAY ONE', out.width - pad - 4, out.height - 48);

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'day-one-postcard.png';
    a.click();
  }

  _crowFlyOff() {
    const c = this.state.crow;
    if (!c.visible) return;
    if (c.perched && this.state.boulderScreen) {
      c.x = this.state.boulderScreen.x;
      c.y = this.state.boulderScreen.y - this.state.boulderScreen.r;
    }
    c.perched = false;
    c.flyingIn = false;
    c.flyingOut = true;
    c.facing = -1;
    c.vx = 180;
    c.vy = -125;
    this.audio.playCrowCaw();
  }

  _spawnDust(x, y, count = 2) {
    for (let i = 0; i < count; i++) {
      this.state.particles.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 6,
        vx: -20 - Math.random() * 26,
        vy: -10 - Math.random() * 18,
        size: 2.5 + Math.random() * 4.5,
        alpha: 0.48,
        life: 0.75 + Math.random() * 0.4,
        color: '#c9bfb1',
      });
    }
  }

  _spawnBreath(x, y) {
    this.state.particles.push({
      kind: 'breath',
      x: x + 16,
      y: y - 54,
      vx: 14 + Math.random() * 10,
      vy: -12 - Math.random() * 10,
      size: 4 + Math.random() * 3,
      alpha: 0.55,
      life: 0.9,
    });
  }

  _spawnWindBurst(count = 12) {
    const w = this.renderer.width;
    const h = this.renderer.height;
    for (let i = 0; i < count; i++) {
      this.state.particles.push({
        kind: 'wind',
        x: w + Math.random() * 280,
        y: h * (0.15 + Math.random() * 0.65),
        vx: -540 - Math.random() * 240,
        vy: 35 + Math.random() * 40,
        len: 45 + Math.random() * 70,
        alpha: 0.55,
        life: 1.6,
      });
    }
  }

  _spawnFallingNote(text) {
    const b = this.state.boulderScreen || { x: this.renderer.width * 0.5, y: this.renderer.height * 0.5 };
    this.state.particles.push({
      kind: 'falling_note',
      text,
      x: b.x + (Math.random() - 0.5) * 24,
      y: b.y - 190,
      targetY: b.y - 86,
      vx: 0,
      vy: 135,
      rot: (Math.random() - 0.5) * 0.1,
      alpha: 0.96,
      life: 99,
      pinned: true,
    });
  }

  _update(dt) {
    const s = this.state;
    s.time += dt;
    s.shake = Math.max(0, s.shake - dt * 2.4);
    s.slipCooldown = Math.max(0, s.slipCooldown - dt);
    s.inputPushActive = (this.input.keyPush || this.input.pointerPush) && !s.lockedByAck && s.slipCooldown <= 0;
    this.input.pulseBoost = Math.max(0, this.input.pulseBoost - dt * 0.32);

    s.slopeAngle += (s.targetSlopeAngle - s.slopeAngle) * Math.min(1, dt * s.slopeLerpSpeed);
    s.flagU += (s.targetFlagU - s.flagU) * Math.min(1, dt * 2.5);
    s.waveAmp += (s.targetWaveAmp - s.waveAmp) * Math.min(1, dt * 1.4);
    if (s.waveAmp > 0.01) s.wavePhase += dt * 1.45;
    s.rainLevel += (s.targetRain - s.rainLevel) * Math.min(1, dt * 1.2);
    s.windStrength += (s.targetWind - s.windStrength) * Math.min(1, dt * 2.0);

    if (s.isResting) {
      s.endingWarmth = Math.min(1, s.endingWarmth + dt * 0.35);
      s.restingGlow = Math.min(1, s.restingGlow + dt * 0.42);
      if (s.endingWarmth > 0.45) {
        s.catAlpha = Math.min(1, s.catAlpha + dt * 0.55);
      }
    }

    if (s.whisperTimer > 0) {
      s.whisperTimer -= dt;
      s.whisperAlpha = Math.min(1, s.whisperAlpha + dt * 2.6);
    } else {
      s.whisperAlpha = Math.max(0, s.whisperAlpha - dt * 1.6);
    }

    if (s.thoughtTimer > 0) {
      s.thoughtTimer -= dt;
      s.thoughtAlpha = Math.min(1, s.thoughtAlpha + dt * 3.5);
    } else {
      s.thoughtAlpha = Math.max(0, s.thoughtAlpha - dt * 2.2);
    }

    // Main gameplay physics with REAL heavy resistance, slope drag & slip!
    const ch = s.chapter;
    const localAngle = this.renderer.getLocalAngle(s, s.boulderU);
    const crowWeight = s.crow.perched ? 0.16 : 0;
    const clutterDrag = 1 + s.clutter.length * 0.16 + s.stuckNotes.length * 0.09 + crowWeight;
    const totalWeight = (ch ? ch.weight : 1) * clutterDrag;

    if (s.mode === 'playing' || s.mode === 'endless') {
      const pushing = s.inputPushActive;
      // Real gravity pulling downhill based on actual local terrain slope!
      const slopeGravity = Math.sin(Math.max(0, localAngle)) * 0.23 * totalWeight;

      if (pushing) {
        if (!s.hasPushedOnce) {
          s.hasPushedOnce = true;
          this._after(2600, () => this.ui.controlHint.classList.add('hidden'));
        }
        s.boyPose = 'pushing';
        // Build up physical push strain against heavy inertia
        s.strain = Math.min(1, s.strain + dt * 2.6);
        s.stamina = Math.max(0, s.stamina - dt * (0.19 + Math.max(0, localAngle - 0.3) * 0.25));
        s.effortSpent += dt;

        // If player pushes until completely out of breath -> sneakers slip on gravel!
        if (s.stamina <= 0.02) {
          s.slipCooldown = 0.72;
          s.stamina = 0.28;
          s.boulderVel = -0.14;
          s.shake = 0.45;
          this.audio.playSlip();
          if (s.boyScreen) {
            this._spawnDust(s.boyScreen.x, s.boyScreen.y, 6);
            this._spawnBreath(s.boyScreen.x, s.boyScreen.y);
          }
          this._showWhisper('脚底打滑了，喘口气再顶', 1.6);
        } else {
          const fatigueFactor = 0.28 + s.stamina * 0.72;
          const pushForce = (0.148 + this.input.pulseBoost * 0.32) * s.strain * fatigueFactor;
          // Net acceleration = pushForce / totalWeight - slopeGravity
          const netAccel = (pushForce / totalWeight) - slopeGravity * 0.62;
          s.boulderVel += netAccel * dt * 2.4;
          // Clamp realistic heavy creeping max speed
          const maxUpSpeed = Math.max(0.018, (0.056 * fatigueFactor) / totalWeight);
          s.boulderVel = Math.max(-0.18, Math.min(maxUpSpeed, s.boulderVel));

          // Extra subtle terrain wobble drag when rolling over bumpy clutter
          if (s.clutter.length > 0 && Math.sin(s.boulderRot * 2) > 0.72) {
            s.boulderVel *= 0.88;
          }
        }

        s.walkPhase += dt * (4.4 + Math.max(0, s.boulderVel) * 46);
        s.stepAccum += dt * (2.1 + Math.max(0, s.boulderVel) * 14);

        if (s.stepAccum >= 1) {
          s.stepAccum = 0;
          this.audio.playStep();
          if (s.boyScreen) this._spawnDust(s.boyScreen.x - 4, s.boyScreen.y, 2);
          if (s.stamina < 0.52 && s.boyScreen && Math.random() < 0.65) {
            this._spawnBreath(s.boyScreen.x, s.boyScreen.y);
          }
        }
      } else {
        s.boyPose = s.slipCooldown > 0 ? 'sitting' : 'standing';
        s.strain = Math.max(0, s.strain - dt * 4.5);
        s.stamina = Math.min(1, s.stamina + dt * 0.55);

        if (s.lockedByAck) {
          s.boulderVel *= Math.max(0, 1 - dt * 10);
        } else {
          // Real backward pull when you let go!
          s.boulderVel -= slopeGravity * dt * 1.45;
          s.boulderVel = Math.max(-0.26, s.boulderVel * Math.max(0, 1 - dt * 1.15));
        }
      }

      s.boulderU += s.boulderVel * dt;
      if (s.boulderU < s.startU + 0.04) {
        s.boulderU = s.startU + 0.04;
        if (s.boulderVel < -0.08) this.audio.playThud(0.28);
        if (s.boulderVel < 0) s.boulderVel = 0;
      }

      const slopeLen = Math.min(this.renderer.width * 0.78, this.renderer.height * 1.45);
      const ds = s.boulderVel * dt * slopeLen;
      s.boulderRot += ds / Math.max(24, s.boulderRadius);

      const contactOffset = 0.088;
      const desiredBoyU = s.boulderU - contactOffset;
      s.boyU += (desiredBoyU - s.boyU) * Math.min(1, dt * 12);

      const rawProg = (s.boulderU - (s.startU + 0.04)) / Math.max(0.2, s.flagU - (s.startU + 0.04));
      const prog = Math.max(0, Math.min(0.99, rawProg));
      this.ui.progressText.textContent = `${Math.floor(prog * 100)}%`;

      // Crow lands calmly and adds tangible weight!
      const crowAt = ch.crowAt || 0.34;
      if (prog > crowAt && !s.crow.landedOnce && !s.crow.flyingIn && !s.crow.flyingOut) {
        s.crow.flyingIn = true;
        s.crow.x = -40;
        s.crow.y = this.renderer.height * 0.2;
        s.crow.facing = -1;
      }

      this._checkChapterBeats(prog);

      if (prog >= s.activeTriggerAt) {
        this._triggerChapterEvent();
      }
    } else if (s.mode === 'cutscene' || s.mode === 'await_continue') {
      const isDownhillFlip = s.slopeAngle < -0.02;
      if (isDownhillFlip) {
        s.boulderVel += 0.56 * dt;
        s.boulderVel = Math.min(0.85, s.boulderVel);
        s.boulderU += s.boulderVel * dt;
      } else {
        const grav = Math.sin(localAngle) * 0.42;
        s.boulderVel -= Math.max(0.11, grav) * dt;
        s.boulderVel = Math.max(-0.62, s.boulderVel);
        s.boulderU += s.boulderVel * dt;

        const minU = s.startU + 0.04;
        if (s.boulderU <= minU) {
          if (s.boulderVel < -0.18) {
            this.audio.playThud(0.45);
            if (s.boulderScreen) this._spawnDust(s.boulderScreen.groundX, s.boulderScreen.groundY, 6);
          }
          s.boulderU = minU;
          s.boulderVel = 0;
        }
      }

      const slopeLen = Math.min(this.renderer.width * 0.78, this.renderer.height * 1.45);
      s.boulderRot += (s.boulderVel * dt * slopeLen) / Math.max(24, s.boulderRadius);

      if (s.boyPose === 'sitting') {
        const targetSeatU = Math.max(s.startU + 0.01, Math.min(s.boyU, s.boulderU + 0.09));
        s.boyU += (targetSeatU - s.boyU) * Math.min(1, dt * 1.8);
      } else if (s.chapter && s.chapter.mechanic === 'wave_rain') {
        const targetStandU = Math.max(s.startU, s.boulderU - 0.088);
        if (Math.abs(s.boyU - targetStandU) > 0.01) {
          s.boyU += (targetStandU - s.boyU) * Math.min(1, dt * 1.8);
          s.walkPhase += dt * 4.5;
        }
      }

      if (s.mode === 'cutscene') {
        const rawProg = (s.boulderU - (s.startU + 0.04)) / Math.max(0.2, s.flagU - (s.startU + 0.04));
        if (!(s.chapter && s.chapter.mechanic === 'day1_flip' && s.boulderVel === 0 && rawProg > 0.95)) {
          this.ui.progressText.textContent = `${Math.max(0, Math.min(99, Math.floor(rawProg * 100)))}%`;
        }
      }
    }

    this._updateCrow(dt);
    this._updateParticles(dt);

    this.audio.updateContinuous({
      stoneSpeed: s.boulderVel,
      windStrength: s.windStrength,
      rainLevel: s.rainLevel,
      time: s.time,
    });
  }

  _checkChapterBeats(prog) {
    const s = this.state;
    const ch = s.chapter;
    if (!ch) return;

    // Chapter 2 subtle early slope shift so the hill feels alive!
    if (ch.mechanic === 'slope_flip' && !s.midTiltDone && prog >= 0.34) {
      s.midTiltDone = true;
      s.targetSlopeAngle = (27 * Math.PI) / 180;
      this._showWhisper('坡度好像悄悄变陡了一点', 2.4);
    }

    // Chapter 3: Raise the bar milestones
    if (ch.mechanic === 'raise_bar' && ch.milestones && s.milestoneIdx < ch.milestones.length) {
      const m = ch.milestones[s.milestoneIdx];
      if (prog >= m.at) {
        s.milestoneIdx++;
        s.targetSlopeAngle = (m.slopeDeg * Math.PI) / 180;
        s.targetFlagU = Math.min(1.03, s.targetFlagU + 0.028);
        s.boulderVel = Math.min(s.boulderVel, -0.05);
        this._showWhisper(m.whisper, 2.8);
        this.audio.playFeltNote(293.66 - s.milestoneIdx * 24, 1.6, 0.065);
      }
    }

    // Chapter 4: Polite floating notes requiring "[ 好的 ]" (and bumping stone slightly back!)
    if (ch.mechanic === 'polite_notes' && ch.notes && s.noteIdx < ch.notes.length && !s.lockedByAck) {
      const note = ch.notes[s.noteIdx];
      if (prog >= note.at) {
        s.noteIdx++;
        s.lockedByAck = true;
        s.boulderVel = -0.06;
        s.shake = 0.3;
        this.input.keyPush = false;
        this.input.pointerPush = false;
        this._spawnFallingNote(note.text);
        this.audio.playNoticeChime();
        this._showAck(note.ack || '好的', () => {
          s.stuckNotes.push({ angle: (s.noteIdx * 1.45) - s.boulderRot });
          for (const pt of s.particles) {
            if (pt.kind === 'falling_note' && pt.pinned) {
              pt.pinned = false;
              pt.life = 0.45;
            }
          }
          s.lockedByAck = false;
        });
      }
    }

    // Chapter 5: Clutter drops sticking onto boulder (real thud + pushback!)
    if (ch.mechanic === 'clutter_split' && ch.clutterDrops && s.clutterIdx < ch.clutterDrops.length) {
      const drop = ch.clutterDrops[s.clutterIdx];
      if (prog >= drop.at) {
        s.clutterIdx++;
        s.clutter.push({
          kind: drop.kind,
          angle: -s.boulderRot + (s.clutterIdx * 1.25 - 0.6),
        });
        s.boulderVel = -0.09;
        s.shake = 0.55;
        this.audio.playThud(0.6);
        this._showWhisper(drop.whisper, 2.6);
      }
    }
  }

  _updateCrow(dt) {
    const c = this.state.crow;
    const b = this.state.boulderScreen;
    if (!c.visible) return;

    if (c.flyingIn && b) {
      const tx = b.x + b.r * 0.08;
      const ty = b.y - b.r * 0.97;
      c.x += (tx - c.x) * Math.min(1, dt * 2.8);
      c.y += (ty - c.y) * Math.min(1, dt * 2.8);
      if (Math.hypot(tx - c.x, ty - c.y) < 8) {
        c.flyingIn = false;
        c.perched = true;
        c.landedOnce = true;
        c.facing = 1;
        // Tangible weight jolt when crow lands!
        this.state.boulderVel = Math.min(this.state.boulderVel, -0.075);
        this.state.shake = 0.3;
        this.audio.playThud(0.32);
        this.audio.playCrowCaw();
      }
    } else if (c.flyingOut) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x > this.renderer.width + 80 || c.y < -80) {
        c.visible = false;
        c.flyingOut = false;
      }
    }
  }

  _updateParticles(dt) {
    const arr = this.state.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const pt = arr[i];
      if (!pt.pinned) pt.life -= dt;
      if (pt.kind === 'falling_note') {
        if (pt.y < pt.targetY) {
          pt.y = Math.min(pt.targetY, pt.y + pt.vy * dt);
        }
        if (!pt.pinned && pt.life < 0.5) pt.alpha = Math.max(0, pt.life / 0.5);
      } else {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'dust' || pt.kind === 'breath') {
          pt.size += dt * 3.5;
          pt.alpha = Math.max(0, pt.alpha - dt * 0.62);
        } else if (pt.kind === 'wind') {
          pt.alpha = Math.max(0, pt.alpha - dt * 0.35);
        }
      }
      if (pt.life <= 0 || pt.alpha <= 0.01) {
        arr.splice(i, 1);
      }
    }
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this._update(dt);
    this.renderer.render(this.state);
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new DayOneGame();
});
