(function (global) {
  'use strict';

  const PROGRESS_KEY = 'eclipse_micrometer_progress_v1';

  class UIController {
    constructor(engine) {
      this.engine = engine;
      this.currentLevelIndex = 0;
      this.progress = this.loadProgress();
      this.bindDOM();
      this.bindEvents();
      this.syncSoundUI();
      this.renderMenuProgress();
      this.renderLevelGrid();
    }

    loadProgress() {
      const defaults = { unlockedLevel: 1, completedLevels: [] };
      try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Math.min(8, Number(parsed.unlockedLevel) || 1)),
          completedLevels: Array.isArray(parsed.completedLevels)
            ? parsed.completedLevels.filter((n) => n >= 1 && n <= 8)
            : [],
        };
      } catch (_) {
        return defaults;
      }
    }

    saveProgress() {
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(this.progress));
      } catch (_) {
        // Ignore storage errors
      }
    }

    markLevelCompleted(levelId) {
      if (!this.progress.completedLevels.includes(levelId)) {
        this.progress.completedLevels.push(levelId);
      }
      if (levelId < 8 && this.progress.unlockedLevel <= levelId) {
        this.progress.unlockedLevel = levelId + 1;
      }
      this.saveProgress();
      this.renderMenuProgress();
      this.renderLevelGrid();
    }

    resetProgress() {
      this.progress = { unlockedLevel: 1, completedLevels: [] };
      this.saveProgress();
      this.renderMenuProgress();
      this.renderLevelGrid();
    }

    bindDOM() {
      this.screens = {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        game: document.getElementById('screen-game'),
      };

      this.modals = {
        instructions: document.getElementById('modal-instructions'),
        sound: document.getElementById('modal-sound'),
        pause: document.getElementById('modal-pause'),
        win: document.getElementById('modal-win'),
        lose: document.getElementById('modal-lose'),
      };

      this.btnPlay = document.getElementById('btn-play');
      this.btnPlayLabel = document.getElementById('btn-play-label');
      this.menuProgressSummary = document.getElementById('menu-progress-summary');
      this.levelGrid = document.getElementById('level-grid');

      // HUD elements
      this.hudLevelNum = document.getElementById('hud-level-num');
      this.hudLevelName = document.getElementById('hud-level-name');
      this.hudLevelObj = document.getElementById('hud-level-obj');
      this.hudCalibText = document.getElementById('hud-calib-text');
      this.hudCalibBar = document.getElementById('hud-calib-bar');
      this.hudNoiseText = document.getElementById('hud-noise-text');
      this.hudNoiseBar = document.getElementById('hud-noise-bar');
      this.hudEclipseBadge = document.getElementById('hud-eclipse-badge');
      this.hudEclipseBar = document.getElementById('hud-eclipse-bar');
      this.hudMarbleStatus = document.getElementById('hud-marble-status');
      this.hudSentryStatus = document.getElementById('hud-sentry-status');
      this.hudAttemptsChip = document.getElementById('hud-attempts-chip');
      this.hudAttemptsVal = document.getElementById('hud-attempts-val');
      this.btnReleaseMarble = document.getElementById('btn-release-marble');

      this.tutorialBanner = document.getElementById('tutorial-banner');
      this.tutorialText = document.getElementById('tutorial-text');
    }

    showScreen(name) {
      Object.values(this.screens).forEach((el) => el.classList.remove('active'));
      this.screens[name].classList.add('active');
    }

    openModal(name) {
      this.modals[name].classList.remove('hidden');
    }

    closeModal(name) {
      this.modals[name].classList.add('hidden');
    }

    closeAllModals() {
      Object.values(this.modals).forEach((el) => el.classList.add('hidden'));
    }

    renderMenuProgress() {
      const done = this.progress.completedLevels.length;
      const nextLvl = Math.min(8, this.progress.unlockedLevel);
      this.btnPlayLabel.textContent = done >= 8 ? 'Replay Sector 8' : `Play Level ${nextLvl}`;
      this.menuProgressSummary.textContent = `Progress: ${done} / 8 Sectors Calibrated`;
    }

    renderLevelGrid() {
      this.levelGrid.innerHTML = '';
      global.EclipseLevels.forEach((lvl, idx) => {
        const unlocked = lvl.id <= this.progress.unlockedLevel;
        const completed = this.progress.completedLevels.includes(lvl.id);

        const card = document.createElement('button');
        card.className = `level-card ${unlocked ? 'unlocked' : 'locked'} ${completed ? 'completed' : ''}`;
        card.disabled = !unlocked;

        const pillClass = completed ? 'pill-done' : unlocked ? 'pill-open' : 'pill-locked';
        const pillText = completed ? 'CLEARED' : unlocked ? 'UNLOCKED' : 'LOCKED';

        card.innerHTML = `
          <div class="level-card-top">
            <span>LEVEL ${lvl.id}</span>
            <span class="level-status-pill ${pillClass}">${pillText}</span>
          </div>
          <div class="level-card-title">${lvl.name}</div>
          <div class="level-card-meta">
            ${lvl.bridges.length} Bridge${lvl.bridges.length > 1 ? 's' : ''} •
            ${lvl.marbles.length} Marble${lvl.marbles.length > 1 ? 's' : ''} •
            ${lvl.sentries.length} Sentr${lvl.sentries.length > 1 ? 'ies' : 'y'}
          </div>
        `;

        if (unlocked) {
          card.addEventListener('click', () => {
            if (global.EclipseAudio) global.EclipseAudio.ensureContext();
            this.startLevel(idx);
          });
        }

        this.levelGrid.appendChild(card);
      });
    }

    startLevel(index) {
      this.currentLevelIndex = Math.max(0, Math.min(7, index));
      const lvl = global.EclipseLevels[this.currentLevelIndex];
      this.closeAllModals();
      this.showScreen('game');
      this.engine.loadLevel(lvl);

      this.hudLevelNum.textContent = `${lvl.id} / 8`;
      this.hudLevelName.textContent = lvl.name;
      this.hudLevelObj.textContent = lvl.objective;

      if (lvl.hint) {
        this.tutorialText.textContent = lvl.hint;
        this.tutorialBanner.classList.remove('hidden');
      } else {
        this.tutorialBanner.classList.add('hidden');
      }

      this.updateHUD();
    }

    pauseGame() {
      if (this.engine.state !== 'playing') return;
      this.engine.state = 'paused';
      this.openModal('pause');
    }

    resumeGame() {
      if (this.engine.state !== 'paused') return;
      this.closeModal('pause');
      this.engine.state = 'playing';
    }

    syncSoundUI() {
      const s = global.EclipseAudio.settings;
      document.getElementById('opt-sound-enabled').checked = s.enabled;
      document.getElementById('opt-volume').value = Math.round(s.volume * 100);
      document.getElementById('opt-volume-val').textContent = `${Math.round(s.volume * 100)}%`;
      document.getElementById('opt-ambient-enabled').checked = s.ambient;
    }

    updateHUD() {
      const lvl = this.engine.level;
      if (!lvl) return;

      // Calibration
      const totalB = this.engine.bridges.length;
      const calB = this.engine.bridges.filter((b) => this.engine.isBridgeCalibrated(b)).length;
      this.hudCalibText.textContent = `${calB} / ${totalB}`;
      this.hudCalibBar.style.width = `${(calB / totalB) * 100}%`;

      // Noise
      const n = Math.round(this.engine.noise);
      this.hudNoiseText.textContent = `${n}%`;
      this.hudNoiseBar.style.width = `${n}%`;

      // Eclipse phase
      const ec = this.engine.getGlobalEclipseStatus();
      this.hudEclipseBadge.textContent = ec.label;
      this.hudEclipseBadge.className = `phase-badge phase-${ec.kind}`;
      this.hudEclipseBar.style.width = `${Math.round(ec.progress * 100)}%`;

      // Marbles
      const totalM = this.engine.marbleQueue.length;
      const doneM = this.engine.marbleQueue.filter((m) => m.delivered).length;
      const activeM = this.engine.activeMarbles.length;
      this.hudMarbleStatus.textContent =
        activeM > 0 ? `${doneM}/${totalM} (${activeM} rolling)` : `${doneM} / ${totalM}`;

      const anyQueued = this.engine.marbleQueue.some((m) => !m.released);
      this.btnReleaseMarble.disabled = !anyQueued || this.engine.state !== 'playing';

      // Sentry status
      const allSleeping = this.engine.sentries.every((s) => s.sleeping);
      if (this.engine.noise >= 100) {
        this.hudSentryStatus.textContent = 'AWAKENED!';
        this.hudSentryStatus.className = 'sentry-badge sentry-danger';
      } else if (this.engine.noise >= 75) {
        this.hudSentryStatus.textContent = 'ALERT!';
        this.hudSentryStatus.className = 'sentry-badge sentry-danger';
      } else if (this.engine.noise >= 35) {
        this.hudSentryStatus.textContent = 'SUSPICIOUS';
        this.hudSentryStatus.className = 'sentry-badge sentry-caution';
      } else if (allSleeping) {
        this.hudSentryStatus.textContent = 'SLEEPING';
        this.hudSentryStatus.className = 'sentry-badge sentry-calm';
      } else {
        this.hudSentryStatus.textContent = 'PATROLLING';
        this.hudSentryStatus.className = 'sentry-badge sentry-calm';
      }

      // Limited adjustments chip
      if (this.engine.adjustmentsLeft !== null) {
        this.hudAttemptsChip.classList.remove('hidden');
        this.hudAttemptsVal.textContent = String(this.engine.adjustmentsLeft);
        this.hudAttemptsVal.style.color =
          this.engine.adjustmentsLeft <= 3 ? '#ff5c77' : '#ffe08a';
      } else {
        this.hudAttemptsChip.classList.add('hidden');
      }
    }

    showWinModal(stats) {
      this.markLevelCompleted(stats.levelId);
      const isFinal = stats.levelId === 8;
      document.getElementById('win-title').textContent = isFinal
        ? 'Final Eclipse Mastered!'
        : `Level ${stats.levelId} Complete!`;
      document.getElementById('win-desc').textContent = isFinal
        ? 'You calibrated every sector of the Eclipse Observatory and guided all marbles home!'
        : `Sector "${this.engine.level.name}" calibrated cleanly.`;

      document.getElementById('win-stats').innerHTML = `
        <div>Clear Time<strong>${stats.elapsed.toFixed(1)}s</strong></div>
        <div>Peak Noise<strong>${stats.peakNoise}%</strong></div>
      `;

      const nextBtn = document.getElementById('btn-next-level');
      if (isFinal) {
        nextBtn.textContent = 'Return to Main Menu';
      } else {
        nextBtn.textContent = `Continue to Level ${stats.levelId + 1} →`;
      }
      this.openModal('win');
    }

    showLoseModal(info) {
      document.getElementById('lose-title').textContent = info.title;
      document.getElementById('lose-reason').textContent = info.reason;
      this.openModal('lose');
    }

    bindEvents() {
      // Main menu buttons
      this.btnPlay.addEventListener('click', () => {
        if (global.EclipseAudio) global.EclipseAudio.ensureContext();
        const targetIdx = Math.min(7, this.progress.unlockedLevel - 1);
        this.startLevel(targetIdx);
      });

      document.getElementById('btn-level-select').addEventListener('click', () => {
        this.renderLevelGrid();
        this.showScreen('levels');
      });

      document.getElementById('btn-levels-back').addEventListener('click', () => {
        this.showScreen('menu');
      });

      document.getElementById('btn-reset-progress').addEventListener('click', () => {
        this.resetProgress();
      });

      document.getElementById('btn-instructions').addEventListener('click', () => {
        this.openModal('instructions');
      });

      document.getElementById('btn-sound-settings').addEventListener('click', () => {
        this.syncSoundUI();
        this.openModal('sound');
      });

      // Modal close buttons
      document.querySelectorAll('.modal-close').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-close');
          if (id) document.getElementById(id).classList.add('hidden');
        });
      });

      // Sound controls
      const optEnabled = document.getElementById('opt-sound-enabled');
      const optVol = document.getElementById('opt-volume');
      const optAmb = document.getElementById('opt-ambient-enabled');
      const syncAudioFromUI = () => {
        const vol = Number(optVol.value) / 100;
        document.getElementById('opt-volume-val').textContent = `${optVol.value}%`;
        global.EclipseAudio.applySettings({
          enabled: optEnabled.checked,
          volume: vol,
          ambient: optAmb.checked,
        });
      };
      optEnabled.addEventListener('change', syncAudioFromUI);
      optVol.addEventListener('input', syncAudioFromUI);
      optAmb.addEventListener('change', syncAudioFromUI);
      document.getElementById('btn-test-sound').addEventListener('click', () => {
        global.EclipseAudio.ensureContext();
        global.EclipseAudio.playCalibrated();
      });

      // HUD buttons
      this.btnReleaseMarble.addEventListener('click', () => {
        this.engine.releaseMarble();
      });
      document.getElementById('btn-help-ingame').addEventListener('click', () => {
        this.openModal('instructions');
      });
      document.getElementById('btn-restart').addEventListener('click', () => {
        this.startLevel(this.currentLevelIndex);
      });
      document.getElementById('btn-pause').addEventListener('click', () => {
        if (this.engine.state === 'playing') this.pauseGame();
        else if (this.engine.state === 'paused') this.resumeGame();
      });
      document.getElementById('btn-tutorial-close').addEventListener('click', () => {
        this.tutorialBanner.classList.add('hidden');
      });

      // Pause modal buttons
      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-pause-restart').addEventListener('click', () => {
        this.startLevel(this.currentLevelIndex);
      });
      document.getElementById('btn-pause-sound').addEventListener('click', () => {
        this.syncSoundUI();
        this.openModal('sound');
      });
      document.getElementById('btn-pause-levels').addEventListener('click', () => {
        this.closeAllModals();
        this.engine.state = 'idle';
        this.renderLevelGrid();
        this.showScreen('levels');
      });
      document.getElementById('btn-pause-menu').addEventListener('click', () => {
        this.closeAllModals();
        this.engine.state = 'idle';
        this.showScreen('menu');
      });

      // Win modal buttons
      document.getElementById('btn-next-level').addEventListener('click', () => {
        if (this.currentLevelIndex < 7) {
          this.startLevel(this.currentLevelIndex + 1);
        } else {
          this.closeAllModals();
          this.engine.state = 'idle';
          this.showScreen('menu');
        }
      });
      document.getElementById('btn-win-replay').addEventListener('click', () => {
        this.startLevel(this.currentLevelIndex);
      });
      document.getElementById('btn-win-levels').addEventListener('click', () => {
        this.closeAllModals();
        this.engine.state = 'idle';
        this.renderLevelGrid();
        this.showScreen('levels');
      });

      // Lose modal buttons
      document.getElementById('btn-retry').addEventListener('click', () => {
        this.startLevel(this.currentLevelIndex);
      });
      document.getElementById('btn-lose-levels').addEventListener('click', () => {
        this.closeAllModals();
        this.engine.state = 'idle';
        this.renderLevelGrid();
        this.showScreen('levels');
      });
      document.getElementById('btn-lose-menu').addEventListener('click', () => {
        this.closeAllModals();
        this.engine.state = 'idle';
        this.showScreen('menu');
      });

      // Canvas mouse/pointer controls
      const canvas = this.engine.canvas;
      canvas.addEventListener('pointerdown', (e) => {
        if (global.EclipseAudio) global.EclipseAudio.ensureContext();
        canvas.setPointerCapture(e.pointerId);
        this.engine.onPointerDown(e.clientX, e.clientY);
      });
      canvas.addEventListener('pointermove', (e) => {
        this.engine.onPointerMove(e.clientX, e.clientY);
      });
      canvas.addEventListener('pointerup', (e) => {
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        this.engine.onPointerUp();
      });
      canvas.addEventListener('pointercancel', () => {
        this.engine.onPointerUp();
      });
      canvas.addEventListener(
        'wheel',
        (e) => {
          if (this.engine.onWheel(e.clientX, e.clientY, e.deltaY)) {
            e.preventDefault();
          }
        },
        { passive: false }
      );

      // Keyboard controls
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') {
          this.engine.keys.shift = true;
        }
        if (e.key === 'Escape') {
          if (!this.modals.instructions.classList.contains('hidden')) {
            this.closeModal('instructions');
            return;
          }
          if (!this.modals.sound.classList.contains('hidden')) {
            this.closeModal('sound');
            return;
          }
          if (this.engine.state === 'playing') {
            this.pauseGame();
          } else if (this.engine.state === 'paused') {
            this.resumeGame();
          }
          return;
        }

        if (!this.screens.game.classList.contains('active')) return;

        if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          this.startLevel(this.currentLevelIndex);
          return;
        }

        if (this.engine.state !== 'playing') return;

        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.engine.keys.left = true;
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.engine.keys.right = true;
        } else if (e.key === ' ') {
          e.preventDefault();
          if (!e.repeat) {
            this.engine.releaseMarble();
          }
        } else if (e.key >= '1' && e.key <= '6') {
          const idx = Number(e.key) - 1;
          if (idx < this.engine.dials.length) {
            this.engine.selectedDial = idx;
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft') this.engine.keys.left = false;
        if (e.key === 'ArrowRight') this.engine.keys.right = false;
        if (e.key === 'Shift') this.engine.keys.shift = false;
      });
    }
  }

  global.EclipseUI = UIController;
})(window);
