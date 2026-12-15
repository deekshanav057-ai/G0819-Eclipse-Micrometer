(function (global) {
  'use strict';

  const WIDTH = 1280;
  const HEIGHT = 760;
  const WALKWAY_Y = 452;
  const CONSOLE_Y = 528;
  const DEG = Math.PI / 180;
  const GRAVITY = 480;
  const MARBLE_RADIUS = 10;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) {
      return { dist: Math.hypot(px - x1, py - y1), t: 0, cx: x1, cy: y1 };
    }
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
  }

  class GameEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks || {};

      this.stars = this.generateStars(150);
      this.level = null;
      this.state = 'idle'; // 'idle' | 'playing' | 'paused' | 'won' | 'lost'

      this.time = 0;
      this.noise = 0;
      this.selectedDial = 0;
      this.selectedEmitter = 0;

      this.dials = [];
      this.bridges = [];
      this.ramps = [];
      this.emitters = [];
      this.receivers = [];
      this.gates = [];
      this.sentries = [];
      this.marbleQueue = [];
      this.activeMarbles = [];
      this.particles = [];

      // Eclipse & shadows
      this.eclipsePhase = 0; // 0..1
      this.shadowZones = [];
      this.dialShutterX = -300;

      // Adjustment burst tracking
      this.adjustmentsLeft = null;
      this.activeBurstDial = -1;
      this.burstIdleTimer = 0;

      // Drag interaction
      this.draggingDial = -1;
      this.dragPrevAngle = 0;
      this.dragCenter = { x: 0, y: 0 };

      // Keyboard held state
      this.keys = { left: false, right: false, shift: false };

      // Stats
      this.peakNoise = 0;
      this.elapsed = 0;
    }

    generateStars(count) {
      const stars = [];
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * WIDTH,
          y: Math.random() * (CONSOLE_Y - 20),
          r: 0.7 + Math.random() * 1.7,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 1 + Math.random() * 2.5,
          alpha: 0.35 + Math.random() * 0.65,
        });
      }
      return stars;
    }

    loadLevel(levelDef) {
      this.level = levelDef;
      this.state = 'playing';
      this.time = 0;
      this.elapsed = 0;
      this.noise = 0;
      this.peakNoise = 0;
      this.selectedDial = 0;
      this.selectedEmitter = 0;
      this.draggingDial = -1;

      this.adjustmentsLeft = levelDef.maxAdjustments;
      this.activeBurstDial = -1;
      this.burstIdleTimer = 0;

      this.ramps = levelDef.ramps.map((r) => ({ ...r }));

      this.bridges = levelDef.bridges.map((b) => ({
        ...b,
        angle: b.startAngle,
        wasCalibrated: false,
        flashTimer: 0,
      }));

      // Compute dial positions evenly across bottom console
      const dialCount = this.bridges.length;
      const spacing = Math.min(200, (WIDTH - 140) / Math.max(1, dialCount));
      const startX = WIDTH / 2 - ((dialCount - 1) * spacing) / 2;
      const dialY = CONSOLE_Y + 114;

      this.dials = this.bridges.map((b, i) => ({
        index: i,
        x: startX + i * spacing,
        y: dialY,
        radius: dialCount >= 5 ? 54 : 62,
        bridge: b,
        shadowBlocked: false,
      }));

      this.emitters = levelDef.emitters.map((e) => ({ ...e, pulse: 0 }));
      this.receivers = levelDef.receivers.map((r) => ({ ...r, count: 0, glow: 0 }));
      this.gates = levelDef.gates.map((g) => ({ ...g, unlocked: false, openAnim: 0 }));
      this.sentries = levelDef.sentries.map((s, idx) => ({
        ...s,
        dir: idx % 2 === 0 ? 1 : -1,
        walkCycle: Math.random() * Math.PI * 2,
        alertRing: 0,
      }));

      this.marbleQueue = levelDef.marbles.map((m) => ({
        ...m,
        released: false,
        delivered: false,
      }));
      this.activeMarbles = [];
      this.particles = [];

      // Start inside a friendly eclipse phase
      this.eclipsePhase = 0.08;
      this.dialShutterX = -260;
      this.updateShadowZones(0);

      // Check initial calibration state (none should start calibrated, but keep consistent)
      this.bridges.forEach((b) => {
        b.wasCalibrated = this.isBridgeCalibrated(b);
      });
    }

    getActiveTarget(bridge) {
      if (
        bridge.altTargetAngle !== undefined &&
        bridge.altUnlockedByReceiver !== undefined &&
        this.receivers[bridge.altUnlockedByReceiver] &&
        this.receivers[bridge.altUnlockedByReceiver].count > 0
      ) {
        return bridge.altTargetAngle;
      }
      return bridge.targetAngle;
    }

    isBridgeCalibrated(bridge) {
      const target = this.getActiveTarget(bridge);
      return Math.abs(bridge.angle - target) <= bridge.tolerance;
    }

    getBridgeEndpoints(bridge) {
      const rad = bridge.angle * DEG;
      return {
        x1: bridge.x1,
        y1: bridge.y1,
        x2: bridge.x1 + Math.cos(rad) * bridge.length,
        y2: bridge.y1 + Math.sin(rad) * bridge.length,
      };
    }

    getNextQueuedMarble(preferredEmitterIdx) {
      if (preferredEmitterIdx !== undefined && preferredEmitterIdx !== null) {
        const match = this.marbleQueue.find(
          (m) => !m.released && m.emitterIndex === preferredEmitterIdx
        );
        if (match) return match;
      }
      return this.marbleQueue.find((m) => !m.released) || null;
    }

    getGlobalEclipseStatus() {
      const ec = this.level.eclipse;
      if (ec.mode === 'global') {
        const p = this.eclipsePhase;
        const safeEnd = ec.safeRatio;
        const penEnd = Math.min(0.95, safeEnd + 0.16);
        // Safe around 0..safeEnd, penumbra transitions before/after
        if (p < safeEnd) {
          return { label: 'UMBRA SAFE', kind: 'safe', mult: ec.safeNoiseMult, progress: p / safeEnd };
        }
        if (p < penEnd || p > 0.92) {
          return {
            label: 'PENUMBRA',
            kind: 'penumbra',
            mult: ec.penumbraNoiseMult,
            progress: (p - safeEnd) / (penEnd - safeEnd),
          };
        }
        return {
          label: 'SOLAR EXPOSED',
          kind: 'exposed',
          mult: ec.exposedNoiseMult,
          progress: (p - penEnd) / (0.92 - penEnd),
        };
      }

      // Moving zones / per_dial_sweep: evaluate status for currently selected dial
      const status = this.getDialEclipseStatus(this.selectedDial);
      return {
        label: status.kind === 'safe' ? 'DIAL IN SHADOW' : status.kind === 'penumbra' ? 'EDGE PENUMBRA' : 'DIAL EXPOSED',
        kind: status.kind,
        mult: status.mult,
        progress: this.eclipsePhase,
      };
    }

    getDialEclipseStatus(dialIndex) {
      const ec = this.level.eclipse;
      if (ec.mode === 'global') {
        return this.getGlobalEclipseStatus();
      }
      const dial = this.dials[dialIndex];
      const bridge = this.bridges[dialIndex];
      if (!dial || !bridge) {
        return { kind: 'exposed', mult: ec.exposedNoiseMult };
      }
      const probeX = ec.mode === 'per_dial_sweep' ? dial.x : (bridge.x1 + bridge.length * 0.5);

      let minNormDist = 999;
      for (const z of this.shadowZones) {
        const half = z.width * 0.5;
        const dist = Math.abs(probeX - z.x) / half;
        if (dist < minNormDist) minNormDist = dist;
      }
      if (minNormDist <= 0.78) {
        return { kind: 'safe', mult: ec.safeNoiseMult };
      }
      if (minNormDist <= 1.12) {
        return { kind: 'penumbra', mult: ec.penumbraNoiseMult };
      }
      return { kind: 'exposed', mult: ec.exposedNoiseMult };
    }

    updateShadowZones(dt) {
      const ec = this.level.eclipse;
      this.eclipsePhase = (this.eclipsePhase + dt / ec.period) % 1;

      if (ec.mode === 'moving_zones') {
        const count = ec.zoneCount || 2;
        const span = WIDTH + ec.zoneWidth;
        this.shadowZones = [];
        for (let i = 0; i < count; i++) {
          const offset = ((this.time * ec.speed + (i * span) / count) % span) - ec.zoneWidth * 0.5;
          this.shadowZones.push({ x: offset, width: ec.zoneWidth });
        }
      } else if (ec.mode === 'per_dial_sweep') {
        const span = WIDTH + ec.beamWidth;
        const x = ((this.time * (span / ec.period)) % span) - ec.beamWidth * 0.5;
        this.shadowZones = [{ x, width: ec.beamWidth }];
      } else {
        this.shadowZones = [];
      }

      if (this.level.dialShadowBlock) {
        const w = this.level.dialShadowWidth || 200;
        const span = WIDTH + w + 120;
        this.dialShutterX = ((this.time * (this.level.dialShadowSpeed || 165)) % span) - w * 0.5 - 60;
        this.dials.forEach((d) => {
          d.shadowBlocked = Math.abs(d.x - this.dialShutterX) < w * 0.52;
        });
      } else {
        this.dials.forEach((d) => {
          d.shadowBlocked = false;
        });
      }
    }

    commitAdjustmentBurst() {
      if (this.activeBurstDial !== -1) {
        if (this.adjustmentsLeft !== null && this.adjustmentsLeft > 0) {
          this.adjustmentsLeft -= 1;
        }
        this.activeBurstDial = -1;
        this.burstIdleTimer = 0;
      }
    }

    rotateDial(dialIndex, deltaDeg) {
      if (this.state !== 'playing') return;
      const dial = this.dials[dialIndex];
      const bridge = this.bridges[dialIndex];
      if (!dial || !bridge) return;
      if (dial.shadowBlocked) return;
      if (this.adjustmentsLeft !== null && this.adjustmentsLeft <= 0 && this.activeBurstDial !== dialIndex) {
        return;
      }

      if (this.activeBurstDial !== -1 && this.activeBurstDial !== dialIndex) {
        this.commitAdjustmentBurst();
        if (this.adjustmentsLeft !== null && this.adjustmentsLeft <= 0) return;
      }

      if (this.activeBurstDial === -1) {
        if (this.adjustmentsLeft !== null && this.adjustmentsLeft <= 0) return;
        this.activeBurstDial = dialIndex;
      }
      this.burstIdleTimer = 0;

      const prevAngle = bridge.angle;
      bridge.angle = clamp(bridge.angle + deltaDeg, bridge.minAngle, bridge.maxAngle);
      const actualDelta = Math.abs(bridge.angle - prevAngle);
      if (actualDelta < 0.0001) return;

      // Noise calculation
      const dialEclipse = this.getDialEclipseStatus(dialIndex);
      const avgSens =
        this.sentries.reduce((acc, s) => acc + s.sensitivity, 0) / Math.max(1, this.sentries.length);
      const addedNoise = actualDelta * 0.95 * avgSens * dialEclipse.mult;
      this.noise = clamp(this.noise + addedNoise, 0, 100);
      if (this.noise > this.peakNoise) this.peakNoise = this.noise;

      if (global.EclipseAudio) {
        global.EclipseAudio.playDialTick(dialEclipse.mult);
      }

      // Check calibration transition
      const nowCalibrated = this.isBridgeCalibrated(bridge);
      if (nowCalibrated && !bridge.wasCalibrated) {
        bridge.flashTimer = 0.7;
        const ep = this.getBridgeEndpoints(bridge);
        this.spawnBurst(ep.x2, ep.y2, '#3dd6a3', 18);
        if (global.EclipseAudio) {
          global.EclipseAudio.playCalibrated();
        }
      }
      bridge.wasCalibrated = nowCalibrated;

      // Wake check
      if (this.noise >= 100) {
        this.triggerLose('Sentry Awakened!', 'Calibration noise reached 100% and alerted the observatory sentries.');
      }
    }

    releaseMarble(explicitEmitterIdx) {
      if (this.state !== 'playing') return;

      // Commit any open adjustment maneuver cleanly when releasing
      this.commitAdjustmentBurst();

      let next = null;
      if (explicitEmitterIdx !== undefined && explicitEmitterIdx !== null) {
        next = this.getNextQueuedMarble(explicitEmitterIdx);
      } else {
        // Prefer next in sequence or selected emitter if it has one
        if (this.level.enforceOrder) {
          // If user clicked a specific emitter, allow them to make an ordering mistake if they picked a non-first emitter!
          const fromSelected = this.getNextQueuedMarble(this.selectedEmitter);
          next = fromSelected || this.getNextQueuedMarble();
        } else {
          next = this.getNextQueuedMarble(this.selectedEmitter) || this.getNextQueuedMarble();
        }
      }

      if (!next) return;

      // Check strict order in enforceOrder levels:
      // Any earlier marble in the queue must already be delivered, OR this marble's gate dependency is checked physically at the gate.
      // Let's also advance selectedEmitter automatically to the next queued marble's emitter after release for convenience.
      next.released = true;
      const emitter = this.emitters[next.emitterIndex];
      emitter.pulse = 1;

      this.activeMarbles.push({
        id: next.id,
        label: next.label,
        color: next.color,
        receiverIndex: next.receiverIndex,
        x: emitter.x,
        y: emitter.y,
        vx: emitter.vx0 || 60,
        vy: 0,
        stallTimer: 0,
        trail: [],
      });

      const upcoming = this.getNextQueuedMarble();
      if (upcoming) {
        this.selectedEmitter = upcoming.emitterIndex;
      }

      this.spawnBurst(emitter.x, emitter.y, next.color, 12);
      if (global.EclipseAudio) {
        global.EclipseAudio.playMarbleRelease();
      }
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 140;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          life: 0.4 + Math.random() * 0.45,
          maxLife: 0.85,
          r: 2 + Math.random() * 3,
          color,
        });
      }
    }

    triggerWin() {
      if (this.state !== 'playing') return;
      this.state = 'won';
      this.keys.left = false;
      this.keys.right = false;
      this.draggingDial = -1;
      if (global.EclipseAudio) {
        global.EclipseAudio.playLevelWin();
      }
      if (this.callbacks.onWin) {
        this.callbacks.onWin({
          levelId: this.level.id,
          elapsed: this.elapsed,
          peakNoise: Math.round(this.peakNoise),
          adjustmentsLeft: this.adjustmentsLeft,
        });
      }
    }

    triggerLose(title, reason) {
      if (this.state !== 'playing') return;
      this.state = 'lost';
      this.keys.left = false;
      this.keys.right = false;
      this.draggingDial = -1;
      if (title.includes('Sentry')) {
        if (global.EclipseAudio) global.EclipseAudio.playSentryWake();
      } else {
        if (global.EclipseAudio) global.EclipseAudio.playMarbleFall();
      }
      if (this.callbacks.onLose) {
        this.callbacks.onLose({ title, reason });
      }
    }

    update(dt) {
      if (this.state !== 'playing' || !this.level) return;

      this.time += dt;
      this.elapsed += dt;

      // Update eclipse & shadows
      this.updateShadowZones(dt);

      // Keyboard dial rotation
      if (this.keys.left || this.keys.right) {
        const speed = this.keys.shift ? 12 : 38; // deg/sec
        const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
        if (dir !== 0) {
          this.rotateDial(this.selectedDial, dir * speed * dt);
        }
      }

      // Adjustment burst idle commit
      if (this.activeBurstDial !== -1 && this.draggingDial === -1 && !this.keys.left && !this.keys.right) {
        this.burstIdleTimer += dt;
        if (this.burstIdleTimer >= 0.55) {
          this.commitAdjustmentBurst();
        }
      }

      // Noise decay when idle
      const isRotating = this.draggingDial !== -1 || this.keys.left || this.keys.right;
      if (!isRotating && this.noise > 0) {
        this.noise = Math.max(0, this.noise - this.level.noiseDecay * dt);
      }

      // Update sentries
      for (const s of this.sentries) {
        if (!s.sleeping) {
          const mult = this.noise > 75 ? 1.35 : this.noise > 40 ? 1.12 : 1.0;
          s.x += s.dir * s.speed * mult * dt;
          if (s.x >= s.maxX) {
            s.x = s.maxX;
            s.dir = -1;
          } else if (s.x <= s.minX) {
            s.x = s.minX;
            s.dir = 1;
          }
          s.walkCycle += dt * (s.speed * 0.06);
        }
        if (this.noise > 30) {
          s.alertRing = (s.alertRing + dt * (1.2 + this.noise * 0.02)) % 1;
        }
      }

      // Update bridge & emitter visual timers
      for (const b of this.bridges) {
        if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);
      }
      for (const e of this.emitters) {
        if (e.pulse > 0) e.pulse = Math.max(0, e.pulse - dt * 2.5);
      }
      for (const r of this.receivers) {
        if (r.glow > 0) r.glow = Math.max(0, r.glow - dt * 1.5);
      }
      for (const g of this.gates) {
        if (g.unlocked && g.openAnim < 1) {
          g.openAnim = Math.min(1, g.openAnim + dt * 3);
        }
      }

      // Physics step for marbles (sub-stepped for accuracy)
      const subSteps = 3;
      const subDt = dt / subSteps;
      for (let step = 0; step < subSteps; step++) {
        this.stepMarbles(subDt);
        if (this.state !== 'playing') break;
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }

      // Check win condition: all marbles delivered
      if (this.state === 'playing' && this.marbleQueue.every((m) => m.delivered)) {
        this.triggerWin();
      }
    }

    stepMarbles(dt) {
      // Collect active solid segments (ramps + bridges)
      const segments = [];
      for (const r of this.ramps) {
        segments.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, isBridge: false, calibrated: true });
      }
      for (const b of this.bridges) {
        const ep = this.getBridgeEndpoints(b);
        const calibrated = this.isBridgeCalibrated(b);
        let segX2 = ep.x2;
        let segY2 = ep.y2;
        if (calibrated) {
          const targetRad = this.getActiveTarget(b) * DEG;
          segX2 = b.x1 + Math.cos(targetRad) * b.length;
          segY2 = b.y1 + Math.sin(targetRad) * b.length;
        }
        segments.push({
          x1: ep.x1,
          y1: ep.y1,
          x2: segX2,
          y2: segY2,
          isBridge: true,
          bridge: b,
          calibrated,
        });
      }

      for (let i = this.activeMarbles.length - 1; i >= 0; i--) {
        const m = this.activeMarbles[i];

        // Trail recording
        if (Math.random() < 0.45) {
          m.trail.push({ x: m.x, y: m.y, alpha: 0.7 });
          if (m.trail.length > 14) m.trail.shift();
        }
        for (const tr of m.trail) tr.alpha *= 0.92;

        // Gravity
        m.vy += GRAVITY * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        let supported = false;
        let onUncalibratedBridge = false;

        for (const seg of segments) {
          const hit = pointToSegmentDist(m.x, m.y, seg.x1, seg.y1, seg.x2, seg.y2);
          if (hit.dist <= MARBLE_RADIUS + 3.5) {
            // Normal pointing upward from segment (assuming x2 > x1)
            const dx = seg.x2 - seg.x1;
            const dy = seg.y2 - seg.y1;
            const len = Math.hypot(dx, dy) || 1;
            const tx = dx / len;
            const ty = dy / len;
            let nx = -ty;
            let ny = tx;
            if (ny > 0) {
              nx = -nx;
              ny = -ny;
            }

            // Push marble out along normal
            const overlap = MARBLE_RADIUS + 2 - hit.dist;
            if (overlap > 0) {
              m.x += nx * overlap;
              m.y += ny * overlap;
            }

            // Remove inward velocity along normal
            const vn = m.vx * nx + m.vy * ny;
            if (vn < 0) {
              m.vx -= vn * nx;
              m.vy -= vn * ny;
            }

            // Gentle rolling friction and minimum forward roll momentum on ramps
            const vt = m.vx * tx + m.vy * ty;
            const targetMin = seg.isBridge && !seg.calibrated ? 0 : 72;
            let newVt = vt * (1 - 0.12 * dt);
            if (newVt < targetMin && ty >= -0.02) {
              newVt = Math.min(targetMin, newVt + 120 * dt);
            }
            m.vx = newVt * tx;
            m.vy = newVt * ty;

            supported = true;
            if (seg.isBridge && !seg.calibrated) {
              onUncalibratedBridge = true;
              // If marble reaches the far tip of an uncalibrated bridge, drop it cleanly!
              if (hit.t >= 0.93) {
                this.spawnBurst(m.x, m.y, '#ff5c77', 16);
                this.triggerLose(
                  'Bridge Misaligned!',
                  `Marble ${m.label} reached an uncalibrated bridge (${seg.bridge.label}) and fell into the chasm.`
                );
                return;
              }
            }
          }
        }

        // Prevent upward-tilted uncalibrated bridge from stalling a marble forever
        if (onUncalibratedBridge && Math.hypot(m.vx, m.vy) < 28) {
          m.stallTimer += dt;
          if (m.stallTimer > 0.55) {
            this.spawnBurst(m.x, m.y, '#ff5c77', 16);
            this.triggerLose(
              'Bridge Misaligned!',
              `Marble ${m.label} stalled on an uncalibrated bridge tilt and dropped into the abyss.`
            );
            return;
          }
        } else {
          m.stallTimer = 0;
        }

        // Check locked relay gates
        for (const g of this.gates) {
          if (!g.unlocked) {
            if (
              Math.abs(m.x - g.x) <= MARBLE_RADIUS + 5 &&
              m.y >= g.yTop &&
              m.y <= g.yBot
            ) {
              this.spawnBurst(m.x, m.y, '#ff5c77', 18);
              this.triggerLose(
                'Relay Gate Locked!',
                `Marble ${m.label} struck ${g.label} out of sequence. Release marbles in strict order!`
              );
              return;
            }
          }
        }

        // Check receiver arrival
        for (let rIdx = 0; rIdx < this.receivers.length; rIdx++) {
          const rec = this.receivers[rIdx];
          if (Math.hypot(m.x - rec.x, m.y - rec.y) <= 24) {
            const qItem = this.marbleQueue.find((q) => q.id === m.id);
            if (qItem) qItem.delivered = true;
            rec.count += 1;
            rec.glow = 1;

            // Unlock any gates linked to this receiver
            for (const g of this.gates) {
              if (g.unlockedByReceiver === rIdx && !g.unlocked) {
                g.unlocked = true;
                this.spawnBurst(g.x, (g.yTop + g.yBot) * 0.5, '#3dd6a3', 18);
              }
            }

            // Re-evaluate dual-target bridges (e.g. Level 8 Span III)
            for (const b of this.bridges) {
              b.wasCalibrated = this.isBridgeCalibrated(b);
            }

            this.spawnBurst(rec.x, rec.y, rec.color, 26);
            if (global.EclipseAudio) global.EclipseAudio.playMarbleGoal();
            this.activeMarbles.splice(i, 1);
            break;
          }
        }

        // Check chasm fall
        if (this.activeMarbles[i] && m.y > WALKWAY_Y - 8) {
          this.spawnBurst(m.x, m.y, '#ff5c77', 18);
          this.triggerLose(
            'Marble Fell!',
            `Marble ${m.label} fell below the observatory tracks. Check bridge calibration before releasing.`
          );
          return;
        }
      }
    }

    // --- INPUT HELPERS ---
    canvasPoint(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * WIDTH,
        y: ((clientY - rect.top) / rect.height) * HEIGHT,
      };
    }

    onPointerDown(clientX, clientY) {
      if (this.state !== 'playing') return;
      const pt = this.canvasPoint(clientX, clientY);

      // Check dials
      for (const d of this.dials) {
        if (Math.hypot(pt.x - d.x, pt.y - d.y) <= d.radius + 16) {
          this.selectedDial = d.index;
          if (!d.shadowBlocked) {
            this.draggingDial = d.index;
            this.dragCenter = { x: d.x, y: d.y };
            this.dragPrevAngle = Math.atan2(pt.y - d.y, pt.x - d.x);
          }
          return;
        }
      }

      // Check emitters (click to select or release if already selected)
      for (let i = 0; i < this.emitters.length; i++) {
        const e = this.emitters[i];
        if (Math.hypot(pt.x - e.x, pt.y - e.y) <= 26) {
          this.selectedEmitter = i;
          return;
        }
      }
    }

    onPointerMove(clientX, clientY) {
      if (this.state !== 'playing' || this.draggingDial === -1) return;
      const pt = this.canvasPoint(clientX, clientY);
      const dist = Math.hypot(pt.x - this.dragCenter.x, pt.y - this.dragCenter.y);
      if (dist < 10) return;

      const curAngle = Math.atan2(pt.y - this.dragCenter.y, pt.x - this.dragCenter.x);
      let diff = curAngle - this.dragPrevAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.dragPrevAngle = curAngle;

      // Map 1 rad dial drag to ~12 degrees of bridge tilt for smooth precision
      const deltaDeg = (diff * 180) / Math.PI * 0.22;
      this.rotateDial(this.draggingDial, deltaDeg);
    }

    onPointerUp() {
      this.draggingDial = -1;
    }

    onWheel(clientX, clientY, deltaY) {
      if (this.state !== 'playing') return;
      const pt = this.canvasPoint(clientX, clientY);
      for (const d of this.dials) {
        if (Math.hypot(pt.x - d.x, pt.y - d.y) <= d.radius + 20) {
          this.selectedDial = d.index;
          const step = deltaY > 0 ? 1.2 : -1.2;
          this.rotateDial(d.index, step);
          return true;
        }
      }
      return false;
    }

    // --- RENDERING ---
    render() {
      const ctx = this.ctx;
      if (!ctx) return;

      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      if (!this.level) return;

      this.drawSkyAndDome(ctx);
      this.drawEclipseAndShadows(ctx);
      this.drawTracksAndBridges(ctx);
      this.drawGatesEmittersReceivers(ctx);
      this.drawMarbles(ctx);
      this.drawWalkwayAndSentries(ctx);
      this.drawParticles(ctx);
      this.drawMicrometerConsole(ctx);
    }

    drawSkyAndDome(ctx) {
      const th = this.level.theme;
      const grad = ctx.createLinearGradient(0, 0, 0, CONSOLE_Y);
      grad.addColorStop(0, th.skyTop);
      grad.addColorStop(0.65, th.skyMid);
      grad.addColorStop(1, '#080b18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);

      // Nebula glow
      const neb = ctx.createRadialGradient(WIDTH * 0.5, 160, 40, WIDTH * 0.5, 220, 620);
      neb.addColorStop(0, th.nebula);
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);

      // Twinkling stars
      for (const st of this.stars) {
        const tw = 0.55 + 0.45 * Math.sin(this.time * st.twinkleSpeed + st.twinklePhase);
        ctx.fillStyle = `rgba(240, 245, 255, ${(st.alpha * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Observatory Dome Arch & Ribs
      ctx.save();
      ctx.strokeStyle = th.domeStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(WIDTH * 0.5, 480, 610, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();

      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.arc(WIDTH * 0.5, 480, 560, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();

      // Side observatory balcony pillars
      ctx.fillStyle = 'rgba(14, 18, 38, 0.85)';
      ctx.fillRect(0, 90, 58, CONSOLE_Y - 90);
      ctx.fillRect(WIDTH - 58, 90, 58, CONSOLE_Y - 90);
      ctx.strokeStyle = th.domeStroke;
      ctx.beginPath();
      ctx.moveTo(58, 90);
      ctx.lineTo(58, CONSOLE_Y);
      ctx.moveTo(WIDTH - 58, 90);
      ctx.lineTo(WIDTH - 58, CONSOLE_Y);
      ctx.stroke();
      ctx.restore();
    }

    drawEclipseAndShadows(ctx) {
      const ec = this.level.eclipse;
      const cx = WIDTH * 0.5;
      const cy = 64;

      if (ec.mode === 'global') {
        const status = this.getGlobalEclipseStatus();
        // Moon offset moves across sun disk based on eclipsePhase
        const moonOffset = Math.sin(this.eclipsePhase * Math.PI * 2) * 58;
        const sunR = 32;

        // Ambient observatory lighting tint
        if (status.kind === 'safe') {
          ctx.fillStyle = 'rgba(6, 10, 28, 0.36)';
          ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);
        } else if (status.kind === 'exposed') {
          const sunWash = ctx.createRadialGradient(cx, cy, 20, cx, cy, 620);
          sunWash.addColorStop(0, 'rgba(255, 196, 84, 0.16)');
          sunWash.addColorStop(1, 'rgba(255, 180, 70, 0)');
          ctx.fillStyle = sunWash;
          ctx.fillRect(0, 0, WIDTH, CONSOLE_Y);
        }

        // Sun corona
        const corona = ctx.createRadialGradient(cx, cy, sunR * 0.6, cx, cy, sunR * 2.5);
        corona.addColorStop(0, status.kind === 'safe' ? 'rgba(245, 184, 65, 0.85)' : 'rgba(255, 224, 125, 0.95)');
        corona.addColorStop(0.5, 'rgba(245, 140, 45, 0.28)');
        corona.addColorStop(1, 'rgba(245, 140, 45, 0)');
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(cx, cy, sunR * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Sun disk
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
        ctx.fill();

        // Moon occluder
        const moonX = cx + (status.kind === 'safe' ? moonOffset * 0.25 : moonOffset);
        ctx.fillStyle = '#090b18';
        ctx.beginPath();
        ctx.arc(moonX, cy, sunR - 1, 0, Math.PI * 2);
        ctx.fill();

        // Status tag below eclipse
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle =
          status.kind === 'safe' ? '#3dd6a3' : status.kind === 'penumbra' ? '#ffd166' : '#ff7b8f';
        ctx.fillText(
          `${status.label}  (${status.mult.toFixed(2)}x NOISE)`,
          cx,
          cy + sunR + 18
        );
      } else {
        // Moving shadow zones / per_dial_sweep
        // Draw smaller eclipse sun in sky
        ctx.fillStyle = 'rgba(255, 209, 102, 0.75)';
        ctx.beginPath();
        ctx.arc(cx, 54, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090b18';
        ctx.beginPath();
        ctx.arc(cx + Math.sin(this.time * 0.8) * 14, 54, 20, 0, Math.PI * 2);
        ctx.fill();

        // Draw sweeping umbra/penumbra shadow beams across arena & console
        for (const z of this.shadowZones) {
          const left = z.x - z.width * 0.5;
          const beamGrad = ctx.createLinearGradient(left, 0, left + z.width, 0);
          beamGrad.addColorStop(0, 'rgba(10, 20, 45, 0)');
          beamGrad.addColorStop(0.2, 'rgba(12, 32, 58, 0.55)');
          beamGrad.addColorStop(0.5, 'rgba(61, 214, 163, 0.16)');
          beamGrad.addColorStop(0.8, 'rgba(12, 32, 58, 0.55)');
          beamGrad.addColorStop(1, 'rgba(10, 20, 45, 0)');
          ctx.fillStyle = beamGrad;
          ctx.fillRect(left, 80, z.width, HEIGHT - 80);

          // Subtle safe beam border markers
          ctx.strokeStyle = 'rgba(61, 214, 163, 0.28)';
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(z.x - z.width * 0.38, 90);
          ctx.lineTo(z.x - z.width * 0.38, HEIGHT - 12);
          ctx.moveTo(z.x + z.width * 0.38, 90);
          ctx.lineTo(z.x + z.width * 0.38, HEIGHT - 12);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    drawTracksAndBridges(ctx) {
      // Static ramps
      for (const r of this.ramps) {
        // Support struts
        ctx.strokeStyle = 'rgba(130, 145, 195, 0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(r.x1 + 16, r.y1 + 6);
        ctx.lineTo(r.x1 + 16, WALKWAY_Y);
        ctx.moveTo(r.x2 - 16, r.y2 + 6);
        ctx.lineTo(r.x2 - 16, WALKWAY_Y);
        ctx.stroke();

        // Main metallic ramp body
        ctx.strokeStyle = '#1e2749';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1 + 3);
        ctx.lineTo(r.x2, r.y2 + 3);
        ctx.stroke();

        // Top brass rail
        ctx.strokeStyle = '#9aa8d6';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }

      // Adjustable bridges
      for (let idx = 0; idx < this.bridges.length; idx++) {
        const b = this.bridges[idx];
        const target = this.getActiveTarget(b);
        const isCal = this.isBridgeCalibrated(b);
        const isSelected = this.selectedDial === idx;

        // Target ghost guide
        const targetRad = target * DEG;
        const tx2 = b.x1 + Math.cos(targetRad) * b.length;
        const ty2 = b.y1 + Math.sin(targetRad) * b.length;

        ctx.save();
        ctx.strokeStyle = isCal ? 'rgba(61, 214, 163, 0.35)' : 'rgba(245, 184, 65, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(tx2, ty2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Receiving socket ring at target endpoint
        ctx.beginPath();
        ctx.arc(tx2, ty2, 9, 0, Math.PI * 2);
        ctx.strokeStyle = isCal ? '#3dd6a3' : 'rgba(245, 184, 65, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        if (isCal) {
          ctx.fillStyle = 'rgba(61, 214, 163, 0.25)';
          ctx.fill();
        }

        // Actual bridge beam (snaps cleanly into target socket when calibrated)
        const ep = this.getBridgeEndpoints(b);
        const drawX2 = isCal ? tx2 : ep.x2;
        const drawY2 = isCal ? ty2 : ep.y2;
        if (b.flashTimer > 0) {
          ctx.shadowColor = '#3dd6a3';
          ctx.shadowBlur = 16;
        } else if (isSelected) {
          ctx.shadowColor = '#f5b841';
          ctx.shadowBlur = 10;
        }

        // Bridge truss underside
        ctx.strokeStyle = isCal ? '#1c4d45' : '#3a2232';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ep.x1, ep.y1 + 3);
        ctx.lineTo(drawX2, drawY2 + 3);
        ctx.stroke();

        // Bridge rail
        ctx.strokeStyle = isCal ? '#3dd6a3' : isSelected ? '#ffd166' : '#ff7b8f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ep.x1, ep.y1);
        ctx.lineTo(drawX2, drawY2);
        ctx.stroke();

        // Pivot joint
        ctx.fillStyle = '#f5b841';
        ctx.beginPath();
        ctx.arc(ep.x1, ep.y1, 6, 0, Math.PI * 2);
        ctx.fill();

        // Tip latch pin
        ctx.fillStyle = isCal ? '#3dd6a3' : '#ff5c77';
        ctx.beginPath();
        ctx.arc(drawX2, drawY2, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Bridge label
        ctx.shadowBlur = 0;
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isCal ? '#3dd6a3' : '#ffd166';
        const mx = (ep.x1 + drawX2) * 0.5;
        const my = (ep.y1 + drawY2) * 0.5 - 12;
        const tag = b.altTargetAngle !== undefined && this.receivers[b.altUnlockedByReceiver]?.count > 0
          ? `[${idx + 1}] ${b.label} (T2)`
          : `[${idx + 1}] ${b.label}`;
        ctx.fillText(tag, mx, my);

        ctx.restore();
      }
    }

    drawGatesEmittersReceivers(ctx) {
      // Relay gates
      for (const g of this.gates) {
        const yMid = (g.yTop + g.yBot) * 0.5;
        ctx.save();
        if (!g.unlocked) {
          ctx.strokeStyle = '#ff5c77';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(g.x, g.yTop);
          ctx.lineTo(g.x, g.yBot);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 92, 119, 0.2)';
          ctx.fillRect(g.x - 6, g.yTop, 12, g.yBot - g.yTop);

          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ff8fa3';
          ctx.fillText(g.label, g.x, g.yTop - 6);
        } else {
          ctx.strokeStyle = 'rgba(61, 214, 163, 0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(g.x, g.yTop);
          ctx.lineTo(g.x, g.yBot);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#3dd6a3';
          ctx.fillText('OPEN', g.x, yMid - 12);
        }
        ctx.restore();
      }

      // Emitters
      for (let i = 0; i < this.emitters.length; i++) {
        const e = this.emitters[i];
        const queuedForEmitter = this.marbleQueue.filter((m) => !m.released && m.emitterIndex === i);
        const isSel = this.selectedEmitter === i;

        ctx.save();
        if (isSel && queuedForEmitter.length > 0) {
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 19 + Math.sin(this.time * 5) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = '#182040';
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(
          queuedForEmitter.length > 0 ? `${e.id} (${queuedForEmitter.length})` : `${e.id} (0)`,
          e.x,
          e.y - 22
        );
        ctx.restore();
      }

      // Receivers
      for (const rec of this.receivers) {
        ctx.save();
        if (rec.glow > 0) {
          ctx.shadowColor = rec.color;
          ctx.shadowBlur = 22;
        }
        ctx.fillStyle = 'rgba(15, 22, 48, 0.9)';
        ctx.strokeStyle = rec.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rec.x, rec.y, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner receptacle glow
        ctx.fillStyle = rec.count > 0 ? rec.color : 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(rec.x, rec.y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = rec.color;
        ctx.fillText(`DEST ${rec.label}`, rec.x, rec.y - 24);
        ctx.restore();
      }
    }

    drawMarbles(ctx) {
      for (const m of this.activeMarbles) {
        // Trail
        for (let i = 0; i < m.trail.length; i++) {
          const tr = m.trail[i];
          const frac = (i + 1) / m.trail.length;
          ctx.fillStyle = m.color;
          ctx.globalAlpha = tr.alpha * 0.35;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, MARBLE_RADIUS * frac * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Marble sphere
        ctx.save();
        ctx.shadowColor = m.color;
        ctx.shadowBlur = 12;
        const grad = ctx.createRadialGradient(
          m.x - 3,
          m.y - 3,
          1.5,
          m.x,
          m.y,
          MARBLE_RADIUS
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, m.color);
        grad.addColorStop(1, '#1a1a2e');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, MARBLE_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawWalkwayAndSentries(ctx) {
      // Central observatory balcony walkway
      const grad = ctx.createLinearGradient(0, WALKWAY_Y, 0, CONSOLE_Y);
      grad.addColorStop(0, '#1a203e');
      grad.addColorStop(1, '#0c1024');
      ctx.fillStyle = grad;
      ctx.fillRect(58, WALKWAY_Y, WIDTH - 116, CONSOLE_Y - WALKWAY_Y);

      ctx.strokeStyle = 'rgba(245, 184, 65, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(58, WALKWAY_Y);
      ctx.lineTo(WIDTH - 58, WALKWAY_Y);
      ctx.stroke();

      // Balcony railings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      for (let x = 90; x < WIDTH - 80; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, WALKWAY_Y);
        ctx.lineTo(x, WALKWAY_Y + 26);
        ctx.stroke();
      }

      // Sentries
      for (const s of this.sentries) {
        const sy = WALKWAY_Y - 2;
        const bob = s.sleeping ? 0 : Math.abs(Math.sin(s.walkCycle)) * 2.5;

        ctx.save();
        // Sound awareness rings when noise > 30
        if (this.noise > 30) {
          const r = 18 + s.alertRing * (22 + this.noise * 0.4);
          ctx.strokeStyle =
            this.noise > 75
              ? `rgba(255, 92, 119, ${(1 - s.alertRing) * 0.85})`
              : `rgba(245, 184, 65, ${(1 - s.alertRing) * 0.65})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.x, sy - 22, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Automaton legs
        ctx.strokeStyle = '#7382b8';
        ctx.lineWidth = 3;
        const stride = s.sleeping ? 0 : Math.sin(s.walkCycle) * 5;
        ctx.beginPath();
        ctx.moveTo(s.x - 5, sy - 14);
        ctx.lineTo(s.x - 6 - stride, sy);
        ctx.moveTo(s.x + 5, sy - 14);
        ctx.lineTo(s.x + 6 + stride, sy);
        ctx.stroke();

        // Body
        ctx.fillStyle = '#20294f';
        ctx.strokeStyle = this.noise > 75 ? '#ff5c77' : this.noise > 40 ? '#ffd166' : '#6e7eb8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(s.x - 11, sy - 34 - bob, 22, 22, 6);
        ctx.fill();
        ctx.stroke();

        // Acoustic visor / eye
        const eyeX = s.sleeping ? s.x : s.x + s.dir * 4;
        ctx.fillStyle = s.sleeping
          ? '#4a5580'
          : this.noise > 75
            ? '#ff5c77'
            : this.noise > 40
              ? '#ffd166'
              : '#58c4ff';
        ctx.beginPath();
        ctx.arc(eyeX, sy - 24 - bob, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Acoustic antenna
        ctx.strokeStyle = '#9aa8d6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(s.x, sy - 34 - bob);
        ctx.lineTo(s.x, sy - 43 - bob);
        ctx.stroke();

        if (s.sleeping) {
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.fillStyle = '#7b89bd';
          ctx.textAlign = 'center';
          const floatY = (this.time * 12) % 12;
          ctx.fillText('z z', s.x + 16, sy - 36 - floatY);
        }
        ctx.restore();
      }
    }

    drawParticles(ctx) {
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    drawMicrometerConsole(ctx) {
      // Brass & obsidian control deck background
      const deckGrad = ctx.createLinearGradient(0, CONSOLE_Y, 0, HEIGHT);
      deckGrad.addColorStop(0, '#10152e');
      deckGrad.addColorStop(1, '#070a17');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(0, CONSOLE_Y, WIDTH, HEIGHT - CONSOLE_Y);

      ctx.strokeStyle = 'rgba(245, 184, 65, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, CONSOLE_Y);
      ctx.lineTo(WIDTH, CONSOLE_Y);
      ctx.stroke();

      // Re-draw shadow zone tint subtly on dial deck for per_dial_sweep / moving_zones
      if (this.level.eclipse.mode !== 'global') {
        for (const z of this.shadowZones) {
          ctx.fillStyle = 'rgba(61, 214, 163, 0.08)';
          ctx.fillRect(z.x - z.width * 0.42, CONSOLE_Y, z.width * 0.84, HEIGHT - CONSOLE_Y);
        }
      }

      // Draw each micrometer dial
      for (const d of this.dials) {
        const b = d.bridge;
        const target = this.getActiveTarget(b);
        const isCal = this.isBridgeCalibrated(b);
        const isSel = this.selectedDial === d.index;
        const dialEclipse = this.getDialEclipseStatus(d.index);
        const r = d.radius;

        ctx.save();

        // Selection ring
        if (isSel) {
          ctx.strokeStyle = 'rgba(245, 184, 65, 0.75)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(d.x, d.y, r + 11, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Outer micrometer bezel
        ctx.fillStyle = '#0d132b';
        ctx.strokeStyle = isCal ? '#3dd6a3' : isSel ? '#f5b841' : '#4a578a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Degree tick marks around bezel
        for (let deg = 0; deg < 360; deg += 15) {
          const rad = (deg - 90) * DEG;
          const inner = deg % 45 === 0 ? r - 11 : r - 6;
          ctx.strokeStyle = deg % 45 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(d.x + Math.cos(rad) * inner, d.y + Math.sin(rad) * inner);
          ctx.lineTo(d.x + Math.cos(rad) * (r - 2), d.y + Math.sin(rad) * (r - 2));
          ctx.stroke();
        }

        // Target zone arc mapped onto dial visual ring (-90 deg = 0 bridge angle, 6x visual amplification)
        const mapAngle = (ang) => (-90 + ang * 4.5) * DEG;
        const tolStart = mapAngle(target - b.tolerance);
        const tolEnd = mapAngle(target + b.tolerance);
        ctx.strokeStyle = isCal ? '#3dd6a3' : 'rgba(245, 184, 65, 0.78)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r - 15, tolStart, tolEnd);
        ctx.stroke();

        // Alt target marker if dual-target (Level 8)
        if (b.altTargetAngle !== undefined) {
          const altRad = mapAngle(b.altTargetAngle);
          ctx.fillStyle = '#ff5c77';
          ctx.beginPath();
          ctx.arc(
            d.x + Math.cos(altRad) * (r - 15),
            d.y + Math.sin(altRad) * (r - 15),
            4,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // Inner brass knob
        const knobGrad = ctx.createRadialGradient(d.x - 6, d.y - 6, 4, d.x, d.y, r - 22);
        knobGrad.addColorStop(0, '#2a3566');
        knobGrad.addColorStop(1, '#111733');
        ctx.fillStyle = knobGrad;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r - 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 184, 65, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Dial pointer needle
        const needleRad = mapAngle(b.angle);
        ctx.strokeStyle = isCal ? '#3dd6a3' : '#ffd166';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(
          d.x + Math.cos(needleRad) * (r - 10),
          d.y + Math.sin(needleRad) * (r - 10)
        );
        ctx.stroke();

        // Center cap
        ctx.fillStyle = isCal ? '#3dd6a3' : '#f5b841';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Dial number badge [1..6]
        ctx.fillStyle = isSel ? '#f5b841' : '#1b2347';
        ctx.beginPath();
        ctx.arc(d.x - r + 4, d.y - r + 8, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isSel ? '#110a02' : '#eef2ff';
        ctx.fillText(String(d.index + 1), d.x - r + 4, d.y - r + 8);
        ctx.textBaseline = 'alphabetic';

        // Readout below dial
        const err = b.angle - target;
        const sign = err >= 0 ? '+' : '';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillStyle = isCal ? '#3dd6a3' : '#eef2ff';
        ctx.fillText(`${b.label}`, d.x, d.y + r + 20);

        ctx.font = '11px Consolas, monospace';
        ctx.fillStyle = isCal ? '#3dd6a3' : '#f5b841';
        ctx.fillText(
          isCal ? `CALIBRATED (${sign}${err.toFixed(1)}°)` : `Δ ${sign}${err.toFixed(1)}°`,
          d.x,
          d.y + r + 35
        );

        // Per-dial safe badge (when moving_zones or per_dial_sweep)
        if (this.level.eclipse.mode !== 'global') {
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.fillStyle =
            dialEclipse.kind === 'safe'
              ? '#3dd6a3'
              : dialEclipse.kind === 'penumbra'
                ? '#ffd166'
                : '#ff7b8f';
          ctx.fillText(
            dialEclipse.kind === 'safe' ? 'SAFE' : dialEclipse.kind === 'penumbra' ? 'EDGE' : 'LOUD',
            d.x,
            d.y - r - 12
          );
        }

        // Level 6 shadow shutter overlay on covered dial
        if (d.shadowBlocked) {
          ctx.fillStyle = 'rgba(6, 7, 16, 0.86)';
          ctx.beginPath();
          ctx.arc(d.x, d.y, r + 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff5c77';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.font = 'bold 11px Consolas, monospace';
          ctx.fillStyle = '#ff8fa3';
          ctx.fillText('SHADOW', d.x, d.y - 4);
          ctx.fillText('LOCKED', d.x, d.y + 11);
        }

        ctx.restore();
      }

      // Level 6 sweeping shutter visual band
      if (this.level.dialShadowBlock) {
        const w = this.level.dialShadowWidth || 200;
        const shGrad = ctx.createLinearGradient(this.dialShutterX - w * 0.5, 0, this.dialShutterX + w * 0.5, 0);
        shGrad.addColorStop(0, 'rgba(0,0,0,0)');
        shGrad.addColorStop(0.25, 'rgba(5, 5, 14, 0.55)');
        shGrad.addColorStop(0.75, 'rgba(5, 5, 14, 0.55)');
        shGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = shGrad;
        ctx.fillRect(this.dialShutterX - w * 0.5, CONSOLE_Y, w, HEIGHT - CONSOLE_Y);
      }
    }
  }

  global.EclipseEngine = GameEngine;
})(window);
