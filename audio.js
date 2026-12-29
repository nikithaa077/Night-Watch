/**
 * Night Watch — Procedural Web Audio API Sound Effects Module
 * Classic script (file:// compatible, zero external audio assets).
 *
 * Includes:
 * - Ambient campfire crackle, night wind, and soft rain loop
 * - Footsteps, enemy banish/hit cues, and defence (flare/shield) SFX
 * - Working mute toggle
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  var ctx = null;
  var masterGain = null;
  var ambientStarted = false;
  var muted = false;
  var stepTimer = 0;

  function ensureContext() {
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.4;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    if (!ambientStarted) {
      startAmbience();
      ambientStarted = true;
    }
    return ctx;
  }

  function createNoiseBuffer(seconds) {
    var length = Math.floor(ctx.sampleRate * seconds);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function startAmbience() {
    var noise = createNoiseBuffer(2);

    // Night wind (lowpass filtered noise)
    var windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 260;
    var windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // Soft rain (bandpass filtered noise)
    var rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noise;
    rainSrc.loop = true;
    var rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1800;
    var rainGain = ctx.createGain();
    rainGain.gain.value = 0.035;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // Campfire warm crackle (periodic tiny bursts)
    setInterval(function () {
      if (!ctx || muted || ctx.state !== "running") return;
      if (Math.random() > 0.45) return;
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140 + Math.random() * 220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.04);
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }, 180);
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : 0.4, ctx.currentTime);
    }
  }

  function playFootstep(dt, moving, sprinting) {
    if (!moving) {
      stepTimer = 0;
      return;
    }
    stepTimer -= dt;
    if (stepTimer > 0) return;
    stepTimer = sprinting ? 0.24 : 0.36;

    var c = ensureContext();
    if (!c || muted) return;
    var now = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.06);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  function playEnemyBanish() {
    var c = ensureContext();
    if (!c || muted) return;
    var now = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.25);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  function playDefence() {
    var c = ensureContext();
    if (!c || muted) return;
    var now = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  NW.Audio = {
    unlock: ensureContext,
    setMuted: setMuted,
    playFootstep: playFootstep,
    playEnemyBanish: playEnemyBanish,
    playDefence: playDefence,
  };
})(window);
