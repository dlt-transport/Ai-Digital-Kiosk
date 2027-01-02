/**
 * 🤖 NongNamthangFace Engine v1.2 (Smart Visor — LOOI Style)
 * - วาดหน้าตาน้องนำทางด้วย HTML5 Canvas 60fps (ไม่ต้องใช้ Lottie / ไม่มีไฟล์ภายนอก)
 * - รองรับ 8 อารมณ์: idle, happy, listening (รูปหู+คลื่นเสียง), thinking, speaking/talking (ปากขยับคลีนๆ), confused, sleepy (ตัว zzZZ ลอยขึ้น), surprised (สะดุ้งตื่นพร้อมเครื่องหมาย !)
 * - รองรับสบตาจากพิกัด face-api.js จริง + โหมดหลับ/สะดุ้งตื่นอัตโนมัติ + เผื่อท่อส่งค่าแกน X ไปคุมเซอร์โว ESP32
 */
(function () {
  'use strict';

  const EMOTION_ALIASES = {
    talking: 'speaking',
    normal: 'idle',
    sleep: 'sleepy',
    error: 'confused',
    startled: 'surprised',
    wakeup: 'surprised'
  };

  const EMOTION_PRESETS = {
    idle:      { topLid: 0.00, bottomLid: 0.00, smileCurve: 0.00, tilt: 0.00, scaleX: 1.00, scaleY: 1.00, glow: 22 },
    happy:     { topLid: 0.00, bottomLid: 0.00, smileCurve: 1.00, tilt: 0.00, scaleX: 1.06, scaleY: 0.90, glow: 30 },
    listening: { topLid: 0.00, bottomLid: 0.06, smileCurve: 0.00, tilt: 0.00, scaleX: 1.04, scaleY: 1.07, glow: 28 },
    thinking:  { topLid: 0.14, bottomLid: 0.05, smileCurve: 0.00, tilt: -0.05, scaleX: 0.96, scaleY: 0.92, glow: 20 },
    speaking:  { topLid: 0.00, bottomLid: 0.08, smileCurve: 0.16, tilt: 0.00, scaleX: 1.04, scaleY: 0.98, glow: 28 },
    confused:  { topLid: 0.04, bottomLid: 0.00, smileCurve: 0.00, tilt: 0.15, scaleX: 0.98, scaleY: 1.00, glow: 22 },
    sleepy:    { topLid: 0.62, bottomLid: 0.22, smileCurve: 0.00, tilt: 0.00, scaleX: 1.02, scaleY: 0.80, glow: 12 },
    surprised: { topLid: 0.00, bottomLid: 0.00, smileCurve: 0.00, tilt: 0.00, scaleX: 1.12, scaleY: 1.24, glow: 36 }
  };

  let canvas = null;
  let ctx = null;
  let visorEl = null;
  let width = 280;
  let height = 150;
  let animFrameId = null;
  let lastFrameTime = 0;

  let currentEmotion = 'idle';
  let listeningEarSide = 'right'; // 'right' | 'left'
  let mouthOnlyWhenTalking = false;
  let manualMouthOpen = null;
  let greetingSmileUntil = 0;
  let flashTimer = null;
  let flashReturnEmotion = 'idle';
  let glanceResetTimer = null;
  let lookListeners = [];

  const targetLook = { x: 0, y: 0 };
  const currentLook = { x: 0, y: 0 };
  let lastExternalLookTime = 0;
  let idleSaccadeTimer = 0;
  let idleLookTarget = { x: 0, y: 0 };

  let earAppear = 0;
  let faceTilt = 0;
  let faceEarShiftX = 0;

  const leftEye  = { topLid: 0, bottomLid: 0, smileCurve: 0, tilt: 0, scaleX: 1, scaleY: 1, glow: 22 };
  const rightEye = { topLid: 0, bottomLid: 0, smileCurve: 0, tilt: 0, scaleX: 1, scaleY: 1, glow: 22 };

  const mouth = {
    open: 0,
    widthFactor: 0.64,
    smile: 0.26,
    roundness: 0,
    alpha: 0.92,
    speakEnergy: 0,
    syllablePhase: 0,
    targetOpen: 0,
    targetWidth: 0.64,
    targetRound: 0,
    nextSyllableTime: 0
  };

  const blinkState = {
    value: 0,
    phase: 'open',
    nextBlinkTime: performance.now() + 2600,
    timer: 0,
    doubleBlinkPending: false
  };

  const hearts = [];
  let lastHeartSpawn = 0;

  const sleepZs = [];
  let lastZSpawn = 0;
  let zSpawnStep = 0;

  const wakeBurst = {
    active: false,
    timer: 0,
    duration: 0.85
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function normalizeEmotion(name) {
    const key = String(name || 'idle').toLowerCase().trim();
    const mapped = EMOTION_ALIASES[key] || key;
    return EMOTION_PRESETS[mapped] ? mapped : 'idle';
  }

  function syncVisorAttribute() {
    if (!visorEl) return;
    visorEl.setAttribute('data-emotion', currentEmotion);
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function triggerBlink(isDouble = false) {
    if (currentEmotion === 'sleepy' || currentEmotion === 'surprised') return;
    if (blinkState.phase === 'open') {
      blinkState.phase = 'closing';
      blinkState.timer = 0;
      blinkState.doubleBlinkPending = isDouble;
    }
  }

  function updateBlink(now, dt) {
    if (currentEmotion === 'sleepy' || currentEmotion === 'surprised') {
      blinkState.value = lerp(blinkState.value, 0, Math.min(1, dt * 14));
      blinkState.phase = 'open';
      return;
    }
    if (blinkState.phase === 'open') {
      if (now >= blinkState.nextBlinkTime) {
        blinkState.phase = 'closing';
        blinkState.timer = 0;
        blinkState.doubleBlinkPending = Math.random() < 0.16;
      }
    } else if (blinkState.phase === 'closing') {
      blinkState.timer += dt;
      blinkState.value = clamp(blinkState.timer / 0.065, 0, 1);
      if (blinkState.value >= 1) {
        blinkState.phase = 'opening';
        blinkState.timer = 0;
      }
    } else if (blinkState.phase === 'opening') {
      blinkState.timer += dt;
      blinkState.value = 1 - clamp(blinkState.timer / 0.105, 0, 1);
      if (blinkState.value <= 0) {
        blinkState.value = 0;
        blinkState.phase = 'open';
        if (blinkState.doubleBlinkPending) {
          blinkState.doubleBlinkPending = false;
          blinkState.nextBlinkTime = now + 115;
        } else {
          blinkState.nextBlinkTime = now + 2400 + Math.random() * 3400;
        }
      }
    }
  }

  function updateMouth(now, dt) {
    const isSpeaking = currentEmotion === 'speaking';
    let targetOpen = 0;
    let targetWidth = 0.60;
    let targetSmile = 0.25;
    let targetRound = 0.0;
    let targetAlpha = mouthOnlyWhenTalking ? 0.0 : 0.88;

    if (manualMouthOpen !== null) {
      targetOpen = clamp(manualMouthOpen, 0, 1);
      targetWidth = 0.54 + targetOpen * 0.34;
      targetSmile = 0.22;
      targetRound = targetOpen > 0.65 ? 0.35 : 0.08;
      targetAlpha = 1.0;
    } else if (isSpeaking) {
      targetAlpha = 1.0;
      mouth.speakEnergy = lerp(mouth.speakEnergy, 1.0, Math.min(1, dt * 11));

      if (now >= mouth.nextSyllableTime) {
        const roll = Math.random();
        if (roll < 0.15) {
          mouth.targetOpen = 0.06;
          mouth.targetWidth = 0.52;
          mouth.targetRound = 0.0;
          mouth.nextSyllableTime = now + 65 + Math.random() * 75;
        } else if (roll < 0.44) {
          mouth.targetOpen = 0.52 + Math.random() * 0.28;
          mouth.targetWidth = 0.44 + Math.random() * 0.14;
          mouth.targetRound = 0.72;
          mouth.nextSyllableTime = now + 85 + Math.random() * 85;
        } else if (roll < 0.78) {
          mouth.targetOpen = 0.62 + Math.random() * 0.36;
          mouth.targetWidth = 0.74 + Math.random() * 0.22;
          mouth.targetRound = 0.18;
          mouth.nextSyllableTime = now + 80 + Math.random() * 90;
        } else {
          mouth.targetOpen = 0.26 + Math.random() * 0.24;
          mouth.targetWidth = 0.70 + Math.random() * 0.18;
          mouth.targetRound = 0.05;
          mouth.nextSyllableTime = now + 70 + Math.random() * 70;
        }
      }

      mouth.syllablePhase += dt * 15;
      const microRipple = Math.sin(mouth.syllablePhase) * 0.07;
      targetOpen = clamp((mouth.targetOpen + microRipple) * mouth.speakEnergy, 0.04, 1.0);
      targetWidth = mouth.targetWidth;
      targetRound = mouth.targetRound;
      targetSmile = 0.20;
    } else {
      mouth.speakEnergy = lerp(mouth.speakEnergy, 0, Math.min(1, dt * 12));
      if (currentEmotion === 'happy') {
        targetOpen = 0.22;
        targetWidth = 0.74;
        targetSmile = 0.92;
        targetAlpha = mouthOnlyWhenTalking ? 0.55 : 0.96;
      } else if (currentEmotion === 'surprised') {
        targetOpen = 0.50;
        targetWidth = 0.34;
        targetRound = 0.95;
        targetSmile = 0.0;
        targetAlpha = 1.0;
      } else if (currentEmotion === 'listening') {
        targetOpen = 0.05;
        targetWidth = 0.46;
        targetSmile = 0.35;
        targetAlpha = mouthOnlyWhenTalking ? 0.0 : 0.74;
      } else if (currentEmotion === 'thinking') {
        targetOpen = 0.0;
        targetWidth = 0.38;
        targetSmile = -0.05;
        targetAlpha = mouthOnlyWhenTalking ? 0.0 : 0.74;
      } else if (currentEmotion === 'confused') {
        targetOpen = 0.10;
        targetWidth = 0.34;
        targetRound = 0.80;
        targetSmile = -0.18;
        targetAlpha = mouthOnlyWhenTalking ? 0.0 : 0.82;
      } else if (currentEmotion === 'sleepy') {
        targetOpen = 0.05;
        targetWidth = 0.30;
        targetRound = 0.70;
        targetSmile = 0.0;
        targetAlpha = mouthOnlyWhenTalking ? 0.0 : 0.48;
      }
    }

    const openSpeed = (isSpeaking || currentEmotion === 'surprised' || manualMouthOpen !== null) ? 22 : 10;
    mouth.open        = lerp(mouth.open, targetOpen, Math.min(1, dt * openSpeed));
    mouth.widthFactor = lerp(mouth.widthFactor, targetWidth, Math.min(1, dt * 12));
    mouth.smile       = lerp(mouth.smile, targetSmile, Math.min(1, dt * 10));
    mouth.roundness   = lerp(mouth.roundness, targetRound, Math.min(1, dt * 12));
    mouth.alpha       = lerp(mouth.alpha, targetAlpha, Math.min(1, dt * 10));
  }

  function spawnHeart(originX, originY, baseScale) {
    hearts.push({
      x: originX + (Math.random() - 0.5) * baseScale * 0.45,
      y: originY + (Math.random() - 0.5) * baseScale * 0.25,
      vx: (Math.random() - 0.15) * 18,
      vy: -20 - Math.random() * 20,
      size: Math.max(4.5, baseScale * (0.10 + Math.random() * 0.08)),
      alpha: 0,
      life: 0,
      maxLife: 1.5 + Math.random() * 0.7,
      wobbleOffset: Math.random() * Math.PI * 2,
      color: Math.random() > 0.35 ? '#ff5e8a' : '#ff89a8'
    });
  }

  function drawHeartShape(x, y, size, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    const topH = size * 0.3;
    ctx.moveTo(0, topH);
    ctx.bezierCurveTo(0, 0, -size / 2, 0, -size / 2, topH);
    ctx.bezierCurveTo(-size / 2, (size + topH) / 2, 0, (size + topH) / 1.4, 0, size);
    ctx.bezierCurveTo(0, (size + topH) / 1.4, size / 2, (size + topH) / 2, size / 2, topH);
    ctx.bezierCurveTo(size / 2, 0, 0, 0, 0, topH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function spawnSleepZ(originX, originY, baseScale) {
    const pattern = ['z', 'z', 'Z', 'Z'];
    const ch = pattern[zSpawnStep % pattern.length];
    const isBig = ch === 'Z';
    zSpawnStep++;

    sleepZs.push({
      char: ch,
      x: originX + (Math.random() - 0.5) * (baseScale * 0.08),
      y: originY,
      vx: width * (0.036 + Math.random() * 0.016),
      vy: -height * (0.145 + Math.random() * 0.025),
      startSize: Math.max(9, baseScale * (isBig ? 0.21 : 0.16)),
      endSize: Math.max(15, baseScale * (isBig ? 0.40 : 0.30)),
      alpha: 0,
      life: 0,
      maxLife: 2.25 + Math.random() * 0.35,
      wobblePhase: Math.random() * Math.PI * 2,
      tilt: (Math.random() - 0.3) * 0.18
    });
  }

  function drawSleepZ(z, progress) {
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.rotate(z.tilt + Math.sin(progress * Math.PI * 2 + z.wobblePhase) * 0.08);
    ctx.globalAlpha = clamp(z.alpha, 0, 1);

    const fontSize = lerp(z.startSize, z.endSize, progress);
    ctx.font = `800 ${fontSize.toFixed(1)}px "Kanit", "Sarabun", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.shadowColor = 'rgba(0, 212, 255, 0.85)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#7ef3ff';
    ctx.fillText(z.char, 0, 0);
    ctx.restore();
  }

  // เครื่องหมายตกใจ "!" สีเหลืองทองเด้งขึ้นตอนสะดุ้งตื่น
  function drawWakeExclamation(cx, cy, baseH, progress) {
    const popScale = progress < 0.22
      ? (progress / 0.22) * 1.24
      : (progress < 0.38 ? lerp(1.24, 1.0, (progress - 0.22) / 0.16) : 1.0);
    const alpha = progress < 0.12
      ? progress / 0.12
      : (progress > 0.68 ? (1 - progress) / 0.32 : 1.0);
    const floatY = -Math.sin(Math.min(1, progress * 1.35) * Math.PI * 0.5) * (baseH * 0.22);

    const barW = Math.max(4.5, baseH * 0.14);
    const barH = Math.max(14, baseH * 0.42);
    const dotR = barW * 0.58;

    ctx.save();
    ctx.translate(cx, cy + floatY);
    ctx.rotate(0.16);
    ctx.scale(popScale, popScale);
    ctx.globalAlpha = clamp(alpha, 0, 1);

    ctx.shadowColor = 'rgba(255, 212, 59, 0.92)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffe066';

    drawRoundedRectPath(-barW / 2, -barH * 0.72, barW, barH, barW / 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, barH * 0.48, dotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawRoundedRectPath(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawEye(cx, cy, baseW, baseH, state, blinkVal, pulse) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.tilt);

    const w = baseW * state.scaleX * (1 + pulse * 0.025);
    const openFactor = Math.max(0.055, 1 - blinkVal * 0.945);
    const h = baseH * state.scaleY * openFactor;
    const isHappyArch = state.smileCurve > 0.35;

    ctx.shadowColor = 'rgba(0, 212, 255, 0.72)';
    ctx.shadowBlur = state.glow * (1 - blinkVal * 0.55);

    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0.00, '#8ff7ff');
    grad.addColorStop(0.28, '#38e4ff');
    grad.addColorStop(0.84, '#08b8ff');
    grad.addColorStop(1.00, '#1062e8');

    ctx.beginPath();
    if (isHappyArch) {
      const archH = h * 0.92;
      const topY = -archH * 0.58;
      const botY = archH * 0.38;
      const curveLift = archH * 0.24 * state.smileCurve;
      ctx.moveTo(-w / 2, botY - 4);
      ctx.bezierCurveTo(-w / 2, topY - archH * 0.16, w / 2, topY - archH * 0.16, w / 2, botY - 4);
      ctx.quadraticCurveTo(w / 2, botY + 5, w / 2 - 10, botY + 5);
      ctx.quadraticCurveTo(0, botY - curveLift, -w / 2 + 10, botY + 5);
      ctx.quadraticCurveTo(-w / 2, botY + 5, -w / 2, botY - 4);
      ctx.closePath();
    } else {
      const radius = Math.min(w * 0.36, h * 0.44);
      drawRoundedRectPath(-w / 2, -h / 2, w, h, radius);
    }

    ctx.fillStyle = grad;
    ctx.fill();

    // Soft glass highlight
    ctx.save();
    ctx.clip();
    ctx.shadowBlur = 0;

    const shineGrad = ctx.createLinearGradient(0, -h / 2, 0, -h * 0.04);
    shineGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
    shineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = shineGrad;
    ctx.fillRect(-w / 2, -h / 2, w, h * 0.46);

    const rimH = Math.max(4, h * 0.15);
    const rimGrad = ctx.createLinearGradient(0, h / 2 - rimH, 0, h / 2);
    rimGrad.addColorStop(0, 'rgba(12, 74, 210, 0.0)');
    rimGrad.addColorStop(1, 'rgba(18, 48, 175, 0.72)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(-w / 2, h / 2 - rimH, w, rimH);

    if (!isHappyArch && state.topLid > 0.01) {
      ctx.fillStyle = '#05070c';
      ctx.fillRect(-w * 0.65, -h * 0.65, w * 1.3, h * state.topLid + h * 0.15);
    }
    if (!isHappyArch && state.bottomLid > 0.01) {
      const cutY = h / 2 - h * state.bottomLid;
      ctx.fillStyle = '#05070c';
      ctx.beginPath();
      ctx.moveTo(-w * 0.65, h * 0.65);
      ctx.lineTo(-w * 0.65, cutY + h * 0.07);
      ctx.quadraticCurveTo(0, cutY - h * 0.12, w * 0.65, cutY + h * 0.07);
      ctx.lineTo(w * 0.65, h * 0.65);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle OLED reflection under eye
    ctx.shadowBlur = 0;
    const reflectGrad = ctx.createRadialGradient(0, h * 0.64, 2, 0, h * 0.64, w * 0.56);
    reflectGrad.addColorStop(0, 'rgba(20, 110, 255, 0.20)');
    reflectGrad.addColorStop(1, 'rgba(20, 110, 255, 0.0)');
    ctx.fillStyle = reflectGrad;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.64, w * 0.54, Math.max(4, h * 0.11), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMouth(cx, cy, baseW, mState, time) {
    if (mState.alpha <= 0.02) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = clamp(mState.alpha, 0, 1);

    const w = baseW * mState.widthFactor;
    const maxOpenH = baseW * 0.42;
    const openH = mState.open * maxOpenH;

    ctx.shadowColor = 'rgba(0, 212, 255, 0.78)';
    ctx.shadowBlur = 12 + mState.open * 12;

    if (openH < 3.6) {
      const lineW = w * 0.92;
      const curveY = mState.smile * (baseW * 0.16);
      const breathOffset = Math.sin(time * 2.2) * 0.8;

      ctx.beginPath();
      ctx.moveTo(-lineW / 2, -curveY * 0.22 + breathOffset);
      ctx.quadraticCurveTo(0, curveY + breathOffset, lineW / 2, -curveY * 0.22 + breathOffset);
      ctx.strokeStyle = '#4ae9ff';
      ctx.lineWidth = clamp(baseW * 0.068, 3.2, 5.4);
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      const halfW = w / 2;
      const topCurve = -openH * (0.14 + mState.roundness * 0.36);
      const botCurve = openH * (0.86 + mState.smile * 0.18);

      const mGrad = ctx.createLinearGradient(0, -openH * 0.4, 0, openH);
      mGrad.addColorStop(0.0, '#96f8ff');
      mGrad.addColorStop(0.45, '#2ae0ff');
      mGrad.addColorStop(1.0, '#0a7cff');

      ctx.beginPath();
      if (mState.roundness > 0.55) {
        const rx = halfW * 0.78;
        const ry = Math.max(4, openH * 0.62);
        ctx.ellipse(0, openH * 0.16, rx, ry, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(-halfW, 0);
        ctx.quadraticCurveTo(0, topCurve, halfW, 0);
        ctx.bezierCurveTo(halfW * 0.92, botCurve, -halfW * 0.92, botCurve, -halfW, 0);
        ctx.closePath();
      }
      ctx.fillStyle = mGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.shadowBlur = 0;
      const innerGrad = ctx.createRadialGradient(0, openH * 0.52, 2, 0, openH * 0.52, halfW * 0.85);
      innerGrad.addColorStop(0, 'rgba(6, 22, 68, 0.52)');
      innerGrad.addColorStop(1, 'rgba(6, 22, 68, 0.0)');
      ctx.fillStyle = innerGrad;
      ctx.fillRect(-halfW, -openH, w, openH * 2.2);

      if (mState.open > 0.36) {
        ctx.fillStyle = 'rgba(130, 248, 255, 0.42)';
        ctx.beginPath();
        ctx.ellipse(0, openH * 0.60, halfW * 0.42, openH * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawListeningEar(cx, cy, baseH, appear, side, time) {
    if (appear <= 0.01) return;

    const dir = side === 'right' ? 1 : -1;
    const popScale = 0.58 + 0.42 * appear;
    const earH = baseH * 0.80 * popScale;
    const earW = earH * 0.58;
    const floatY = Math.sin(time * 3.4) * 2.0;

    ctx.save();
    ctx.translate(cx, cy + floatY);
    ctx.scale(dir, 1);
    ctx.globalAlpha = clamp(appear, 0, 1);

    const earGrad = ctx.createLinearGradient(0, -earH / 2, 0, earH / 2);
    earGrad.addColorStop(0.0, '#9cf9ff');
    earGrad.addColorStop(0.5, '#29dfff');
    earGrad.addColorStop(1.0, '#0a7cff');

    ctx.shadowColor = 'rgba(0, 212, 255, 0.82)';
    ctx.shadowBlur = 16 * appear;

    ctx.beginPath();
    ctx.moveTo(-earW * 0.16, -earH * 0.38);
    ctx.bezierCurveTo(earW * 0.30, -earH * 0.66, earW * 0.92, -earH * 0.26, earW * 0.72, earH * 0.12);
    ctx.bezierCurveTo(earW * 0.62, earH * 0.32, earW * 0.44, earH * 0.56, earW * 0.06, earH * 0.54);
    ctx.bezierCurveTo(-earW * 0.22, earH * 0.52, -earW * 0.26, earH * 0.28, -earW * 0.08, earH * 0.16);
    ctx.strokeStyle = earGrad;
    ctx.lineWidth = Math.max(3.2, earH * 0.11);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 212, 255, 0.14)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-earW * 0.02, -earH * 0.18);
    ctx.bezierCurveTo(earW * 0.34, -earH * 0.32, earW * 0.46, -earH * 0.02, earW * 0.22, earH * 0.12);
    ctx.bezierCurveTo(earW * 0.08, earH * 0.18, earW * 0.12, earH * 0.30, earW * 0.02, earH * 0.33);
    ctx.strokeStyle = '#8ef6ff';
    ctx.lineWidth = Math.max(2.0, earH * 0.065);
    ctx.stroke();

    // Incoming sound wave arcs
    ctx.shadowBlur = 10 * appear;
    for (let i = 0; i < 3; i++) {
      const cycle = ((time * 1.35) + i * 0.33) % 1;
      const dist = earW * 0.85 + (1 - cycle) * (earW * 0.72);
      const waveAlpha = Math.sin(cycle * Math.PI) * 0.88 * appear;
      const arcRadius = earH * (0.20 + (1 - cycle) * 0.26);

      ctx.save();
      ctx.globalAlpha = clamp(waveAlpha, 0, 1);
      ctx.beginPath();
      ctx.arc(dist - arcRadius * 0.45, -earH * 0.02, arcRadius, -0.58, 0.58);
      ctx.strokeStyle = '#6cf2ff';
      ctx.lineWidth = Math.max(2.0, earH * 0.055);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function renderFrame(now) {
    animFrameId = requestAnimationFrame(renderFrame);
    if (!ctx || !canvas) return;
    if (document.hidden) {
      lastFrameTime = now;
      return;
    }

    const dt = Math.min(0.05, (now - lastFrameTime) / 1000 || 0.016);
    lastFrameTime = now;
    const time = now / 1000;

    ctx.clearRect(0, 0, width, height);

    // 1. Auto subtle glance when no camera tracking recently
    if (now - lastExternalLookTime > 3200) {
      idleSaccadeTimer -= dt;
      if (idleSaccadeTimer <= 0) {
        if (currentEmotion === 'thinking') {
          idleLookTarget = { x: 0.35 + (Math.random() - 0.5) * 0.18, y: -0.36 };
          idleSaccadeTimer = 1.6 + Math.random() * 1.2;
        } else if (currentEmotion === 'listening') {
          idleLookTarget = { x: listeningEarSide === 'right' ? 0.22 : -0.22, y: -0.05 };
          idleSaccadeTimer = 1.4 + Math.random() * 1.0;
        } else if (currentEmotion === 'sleepy') {
          idleLookTarget = { x: 0, y: 0.24 };
          idleSaccadeTimer = 3.0;
        } else if (currentEmotion === 'idle') {
          const lookCenter = Math.random() < 0.52;
          idleLookTarget = lookCenter
            ? { x: 0, y: 0 }
            : { x: (Math.random() - 0.5) * 0.65, y: (Math.random() - 0.5) * 0.30 };
          idleSaccadeTimer = 2.0 + Math.random() * 2.4;
        } else {
          idleLookTarget = { x: 0, y: 0 };
          idleSaccadeTimer = 2.0;
        }
      }
      targetLook.x = lerp(targetLook.x, idleLookTarget.x, Math.min(1, dt * 3));
      targetLook.y = lerp(targetLook.y, idleLookTarget.y, Math.min(1, dt * 3));
    }

    currentLook.x = lerp(currentLook.x, targetLook.x, Math.min(1, dt * 8));
    currentLook.y = lerp(currentLook.y, targetLook.y, Math.min(1, dt * 8));

    // 2. Eye emotion interpolation (with optional greeting smile overlay while speaking)
    const isGreetingSmileActive = (currentEmotion === 'speaking' && now < greetingSmileUntil);
    const visualEyeEmotion = isGreetingSmileActive ? 'happy' : currentEmotion;
    const preset = EMOTION_PRESETS[visualEyeEmotion] || EMOTION_PRESETS.idle;

    const targetLeft = { ...preset };
    const targetRight = { ...preset };

    if (visualEyeEmotion === 'confused') {
      targetLeft.tilt = -0.14;
      targetLeft.scaleY = 0.88;
      targetRight.tilt = 0.12;
      targetRight.scaleY = 1.08;
    } else if (visualEyeEmotion === 'thinking') {
      targetLeft.topLid = 0.22;
      targetRight.topLid = 0.08;
    } else if (visualEyeEmotion === 'happy') {
      targetLeft.tilt = -0.04;
      targetRight.tilt = 0.04;
    }

    const eyeSpeed = Math.min(1, dt * (visualEyeEmotion === 'surprised' ? 22 : 10));
    Object.keys(leftEye).forEach(k => {
      leftEye[k]  = lerp(leftEye[k], targetLeft[k], eyeSpeed);
      rightEye[k] = lerp(rightEye[k], targetRight[k], eyeSpeed);
    });

    // 3. Blink, Mouth & Listening Ear
    updateBlink(now, dt);
    updateMouth(now, dt);

    const isListening = currentEmotion === 'listening';
    earAppear = lerp(earAppear, isListening ? 1 : 0, Math.min(1, dt * 10));
    const targetTilt = isListening ? (listeningEarSide === 'right' ? -0.065 : 0.065) : 0;
    faceTilt = lerp(faceTilt, targetTilt, Math.min(1, dt * 8));

    // 3.5 Startled wake-up hop physics
    let wakeJumpY = 0;
    let wakeProgress = 0;
    if (wakeBurst.active) {
      wakeBurst.timer += dt;
      wakeProgress = wakeBurst.timer / wakeBurst.duration;
      if (wakeProgress >= 1) {
        wakeBurst.active = false;
      } else {
        wakeJumpY = -Math.sin(wakeProgress * Math.PI * 2.2) * Math.exp(-wakeProgress * 3.6) * (height * 0.14);
      }
    }

    // 4. Visor-optimized proportions
    const eyeBaseH = Math.min(height * 0.42, width * 0.235);
    const eyeBaseW = eyeBaseH * 1.18;
    const eyeSpacing = eyeBaseW * 1.46;

    const targetEarShift = isListening ? (listeningEarSide === 'right' ? -eyeBaseW * 0.25 : eyeBaseW * 0.25) : 0;
    faceEarShiftX = lerp(faceEarShiftX, targetEarShift, Math.min(1, dt * 8));

    const centerX = width / 2 + faceEarShiftX;
    const centerY = height * 0.43;

    const maxShiftX = Math.min(width * 0.10, eyeBaseW * 0.36);
    const maxShiftY = Math.min(height * 0.09, eyeBaseH * 0.26);

    const shiftX = currentLook.x * maxShiftX;
    const shiftY = currentLook.y * maxShiftY;
    const breathY = Math.sin(time * (currentEmotion === 'sleepy' ? 1.5 : 2.5)) * (height * 0.015);
    const pulseBoost = (currentEmotion === 'listening' || currentEmotion === 'speaking') ? (Math.sin(time * 7) * 0.5 + 0.5) : 0;

    const leftShiftX  = shiftX * (currentLook.x > 0 ? 1.08 : 0.92);
    const rightShiftX = shiftX * (currentLook.x < 0 ? 1.08 : 0.92);
    const mouthShiftX = shiftX * 0.70;

    const leftX  = centerX - eyeSpacing / 2 + leftShiftX;
    const rightX = centerX + eyeSpacing / 2 + rightShiftX;
    const eyesY  = centerY + shiftY + breathY + wakeJumpY;
    const mouthX = centerX + mouthShiftX;
    const mouthY = eyesY + eyeBaseH * 0.72;

    // 5. Subtle ambient OLED glow
    const ambientGrad = ctx.createRadialGradient(
      centerX, eyesY + eyeBaseH * 0.1, eyeBaseW * 0.1,
      centerX, eyesY + eyeBaseH * 0.1, eyeBaseW * 2.2
    );
    ambientGrad.addColorStop(0, 'rgba(0, 195, 255, 0.11)');
    ambientGrad.addColorStop(1, 'rgba(0, 195, 255, 0.0)');
    ctx.fillStyle = ambientGrad;
    ctx.fillRect(0, 0, width, height);

    // 6. Draw Eyes, Mouth & Listening Ear
    ctx.save();
    if (Math.abs(faceTilt) > 0.001) {
      ctx.translate(centerX, eyesY);
      ctx.rotate(faceTilt);
      ctx.translate(-centerX, -eyesY);
    }

    drawEye(leftX, eyesY, eyeBaseW, eyeBaseH, leftEye, blinkState.value, pulseBoost);
    drawEye(rightX, eyesY, eyeBaseW, eyeBaseH, rightEye, blinkState.value, pulseBoost);
    drawMouth(mouthX, mouthY, eyeBaseW, mouth, time);

    if (earAppear > 0.01) {
      const earMargin = Math.max(26, eyeBaseW * 0.44);
      const earX = listeningEarSide === 'right'
        ? Math.min(width - earMargin, rightX + eyeBaseW * 0.80)
        : Math.max(earMargin, leftX - eyeBaseW * 0.80);
      const earY = eyesY + eyeBaseH * 0.04;
      drawListeningEar(earX, earY, eyeBaseH, earAppear, listeningEarSide, time);
    }

    ctx.restore();

    // 7. Floating Hearts for Happy / Greeting Smile
    if ((currentEmotion === 'happy' || isGreetingSmileActive) && now - lastHeartSpawn > 440) {
      spawnHeart(rightX + eyeBaseW * 0.56, eyesY - eyeBaseH * 0.18, eyeBaseW);
      lastHeartSpawn = now;
    }

    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.life += dt;
      if (h.life >= h.maxLife) {
        hearts.splice(i, 1);
        continue;
      }
      const p = h.life / h.maxLife;
      h.x += (h.vx + Math.sin(time * 4 + h.wobbleOffset) * 10) * dt;
      h.y += h.vy * dt;
      h.alpha = p < 0.2 ? p / 0.2 : (p > 0.7 ? (1 - p) / 0.3 : 1);
      drawHeartShape(h.x, h.y, h.size, h.color, h.alpha);
    }

    // 8. Floating zzZZ for Sleepy Mode
    if (currentEmotion === 'sleepy' && now - lastZSpawn > 680) {
      const zOriginX = Math.min(width - 26, rightX + eyeBaseW * 0.46);
      const zOriginY = eyesY - eyeBaseH * 0.08;
      spawnSleepZ(zOriginX, zOriginY, eyeBaseW);
      lastZSpawn = now;
    }

    for (let i = sleepZs.length - 1; i >= 0; i--) {
      const z = sleepZs[i];
      z.life += currentEmotion === 'sleepy' ? dt : dt * (wakeBurst.active ? 6.0 : 3.8);
      if (z.life >= z.maxLife) {
        sleepZs.splice(i, 1);
        continue;
      }
      const p = z.life / z.maxLife;
      z.x += (z.vx + Math.sin(time * 2.6 + z.wobblePhase) * 7) * dt;
      z.y += z.vy * dt;
      z.alpha = p < 0.18 ? (p / 0.18) * 0.92 : (p > 0.68 ? ((1 - p) / 0.32) * 0.92 : 0.92);
      drawSleepZ(z, p);
    }

    // 9. Startled Exclamation "!" on Wake-Up
    if (wakeBurst.active) {
      const exX = Math.min(width - 22, rightX + eyeBaseW * 0.68);
      const exY = Math.max(26, eyesY - eyeBaseH * 0.24);
      drawWakeExclamation(exX, exY, eyeBaseH, wakeProgress);
    }
  }

  // ===== Public API =====
  const API = {
    setEmotion(emotion) {
      const next = normalizeEmotion(emotion);
      if (flashTimer) {
        clearTimeout(flashTimer);
        flashTimer = null;
      }
      if (next !== 'speaking') {
        greetingSmileUntil = 0;
      }
      if (next === 'sleepy' && currentEmotion !== 'sleepy') {
        zSpawnStep = 0;
        lastZSpawn = 0;
      }
      if (next === 'surprised') {
        wakeBurst.active = true;
        wakeBurst.timer = 0;
        wakeBurst.duration = 0.85;
      }
      currentEmotion = next;
      syncVisorAttribute();

      if (next === 'happy') {
        triggerBlink(false);
        const eyeBaseW = Math.min(height * 0.42, width * 0.235) * 1.18;
        spawnHeart(width / 2 + eyeBaseW * 1.15, height * 0.38, eyeBaseW);
      } else if (next === 'listening') {
        triggerBlink(false);
      }
    },

    getEmotion() {
      return currentEmotion;
    },

    wakeUp(durationMs = 850) {
      if (flashTimer) {
        clearTimeout(flashTimer);
        flashTimer = null;
      }
      wakeBurst.active = true;
      wakeBurst.timer = 0;
      wakeBurst.duration = Math.max(0.55, durationMs / 1000);
      flashReturnEmotion = 'idle';
      currentEmotion = 'surprised';
      syncVisorAttribute();

      flashTimer = setTimeout(() => {
        flashTimer = null;
        if (currentEmotion === 'surprised') {
          currentEmotion = 'idle';
          syncVisorAttribute();
          triggerBlink(true);
        }
      }, durationMs);
    },

    flashEmotion(emotion, durationMs = 2400) {
      const next = normalizeEmotion(emotion);
      const prev = (currentEmotion === 'speaking' || currentEmotion === 'listening')
        ? currentEmotion
        : 'idle';
      if (flashTimer) clearTimeout(flashTimer);
      flashReturnEmotion = prev;
      currentEmotion = next;
      syncVisorAttribute();

      if (next === 'happy') {
        const eyeBaseW = Math.min(height * 0.42, width * 0.235) * 1.18;
        spawnHeart(width / 2 + eyeBaseW * 1.15, height * 0.38, eyeBaseW);
      }

      flashTimer = setTimeout(() => {
        flashTimer = null;
        if (currentEmotion === next) {
          currentEmotion = flashReturnEmotion;
          syncVisorAttribute();
        }
      }, durationMs);
    },

    triggerGreetingSmile(durationMs = 2400) {
      greetingSmileUntil = performance.now() + durationMs;
      const eyeBaseW = Math.min(height * 0.42, width * 0.235) * 1.18;
      spawnHeart(width / 2 + eyeBaseW * 1.15, height * 0.38, eyeBaseW);
    },

    lookAt(nx, ny) {
      const x = clamp(Number(nx) || 0, -1, 1);
      const y = clamp(Number(ny) || 0, -1, 1);
      targetLook.x = x;
      targetLook.y = y;
      lastExternalLookTime = performance.now();
      lookListeners.forEach(fn => {
        try { fn(x, y); } catch (e) {}
      });
    },

    resetLook() {
      targetLook.x = 0;
      targetLook.y = 0;
      lastExternalLookTime = performance.now() - 2800;
    },

    getLookTarget() {
      return { x: targetLook.x, y: targetLook.y };
    },

    onLookChange(callback) {
      if (typeof callback === 'function') lookListeners.push(callback);
    },

    blink(isDouble = false) {
      triggerBlink(isDouble);
    },

    startTalking() {
      this.setEmotion('speaking');
    },

    stopTalking() {
      if (currentEmotion === 'speaking') {
        this.setEmotion('idle');
      }
    },

    setMouthOpen(level) {
      manualMouthOpen = level === null ? null : clamp(Number(level) || 0, 0, 1);
    },

    setMouthOnlyWhenTalking(flag) {
      mouthOnlyWhenTalking = Boolean(flag);
    },

    setListeningEarSide(side) {
      listeningEarSide = side === 'left' ? 'left' : 'right';
    }
  };

  function bindInteractions() {
    if (!canvas) return;

    // แตะหน้าน้องตอนหลับ -> สะดุ้งตื่น! / ตอนปกติ -> ยิ้มมีหัวใจ
    canvas.addEventListener('click', (e) => {
      e.stopPropagation();
      if (currentEmotion === 'sleepy') {
        API.wakeUp(850);
      } else if (currentEmotion === 'idle') {
        API.flashEmotion('happy', 1500);
      } else {
        API.blink(true);
      }
    });

    // โหมด LINE LIFF (ไม่มีกล้อง): ให้สายตาหันมองตามจุดที่แตะบนหน้าจอ 2.5 วินาทีแล้วกลับมาตรงกลาง
    if (window.IS_LIFF_MODE) {
      document.addEventListener('pointerdown', (e) => {
        const vw = window.innerWidth || 390;
        const vh = window.innerHeight || 844;
        const nx = ((e.clientX / vw) * 2 - 1) * 0.85;
        const ny = ((e.clientY / vh) * 2 - 1) * 0.65;
        API.lookAt(nx, ny);
        if (glanceResetTimer) clearTimeout(glanceResetTimer);
        glanceResetTimer = setTimeout(() => API.resetLook(), 2500);
      }, { passive: true });
    }
  }

  function init() {
    canvas = document.getElementById('nong-face-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    visorEl = canvas.closest('.avatar-container');

    resizeCanvas();
    syncVisorAttribute();
    bindInteractions();

    if (typeof ResizeObserver !== 'undefined' && visorEl) {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(visorEl);
    }
    window.addEventListener('resize', resizeCanvas);

    lastFrameTime = performance.now();
    if (!animFrameId) {
      animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  window.NongNamthangFace = API;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
