/**
 * Night Watch — Dynamic 2D Lighting, Raycast Shadows & Additive Bloom Module
 * Classic script (file:// compatible, no ES module imports).
 *
 * Uses:
 * - Offscreen darkness buffer (destination-out cutouts)
 * - Offscreen additive bloom buffer (lighter composite)
 * - Pre-allocated Float32Array raycast fans
 * - Shadow filtering: trees ('t') and boulders ('b') cast shadows,
 *   while wooden split-rail fences ('f') let warm light spill over them.
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  function createLighting(width, height) {
    var darkCanvas = document.createElement("canvas");
    darkCanvas.width = width;
    darkCanvas.height = height;

    var bloomCanvas = document.createElement("canvas");
    bloomCanvas.width = width;
    bloomCanvas.height = height;

    var fanRays = 64;
    var coneRays = 48;

    return {
      canvas: darkCanvas,
      ctx: darkCanvas.getContext("2d"),
      bloomCanvas: bloomCanvas,
      bloomCtx: bloomCanvas.getContext("2d"),
      width: width,
      height: height,
      ambientAlpha: 0.84,
      fanRays: fanRays,
      coneRays: coneRays,
      // Pre-allocated Float32Array buffers (x, y pairs -> length = (rays + 1) * 2)
      fanPoints: new Float32Array((fanRays + 1) * 2),
      conePoints: new Float32Array((coneRays + 1) * 2),
    };
  }

  /**
   * Filter walls to only opaque light blockers (trees 't' and boulders 'b').
   * Wooden fences ('f') are skipped so warm campfire/lantern light spills over them.
   */
  function getShadowOccluders(walls) {
    var occluders = [];
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      if (w.type !== "f") {
        occluders.push(w);
      }
    }
    return occluders;
  }

  /**
   * Cast a 360-degree raycast fan into a pre-allocated Float32Array.
   */
  function computeRadialFan(ox, oy, radius, occluders, outBuffer, rayCount) {
    var Collision = NW.Collision;
    var step = (Math.PI * 2) / rayCount;
    for (var i = 0; i <= rayCount; i++) {
      var angle = i * step;
      var dist = Collision.castRay(ox, oy, angle, radius, occluders);
      var idx = i * 2;
      outBuffer[idx] = ox + Math.cos(angle) * dist;
      outBuffer[idx + 1] = oy + Math.sin(angle) * dist;
    }
  }

  /**
   * Cast a directional flashlight cone fan into a pre-allocated Float32Array.
   */
  function computeConeFan(ox, oy, facingAngle, halfFov, range, occluders, outBuffer, rayCount) {
    var Collision = NW.Collision;
    var start = facingAngle - halfFov;
    var step = (halfFov * 2) / rayCount;
    for (var i = 0; i <= rayCount; i++) {
      var angle = start + i * step;
      var dist = Collision.castRay(ox, oy, angle, range, occluders);
      var idx = i * 2;
      outBuffer[idx] = ox + Math.cos(angle) * dist;
      outBuffer[idx + 1] = oy + Math.sin(angle) * dist;
    }
  }

  function traceFanPolygon(ctx, ox, oy, points, rayCount) {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    for (var i = 0; i <= rayCount; i++) {
      var idx = i * 2;
      ctx.lineTo(points[idx], points[idx + 1]);
    }
    ctx.closePath();
  }

  function punchShadowedLight(dctx, bctx, x, y, radius, colorRgb, bloomAlpha, occluders, lighting) {
    computeRadialFan(x, y, radius, occluders, lighting.fanPoints, lighting.fanRays);

    // Cut out darkness with raycasted shadows
    dctx.save();
    traceFanPolygon(dctx, x, y, lighting.fanPoints, lighting.fanRays);
    var dGrad = dctx.createRadialGradient(x, y, 4, x, y, radius);
    dGrad.addColorStop(0, "rgba(0,0,0,1)");
    dGrad.addColorStop(0.55, "rgba(0,0,0,0.68)");
    dGrad.addColorStop(1, "rgba(0,0,0,0)");
    dctx.fillStyle = dGrad;
    dctx.fill();
    dctx.restore();

    // Warm/cool additive bloom clipped to the same visibility fan
    if (bloomAlpha > 0) {
      bctx.save();
      traceFanPolygon(bctx, x, y, lighting.fanPoints, lighting.fanRays);
      var bGrad = bctx.createRadialGradient(x, y, 2, x, y, radius);
      bGrad.addColorStop(0, "rgba(" + colorRgb + "," + bloomAlpha + ")");
      bGrad.addColorStop(0.5, "rgba(" + colorRgb + "," + (bloomAlpha * 0.42).toFixed(3) + ")");
      bGrad.addColorStop(1, "rgba(" + colorRgb + ",0)");
      bctx.fillStyle = bGrad;
      bctx.fill();
      bctx.restore();
    }
  }

  /**
   * Render the darkness buffer and additive bloom buffer onto the main context.
   */
  function renderLighting(mainCtx, lighting, level, player, time) {
    var dctx = lighting.ctx;
    var bctx = lighting.bloomCtx;
    var w = lighting.width;
    var h = lighting.height;

    // Trees & boulders block light; wooden fences ('f') let warm light spill over
    var occluders = getShadowOccluders(level.walls);

    // Reset darkness buffer
    dctx.globalCompositeOperation = "source-over";
    dctx.clearRect(0, 0, w, h);
    dctx.fillStyle = "rgba(4, 8, 18, " + lighting.ambientAlpha + ")";
    dctx.fillRect(0, 0, w, h);
    dctx.globalCompositeOperation = "destination-out";

    // Reset additive bloom buffer
    bctx.globalCompositeOperation = "source-over";
    bctx.clearRect(0, 0, w, h);
    bctx.globalCompositeOperation = "lighter";

    // Personal watchman lantern glow
    var pFlicker = 1 + Math.sin(time * 6.5) * 0.03;
    punchShadowedLight(
      dctx,
      bctx,
      player.x,
      player.y,
      115 * pFlicker,
      "255, 196, 118",
      0.16,
      occluders,
      lighting
    );

    // Static campsite/courtyard lights (warm orange campfire & archway lanterns)
    for (var i = 0; i < level.staticLights.length; i++) {
      var sl = level.staticLights[i];
      var sFlicker = 1 + Math.sin(time * 5.1 + i * 1.7) * 0.05;
      var color = sl.color || "255, 170, 90";
      var intensity = sl.intensity !== undefined ? sl.intensity : 0.25;
      punchShadowedLight(
        dctx,
        bctx,
        sl.x,
        sl.y,
        sl.radius * sFlicker,
        color,
        intensity * 0.55,
        occluders,
        lighting
      );
    }

    // Watch braziers
    for (var b = 0; b < level.braziers.length; b++) {
      var bz = level.braziers[b];
      if (bz.lit) {
        var bFlicker = 1 + Math.sin(time * 8 + b * 2.4) * 0.06;
        punchShadowedLight(
          dctx,
          bctx,
          bz.x,
          bz.y,
          210 * bFlicker,
          "255, 165, 70",
          0.32,
          occluders,
          lighting
        );
      } else {
        punchShadowedLight(
          dctx,
          bctx,
          bz.x,
          bz.y,
          50,
          "130, 170, 235",
          0.08,
          occluders,
          lighting
        );
      }
    }

    // Raycasted flashlight cone (using pre-allocated Float32Array)
    if (player.flashlightOn) {
      var range = player.flashlightRange;
      var halfFov = player.flashlightHalfFov;
      computeConeFan(
        player.x,
        player.y,
        player.angle,
        halfFov,
        range,
        occluders,
        lighting.conePoints,
        lighting.coneRays
      );

      dctx.save();
      traceFanPolygon(dctx, player.x, player.y, lighting.conePoints, lighting.coneRays);
      var beamGrad = dctx.createRadialGradient(
        player.x,
        player.y,
        10,
        player.x,
        player.y,
        range
      );
      beamGrad.addColorStop(0, "rgba(0,0,0,1)");
      beamGrad.addColorStop(0.72, "rgba(0,0,0,0.88)");
      beamGrad.addColorStop(1, "rgba(0,0,0,0)");
      dctx.fillStyle = beamGrad;
      dctx.fill();
      dctx.restore();

      bctx.save();
      traceFanPolygon(bctx, player.x, player.y, lighting.conePoints, lighting.coneRays);
      var bloomBeam = bctx.createRadialGradient(
        player.x,
        player.y,
        8,
        player.x,
        player.y,
        range * 0.85
      );
      bloomBeam.addColorStop(0, "rgba(255, 224, 150, 0.22)");
      bloomBeam.addColorStop(1, "rgba(255, 190, 100, 0)");
      bctx.fillStyle = bloomBeam;
      bctx.fill();
      bctx.restore();
    }

    // Composite darkness buffer then additive bloom buffer onto main context
    mainCtx.save();
    mainCtx.globalCompositeOperation = "source-over";
    mainCtx.drawImage(lighting.canvas, 0, 0);
    mainCtx.globalCompositeOperation = "lighter";
    mainCtx.drawImage(lighting.bloomCanvas, 0, 0);

    // Visible raycast cone boundary rays along the left and right edges of the beam
    if (player.flashlightOn) {
      var pts = lighting.conePoints;
      var lastIdx = lighting.coneRays * 2;
      mainCtx.strokeStyle = "rgba(255, 226, 150, 0.42)";
      mainCtx.lineWidth = 1;
      mainCtx.beginPath();
      mainCtx.moveTo(player.x, player.y);
      mainCtx.lineTo(pts[0], pts[1]);
      mainCtx.moveTo(player.x, player.y);
      mainCtx.lineTo(pts[lastIdx], pts[lastIdx + 1]);
      mainCtx.stroke();
    }

    mainCtx.restore();
  }

  NW.Lighting = {
    createLighting: createLighting,
    getShadowOccluders: getShadowOccluders,
    renderLighting: renderLighting,
  };
})(window);
