(function (global) {
  'use strict';

  const DEG = Math.PI / 180;

  function endpoint(x, y, len, angleDeg) {
    return {
      x: Math.round((x + Math.cos(angleDeg * DEG) * len) * 10) / 10,
      y: Math.round((y + Math.sin(angleDeg * DEG) * len) * 10) / 10,
    };
  }

  /**
   * Build all 8 distinct Eclipse Micrometer levels.
   * Virtual arena coordinates: 1280 x 760
   *   - Sky / Eclipse Dome: y = 0..115
   *   - Track / Bridge Zone: y = 115..410
   *   - Central Sentry Walkway: y = 448
   *   - Micrometer Console: y = 525..750
   */
  function createLevels() {
    // --- LEVEL 1: First Alignment ---
    const l1b1End = endpoint(420, 235, 250, 7);
    const level1 = {
      id: 1,
      name: 'First Alignment',
      sector: 'Outer Terrace',
      objective: 'Rotate Dial 1 to align the bridge, then press Space to release the marble.',
      hint: 'Drag Dial 1 (or use ← / → arrows) until the calibration ring glows emerald. Rotate slowly or during Umbra Safe phases, then press Space!',
      theme: {
        skyTop: '#070b1c',
        skyMid: '#13183b',
        accent: '#f5b841',
        nebula: 'rgba(92, 118, 255, 0.14)',
        domeStroke: 'rgba(245, 184, 65, 0.25)',
      },
      eclipse: {
        mode: 'global',
        period: 16,
        safeRatio: 0.48,
        safeNoiseMult: 0.22,
        penumbraNoiseMult: 0.65,
        exposedNoiseMult: 1.25,
      },
      noiseDecay: 16,
      maxAdjustments: null,
      dialShadowBlock: false,
      enforceOrder: false,
      ramps: [
        { x1: 130, y1: 205, x2: 420, y2: 235 },
        { x1: l1b1End.x, y1: l1b1End.y, x2: 1090, y2: 315 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 420,
          y1: 235,
          length: 250,
          startAngle: 24,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 6.5,
          label: 'Span I',
        },
      ],
      emitters: [
        { id: 'M1', x: 160, y: 194, color: '#ffd166', vx0: 55 },
      ],
      receivers: [
        { id: 'R1', x: 1095, y: 315, color: '#ffd166', label: 'A' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
      ],
      gates: [],
      sentries: [
        { x: 640, minX: 480, maxX: 800, speed: 0, sensitivity: 0.85, sleeping: true },
      ],
    };

    // --- LEVEL 2: Dual Bridge ---
    const l2b1End = endpoint(380, 178, 230, 8);
    const l2b2End = endpoint(480, 315, 240, 6);
    const level2 = {
      id: 2,
      name: 'Dual Bridge',
      sector: 'Twin Meridian',
      objective: 'Calibrate both bridges across upper and lower tiers and guide both marbles home.',
      hint: 'Press 1 or 2 (or click each dial) to switch bridges. Watch the patrolling sentry and adjust quietly during Umbra Safe phases.',
      theme: {
        skyTop: '#09071a',
        skyMid: '#1f123d',
        accent: '#ffad42',
        nebula: 'rgba(164, 94, 255, 0.16)',
        domeStroke: 'rgba(255, 173, 66, 0.28)',
      },
      eclipse: {
        mode: 'global',
        period: 13,
        safeRatio: 0.42,
        safeNoiseMult: 0.25,
        penumbraNoiseMult: 0.72,
        exposedNoiseMult: 1.45,
      },
      noiseDecay: 14,
      maxAdjustments: null,
      dialShadowBlock: false,
      enforceOrder: false,
      ramps: [
        // Upper tier
        { x1: 115, y1: 150, x2: 380, y2: 178 },
        { x1: l2b1End.x, y1: l2b1End.y, x2: 1110, y2: 265 },
        // Lower tier
        { x1: 140, y1: 280, x2: 480, y2: 315 },
        { x1: l2b2End.x, y1: l2b2End.y, x2: 1110, y2: 375 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 380,
          y1: 178,
          length: 230,
          startAngle: -7,
          targetAngle: 8,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 5.5,
          label: 'Upper Span',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 480,
          y1: 315,
          length: 240,
          startAngle: 25,
          targetAngle: 6,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 5.5,
          label: 'Lower Span',
        },
      ],
      emitters: [
        { id: 'M1', x: 145, y: 139, color: '#ffd166', vx0: 55 },
        { id: 'M2', x: 170, y: 269, color: '#64dfdf', vx0: 55 },
      ],
      receivers: [
        { id: 'R1', x: 1115, y: 265, color: '#ffd166', label: 'A' },
        { id: 'R2', x: 1115, y: 375, color: '#64dfdf', label: 'B' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#64dfdf', label: 'M2' },
      ],
      gates: [],
      sentries: [
        { x: 520, minX: 300, maxX: 980, speed: 75, sensitivity: 1.0, sleeping: false },
      ],
    };

    // --- LEVEL 3: Moving Shadows ---
    const l3b1End = endpoint(355, 195, 220, 7);
    const l3b2End = endpoint(735, 250, 220, 9);
    const level3 = {
      id: 3,
      name: 'Moving Shadows',
      sector: 'Penumbra Gallery',
      objective: 'Time adjustments inside moving penumbra beams and guide 3 marbles across both spans.',
      hint: 'Solar shadow beams drift across the observatory! Adjust a dial when its zone is inside a dark shadow beam — exposed adjustments spike noise fast.',
      theme: {
        skyTop: '#110718',
        skyMid: '#2a102b',
        accent: '#ff9654',
        nebula: 'rgba(255, 102, 128, 0.14)',
        domeStroke: 'rgba(255, 150, 84, 0.28)',
      },
      eclipse: {
        mode: 'moving_zones',
        period: 11,
        zoneWidth: 320,
        zoneCount: 2,
        speed: 135,
        safeNoiseMult: 0.24,
        penumbraNoiseMult: 0.78,
        exposedNoiseMult: 1.95,
      },
      noiseDecay: 12.5,
      maxAdjustments: null,
      dialShadowBlock: false,
      enforceOrder: false,
      ramps: [
        { x1: 110, y1: 165, x2: 355, y2: 195 },
        { x1: l3b1End.x, y1: l3b1End.y, x2: 735, y2: 250 },
        { x1: l3b2End.x, y1: l3b2End.y, x2: 1125, y2: 325 },
        // Secondary upper feed merging into mid ramp
        { x1: 420, y1: 145, x2: 650, y2: 222 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 355,
          y1: 195,
          length: 220,
          startAngle: 26,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 5.0,
          label: 'West Span',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 735,
          y1: 250,
          length: 220,
          startAngle: -8,
          targetAngle: 9,
          minAngle: -12,
          maxAngle: 34,
          tolerance: 5.0,
          label: 'East Span',
        },
      ],
      emitters: [
        { id: 'M1', x: 140, y: 154, color: '#ffd166', vx0: 55 },
        { id: 'M2', x: 445, y: 136, color: '#ff9f43', vx0: 55 },
      ],
      receivers: [
        { id: 'R1', x: 1130, y: 325, color: '#ffd166', label: 'A' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 0, color: '#ff9f43', label: 'M2' },
        { id: 3, emitterIndex: 0, receiverIndex: 0, color: '#72efdd', label: 'M3' },
      ],
      gates: [],
      sentries: [
        { x: 640, minX: 250, maxX: 1030, speed: 115, sensitivity: 1.25, sleeping: false },
      ],
    };

    // --- LEVEL 4: Precision Challenge ---
    const l4b1End = endpoint(380, 158, 230, 8);
    const l4b2End = endpoint(440, 255, 235, 6);
    const l4b3End = endpoint(500, 345, 240, 5);
    const level4 = {
      id: 4,
      name: 'Precision Challenge',
      sector: 'Vernier Vault',
      objective: 'Align all 3 precision bridges within tight tolerance without alerting the sentry.',
      hint: 'Hold Shift with ← / → for micro-adjustments! Tolerance is tighter (±4.0°) and sentry hearing is heightened.',
      theme: {
        skyTop: '#050d1e',
        skyMid: '#0d2247',
        accent: '#6ec6ff',
        nebula: 'rgba(88, 196, 255, 0.14)',
        domeStroke: 'rgba(110, 198, 255, 0.3)',
      },
      eclipse: {
        mode: 'global',
        period: 10.5,
        safeRatio: 0.38,
        safeNoiseMult: 0.25,
        penumbraNoiseMult: 0.85,
        exposedNoiseMult: 2.05,
      },
      noiseDecay: 11.5,
      maxAdjustments: null,
      dialShadowBlock: false,
      enforceOrder: false,
      ramps: [
        // Route 1
        { x1: 110, y1: 130, x2: 380, y2: 158 },
        { x1: l4b1End.x, y1: l4b1End.y, x2: 1110, y2: 235 },
        // Route 2
        { x1: 130, y1: 225, x2: 440, y2: 255 },
        { x1: l4b2End.x, y1: l4b2End.y, x2: 1110, y2: 320 },
        // Route 3
        { x1: 150, y1: 315, x2: 500, y2: 345 },
        { x1: l4b3End.x, y1: l4b3End.y, x2: 1110, y2: 398 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 380,
          y1: 158,
          length: 230,
          startAngle: 25,
          targetAngle: 8,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 4.0,
          label: 'Alpha',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 440,
          y1: 255,
          length: 235,
          startAngle: -9,
          targetAngle: 6,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 4.0,
          label: 'Beta',
        },
        {
          id: 'B3',
          dialIndex: 2,
          x1: 500,
          y1: 345,
          length: 240,
          startAngle: 24,
          targetAngle: 5,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 4.0,
          label: 'Gamma',
        },
      ],
      emitters: [
        { id: 'M1', x: 140, y: 120, color: '#ffd166', vx0: 58 },
        { id: 'M2', x: 160, y: 215, color: '#58c4ff', vx0: 58 },
        { id: 'M3', x: 180, y: 305, color: '#c77dff', vx0: 58 },
      ],
      receivers: [
        { id: 'R1', x: 1115, y: 235, color: '#ffd166', label: 'A' },
        { id: 'R2', x: 1115, y: 320, color: '#58c4ff', label: 'B' },
        { id: 'R3', x: 1115, y: 398, color: '#c77dff', label: 'C' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#58c4ff', label: 'M2' },
        { id: 3, emitterIndex: 2, receiverIndex: 2, color: '#c77dff', label: 'M3' },
      ],
      gates: [],
      sentries: [
        { x: 640, minX: 220, maxX: 1060, speed: 135, sensitivity: 1.5, sleeping: false },
      ],
    };

    // --- LEVEL 5: Split Observatory ---
    // 4 bridge sections, 2 interconnected routes, 2 sentries, per-dial safe windows, limited attempts (12)
    const l5b1End = endpoint(320, 175, 195, 7);
    const l5b2End = endpoint(680, 220, 200, 8);
    const l5b3End = endpoint(340, 305, 195, 6);
    const l5b4End = endpoint(700, 345, 205, 6);
    const level5 = {
      id: 5,
      name: 'Split Observatory',
      sector: 'Bifurcated Dome',
      objective: 'Coordinate 4 spans across split routes with limited adjustments and per-dial shadow windows.',
      hint: 'Each dial has its own Safe window as the eclipse beam sweeps left-to-right! You only have 12 adjustment maneuvers — commit cleanly.',
      theme: {
        skyTop: '#041218',
        skyMid: '#0b2c36',
        accent: '#3dd6a3',
        nebula: 'rgba(61, 214, 163, 0.14)',
        domeStroke: 'rgba(61, 214, 163, 0.28)',
      },
      eclipse: {
        mode: 'per_dial_sweep',
        period: 10,
        beamWidth: 280,
        safeNoiseMult: 0.22,
        penumbraNoiseMult: 0.78,
        exposedNoiseMult: 2.0,
      },
      noiseDecay: 11,
      maxAdjustments: 12,
      dialShadowBlock: false,
      enforceOrder: false,
      ramps: [
        // Upper route
        { x1: 100, y1: 150, x2: 320, y2: 175 },
        { x1: l5b1End.x, y1: l5b1End.y, x2: 680, y2: 220 },
        { x1: l5b2End.x, y1: l5b2End.y, x2: 1125, y2: 280 },
        // Lower route + crossover drop chute from mid-upper to lower-east
        { x1: 110, y1: 280, x2: 340, y2: 305 },
        { x1: l5b3End.x, y1: l5b3End.y, x2: 700, y2: 345 },
        { x1: l5b4End.x, y1: l5b4End.y, x2: 1125, y2: 395 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 320,
          y1: 175,
          length: 195,
          startAngle: 24,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 4.0,
          label: 'NW Span',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 680,
          y1: 220,
          length: 200,
          startAngle: -7,
          targetAngle: 8,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 4.0,
          label: 'NE Span',
        },
        {
          id: 'B3',
          dialIndex: 2,
          x1: 340,
          y1: 305,
          length: 195,
          startAngle: 22,
          targetAngle: 6,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 4.0,
          label: 'SW Span',
        },
        {
          id: 'B4',
          dialIndex: 3,
          x1: 700,
          y1: 345,
          length: 205,
          startAngle: -8,
          targetAngle: 6,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 4.0,
          label: 'SE Span',
        },
      ],
      emitters: [
        { id: 'M1', x: 130, y: 140, color: '#ffd166', vx0: 60 },
        { id: 'M2', x: 140, y: 270, color: '#3dd6a3', vx0: 60 },
      ],
      receivers: [
        { id: 'R1', x: 1130, y: 280, color: '#ffd166', label: 'A' },
        { id: 'R2', x: 1130, y: 395, color: '#3dd6a3', label: 'B' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#3dd6a3', label: 'M2' },
        { id: 3, emitterIndex: 0, receiverIndex: 0, color: '#9ef01a', label: 'M3' },
      ],
      gates: [],
      sentries: [
        { x: 380, minX: 200, maxX: 620, speed: 105, sensitivity: 1.3, sleeping: false },
        { x: 900, minX: 660, maxX: 1080, speed: 115, sensitivity: 1.3, sleeping: false },
      ],
    };

    // --- LEVEL 6: Eclipse Pressure ---
    // 4 adjustable bridges, 4 marbles, fast moving shadows, sensitive sentries, temporary shadow coverage of dials, short safe windows
    const l6b1End = endpoint(320, 168, 195, 8);
    const l6b2End = endpoint(690, 214, 200, 7);
    const l6b3End = endpoint(325, 298, 195, 7);
    const l6b4End = endpoint(695, 342, 205, 6);
    const level6 = {
      id: 6,
      name: 'Eclipse Pressure',
      sector: 'Solar Corona',
      objective: 'Calibrate 4 bridges while eclipse shutters temporarily shroud individual dials.',
      hint: 'Shuttered dials marked SHADOW LOCKED cannot be rotated until the eclipse shutter passes. Act quickly during short Safe windows!',
      theme: {
        skyTop: '#14060b',
        skyMid: '#310d1b',
        accent: '#ff6b4a',
        nebula: 'rgba(255, 85, 51, 0.16)',
        domeStroke: 'rgba(255, 107, 74, 0.32)',
      },
      eclipse: {
        mode: 'global',
        period: 8.2,
        safeRatio: 0.30,
        safeNoiseMult: 0.24,
        penumbraNoiseMult: 0.9,
        exposedNoiseMult: 2.25,
      },
      noiseDecay: 10.5,
      maxAdjustments: null,
      dialShadowBlock: true,
      dialShadowSpeed: 175,
      dialShadowWidth: 210,
      enforceOrder: false,
      ramps: [
        { x1: 100, y1: 142, x2: 320, y2: 168 },
        { x1: l6b1End.x, y1: l6b1End.y, x2: 690, y2: 214 },
        { x1: l6b2End.x, y1: l6b2End.y, x2: 1130, y2: 268 },
        { x1: 105, y1: 274, x2: 325, y2: 298 },
        { x1: l6b3End.x, y1: l6b3End.y, x2: 695, y2: 342 },
        { x1: l6b4End.x, y1: l6b4End.y, x2: 1130, y2: 392 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 320,
          y1: 168,
          length: 195,
          startAngle: -7,
          targetAngle: 8,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.8,
          label: 'Corona I',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 690,
          y1: 214,
          length: 200,
          startAngle: 25,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.8,
          label: 'Corona II',
        },
        {
          id: 'B3',
          dialIndex: 2,
          x1: 325,
          y1: 298,
          length: 195,
          startAngle: 24,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.8,
          label: 'Corona III',
        },
        {
          id: 'B4',
          dialIndex: 3,
          x1: 695,
          y1: 342,
          length: 205,
          startAngle: -9,
          targetAngle: 6,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.8,
          label: 'Corona IV',
        },
      ],
      emitters: [
        { id: 'M1', x: 130, y: 132, color: '#ffd166', vx0: 62 },
        { id: 'M2', x: 135, y: 264, color: '#ff6b6b', vx0: 62 },
      ],
      receivers: [
        { id: 'R1', x: 1135, y: 268, color: '#ffd166', label: 'A' },
        { id: 'R2', x: 1135, y: 392, color: '#ff6b6b', label: 'B' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#ff6b6b', label: 'M2' },
        { id: 3, emitterIndex: 0, receiverIndex: 0, color: '#ff9f43', label: 'M3' },
        { id: 4, emitterIndex: 1, receiverIndex: 1, color: '#f72585', label: 'M4' },
      ],
      gates: [],
      sentries: [
        { x: 350, minX: 190, maxX: 610, speed: 135, sensitivity: 1.55, sleeping: false },
        { x: 920, minX: 660, maxX: 1090, speed: 140, sensitivity: 1.55, sleeping: false },
      ],
    };

    // --- LEVEL 7: Observatory Lockdown ---
    // 5 bridge sections, interconnected paths, 3 sentries, moving shadow zones, narrow tolerance, limited adjustments (15), ordered marble release!
    const l7b1End = endpoint(280, 152, 165, 8);
    const l7b2End = endpoint(600, 195, 175, 7);
    const l7b3End = endpoint(295, 268, 170, 7);
    const l7b4End = endpoint(620, 312, 180, 7);
    const l7b5End = endpoint(470, 374, 210, 5);
    const level7 = {
      id: 7,
      name: 'Observatory Lockdown',
      sector: 'Inner Sanctum',
      objective: 'Release marbles strictly in order M1 → M2 → M3 to unlock relay gates across 5 bridges.',
      hint: 'M1 unlocks Gate α for M2; M2 unlocks Gate β for M3! Wait for each marble to reach its receiver before releasing the next (or click an emitter to select).',
      theme: {
        skyTop: '#080515',
        skyMid: '#1d1038',
        accent: '#d8b4fe',
        nebula: 'rgba(180, 120, 255, 0.16)',
        domeStroke: 'rgba(216, 180, 254, 0.3)',
      },
      eclipse: {
        mode: 'moving_zones',
        period: 8.5,
        zoneWidth: 260,
        zoneCount: 2,
        speed: 170,
        safeNoiseMult: 0.22,
        penumbraNoiseMult: 0.85,
        exposedNoiseMult: 2.3,
      },
      noiseDecay: 10,
      maxAdjustments: 15,
      dialShadowBlock: false,
      enforceOrder: true,
      ramps: [
        // Route 1 (Top)
        { x1: 95, y1: 128, x2: 280, y2: 152 },
        { x1: l7b1End.x, y1: l7b1End.y, x2: 600, y2: 195 },
        { x1: l7b2End.x, y1: l7b2End.y, x2: 1125, y2: 245 },
        // Route 2 (Middle)
        { x1: 100, y1: 245, x2: 295, y2: 268 },
        { x1: l7b3End.x, y1: l7b3End.y, x2: 620, y2: 312 },
        { x1: l7b4End.x, y1: l7b4End.y, x2: 1125, y2: 358 },
        // Route 3 (Lower)
        { x1: 110, y1: 355, x2: 470, y2: 374 },
        { x1: l7b5End.x, y1: l7b5End.y, x2: 1125, y2: 412 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 280,
          y1: 152,
          length: 165,
          startAngle: 24,
          targetAngle: 8,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.3,
          label: 'Lock I',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 600,
          y1: 195,
          length: 175,
          startAngle: -7,
          targetAngle: 7,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.3,
          label: 'Lock II',
        },
        {
          id: 'B3',
          dialIndex: 2,
          x1: 295,
          y1: 268,
          length: 170,
          startAngle: 23,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.3,
          label: 'Lock III',
        },
        {
          id: 'B4',
          dialIndex: 3,
          x1: 620,
          y1: 312,
          length: 180,
          startAngle: -8,
          targetAngle: 7,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.3,
          label: 'Lock IV',
        },
        {
          id: 'B5',
          dialIndex: 4,
          x1: 470,
          y1: 374,
          length: 210,
          startAngle: 20,
          targetAngle: 5,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.3,
          label: 'Lock V',
        },
      ],
      emitters: [
        { id: 'M1', x: 125, y: 118, color: '#ffd166', vx0: 66 },
        { id: 'M2', x: 130, y: 235, color: '#58c4ff', vx0: 66 },
        { id: 'M3', x: 140, y: 344, color: '#d8b4fe', vx0: 66 },
      ],
      receivers: [
        { id: 'R1', x: 1130, y: 245, color: '#ffd166', label: '1' },
        { id: 'R2', x: 1130, y: 358, color: '#58c4ff', label: '2' },
        { id: 'R3', x: 1130, y: 412, color: '#d8b4fe', label: '3' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#58c4ff', label: 'M2' },
        { id: 3, emitterIndex: 2, receiverIndex: 2, color: '#d8b4fe', label: 'M3' },
      ],
      gates: [
        { id: 'G1', x: 860, yTop: 295, yBot: 355, unlockedByReceiver: 0, label: 'GATE α (M1)' },
        { id: 'G2', x: 880, yTop: 365, yBot: 418, unlockedByReceiver: 1, label: 'GATE β (M2)' },
      ],
      sentries: [
        { x: 290, minX: 160, maxX: 460, speed: 125, sensitivity: 1.55, sleeping: false },
        { x: 640, minX: 490, maxX: 790, speed: 135, sensitivity: 1.6, sleeping: false },
        { x: 960, minX: 820, maxX: 1110, speed: 130, sensitivity: 1.55, sleeping: false },
      ],
    };

    // --- LEVEL 8: Final Eclipse ---
    // 6 bridge sections, multiple marble routes, 4 sentries, rapid eclipse cycle, extreme sensitivity,
    // dual-target Bridge 3 (T1 then T2!), relay dependencies, limited adjustments (18)
    const l8b1End = endpoint(260, 146, 155, 8);
    const l8b2End = endpoint(560, 188, 165, 7);
    // Bridge 3 has TWO calibration targets: T1 (+4 deg -> upper mid ramp) and T2 (+16 deg -> lower mid ramp)!
    const l8b3EndT1 = endpoint(270, 260, 165, 4);
    const l8b3EndT2 = endpoint(270, 260, 165, 16);
    const l8b4End = endpoint(600, 290, 175, 7);
    const l8b5End = endpoint(610, 345, 175, 5);
    const l8b6End = endpoint(895, 376, 140, 6);
    const level8 = {
      id: 8,
      name: 'Final Eclipse',
      sector: 'Totality Zenith',
      objective: 'Master 6 bridges, dual-target Span III (T1 then T2), and relay gates under 4 sentries.',
      hint: 'Span III has TWO targets: align to T1 for M2, then recalibrate to T2 so M3 drops onto the lower deck! Release M1 → M2 → M3 → M4 in order.',
      theme: {
        skyTop: '#05030d',
        skyMid: '#190826',
        accent: '#ffd166',
        nebula: 'rgba(255, 71, 126, 0.16)',
        domeStroke: 'rgba(255, 209, 102, 0.35)',
      },
      eclipse: {
        mode: 'global',
        period: 6.8,
        safeRatio: 0.30,
        safeNoiseMult: 0.22,
        penumbraNoiseMult: 0.95,
        exposedNoiseMult: 2.55,
      },
      noiseDecay: 9.5,
      maxAdjustments: 18,
      dialShadowBlock: false,
      enforceOrder: true,
      ramps: [
        // Route 1 (Top): M1 -> B1 -> B2 -> R1
        { x1: 90, y1: 122, x2: 260, y2: 146 },
        { x1: l8b1End.x, y1: l8b1End.y, x2: 560, y2: 188 },
        { x1: l8b2End.x, y1: l8b2End.y, x2: 1130, y2: 226 },

        // Route 2 (Upper-Mid via B3@T1): M2 -> B3(T1) -> B4 -> R2
        { x1: 95, y1: 238, x2: 270, y2: 260 },
        { x1: l8b3EndT1.x, y1: l8b3EndT1.y, x2: 600, y2: 290 },
        { x1: l8b4End.x, y1: l8b4End.y, x2: 1130, y2: 326 },

        // Route 3 (Lower-Mid via B3@T2 -> B5 -> B6 -> R3)
        { x1: l8b3EndT2.x, y1: l8b3EndT2.y, x2: 610, y2: 345 },
        { x1: l8b5End.x, y1: l8b5End.y, x2: 895, y2: 376 },
        { x1: l8b6End.x, y1: l8b6End.y, x2: 1130, y2: 406 },
      ],
      bridges: [
        {
          id: 'B1',
          dialIndex: 0,
          x1: 260,
          y1: 146,
          length: 155,
          startAngle: 22,
          targetAngle: 8,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.0,
          label: 'Zenith I',
        },
        {
          id: 'B2',
          dialIndex: 1,
          x1: 560,
          y1: 188,
          length: 165,
          startAngle: -7,
          targetAngle: 7,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.0,
          label: 'Zenith II',
        },
        {
          id: 'B3',
          dialIndex: 2,
          x1: 270,
          y1: 260,
          length: 165,
          startAngle: -8,
          targetAngle: 4,
          altTargetAngle: 16,
          altUnlockedByReceiver: 1,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.0,
          label: 'Dual III',
        },
        {
          id: 'B4',
          dialIndex: 3,
          x1: 600,
          y1: 290,
          length: 175,
          startAngle: 21,
          targetAngle: 7,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.0,
          label: 'Zenith IV',
        },
        {
          id: 'B5',
          dialIndex: 4,
          x1: 610,
          y1: 345,
          length: 175,
          startAngle: 20,
          targetAngle: 5,
          minAngle: -10,
          maxAngle: 34,
          tolerance: 3.0,
          label: 'Zenith V',
        },
        {
          id: 'B6',
          dialIndex: 5,
          x1: 895,
          y1: 376,
          length: 140,
          startAngle: -6,
          targetAngle: 6,
          minAngle: -12,
          maxAngle: 32,
          tolerance: 3.0,
          label: 'Zenith VI',
        },
      ],
      emitters: [
        { id: 'M1', x: 120, y: 112, color: '#ffd166', vx0: 68 },
        { id: 'M2', x: 125, y: 228, color: '#58c4ff', vx0: 68 },
      ],
      receivers: [
        { id: 'R1', x: 1135, y: 226, color: '#ffd166', label: '1' },
        { id: 'R2', x: 1135, y: 326, color: '#58c4ff', label: '2' },
        { id: 'R3', x: 1135, y: 406, color: '#ff5c77', label: '3' },
      ],
      marbles: [
        { id: 1, emitterIndex: 0, receiverIndex: 0, color: '#ffd166', label: 'M1' },
        { id: 2, emitterIndex: 1, receiverIndex: 1, color: '#58c4ff', label: 'M2' },
        { id: 3, emitterIndex: 1, receiverIndex: 2, color: '#ff5c77', label: 'M3' },
        { id: 4, emitterIndex: 0, receiverIndex: 0, color: '#c77dff', label: 'M4' },
      ],
      gates: [
        { id: 'G1', x: 840, yTop: 265, yBot: 326, unlockedByReceiver: 0, label: 'GATE α (M1)' },
        { id: 'G2', x: 840, yTop: 332, yBot: 382, unlockedByReceiver: 1, label: 'GATE β (M2)' },
      ],
      sentries: [
        { x: 240, minX: 140, maxX: 390, speed: 145, sensitivity: 1.85, sleeping: false },
        { x: 500, minX: 410, maxX: 650, speed: 155, sensitivity: 1.9, sleeping: false },
        { x: 770, minX: 670, maxX: 900, speed: 150, sensitivity: 1.9, sleeping: false },
        { x: 1020, minX: 920, maxX: 1140, speed: 160, sensitivity: 1.95, sleeping: false },
      ],
    };

    return [level1, level2, level3, level4, level5, level6, level7, level8];
  }

  global.EclipseLevels = createLevels();
})(window);
