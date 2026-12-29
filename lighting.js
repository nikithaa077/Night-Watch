/**
 * Night Watch — Dynamic 2D Lighting & Shadow Cone Module
 * Uses an offscreen darkness canvas with destination-out radial cutouts
 * and a raycasted flashlight polygon clipped against level walls.
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  function createLighting(width, height) {
    var canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return {
      canvas: canvas,
      ctx: canvas.getContext("2d"),
      width: width,
      height: height,
      ambientAlpha: 0.86,
      rayCount: 44,
    };
  }

  function punchRadialLight(lctx, x, y, radius, strength) {
    if (radius <= 0 || strength <= 0) return;
    var g = lctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, "rgba(0,0,0," + Math.min(1, strength) + ")");
    g.addColorStop(0.55, "rgba(0,0,0," + Math.min(1, strength * 0.55) + ")");
    g.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, radius, 0, Math.PI * 2);
    lctx.fill();
  }

  /**
   * Render the darkness layer and punch out static lights, lit braziers,
   * the watchman's personal glow, and the raycasted flashlight beam.
   */
  function renderLighting(mainCtx, lighting, level, player, time) {
    var lctx = lighting.ctx;
    var w = lighting.width;
    var h = lighting.height;
    var Collision = NW.Collision;

    lctx.globalCompositeOperation = "source-over";
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = "rgba(4, 7, 14, " + lighting.ambientAlpha + ")";
    lctx.fillRect(0, 0, w, h);

    lctx.globalCompositeOperation = "destination-out";

    // Personal lantern aura around player
    var personalFlicker = 1 + Math.sin(time * 6.5) * 0.03;
    punchRadialLight(lctx, player.x, player.y, 115 * personalFlicker, 0.92);

    // Static courtyard fixtures
    for (var i = 0; i < level.staticLights.length; i++) {
      var sl = level.staticLights[i];
      var sFlicker = 1 + Math.sin(time * 4.2 + i * 1.7) * 0.04;
      punchRadialLight(lctx, sl.x, sl.y, sl.radius * sFlicker, 0.85);
    }

    // Lit watch braziers
    for (var b = 0; b < level.braziers.length; b++) {
      var bz = level.braziers[b];
      if (bz.lit) {
        var bFlicker = 1 + Math.sin(time * 8 + b * 2.4) * 0.06;
        punchRadialLight(lctx, bz.x, bz.y, 240 * bFlicker, 0.98);
      } else {
        punchRadialLight(lctx, bz.x, bz.y, 52, 0.35);
      }
    }

    // Raycasted flashlight cone
    if (player.flashlightOn) {
      var range = player.flashlightRange;
      var halfFov = player.flashlightHalfFov;
      var startAngle = player.angle - halfFov;
      var step = (halfFov * 2) / lighting.rayCount;

      lctx.save();
      lctx.beginPath();
      lctx.moveTo(player.x, player.y);
      for (var r = 0; r <= lighting.rayCount; r++) {
        var a = startAngle + step * r;
        var dist = Collision.castRay(player.x, player.y, a, range, level.walls);
        lctx.lineTo(player.x + Math.cos(a) * dist, player.y + Math.sin(a) * dist);
      }
      lctx.closePath();

      var beamGrad = lctx.createRadialGradient(
        player.x,
        player.y,
        12,
        player.x,
        player.y,
        range
      );
      beamGrad.addColorStop(0, "rgba(0,0,0,1)");
      beamGrad.addColorStop(0.7, "rgba(0,0,0,0.88)");
      beamGrad.addColorStop(1, "rgba(0,0,0,0)");
      lctx.fillStyle = beamGrad;
      lctx.fill();
      lctx.restore();
    }

    // Composite darkness onto main canvas
    mainCtx.drawImage(lighting.canvas, 0, 0);

    // Subtle warm additive tint inside the flashlight cone
    if (player.flashlightOn) {
      mainCtx.save();
      mainCtx.globalCompositeOperation = "lighter";
      var glow = mainCtx.createRadialGradient(
        player.x,
        player.y,
        10,
        player.x,
        player.y,
        player.flashlightRange * 0.72
      );
      glow.addColorStop(0, "rgba(255, 224, 150, 0.14)");
      glow.addColorStop(1, "rgba(255, 200, 100, 0)");
      mainCtx.fillStyle = glow;
      mainCtx.beginPath();
      mainCtx.moveTo(player.x, player.y);
      mainCtx.arc(
        player.x,
        player.y,
        player.flashlightRange * 0.72,
        player.angle - player.flashlightHalfFov,
        player.angle + player.flashlightHalfFov
      );
      mainCtx.closePath();
      mainCtx.fill();
      mainCtx.restore();
    }
  }

  NW.Lighting = {
    createLighting: createLighting,
    renderLighting: renderLighting,
  };
})(window);
