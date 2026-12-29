/**
 * Night Watch — Level Data & Layout Module
 * Defines the courtyard geometry, watch braziers, static lanterns, and patrol spawns.
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  var WORLD_W = 1280;
  var WORLD_H = 720;

  function createDefaultLevel() {
    var walls = [
      // Outer stone ramparts
      { x: 0, y: 0, w: WORLD_W, h: 28 },
      { x: 0, y: WORLD_H - 28, w: WORLD_W, h: 28 },
      { x: 0, y: 0, w: 28, h: WORLD_H },
      { x: WORLD_W - 28, y: 0, w: 28, h: WORLD_H },

      // Central watchtower pillars
      { x: 540, y: 260, w: 56, h: 200 },
      { x: 684, y: 260, w: 56, h: 200 },
      { x: 540, y: 260, w: 200, h: 36 },

      // North-west courtyard wall
      { x: 200, y: 150, w: 210, h: 32 },
      { x: 200, y: 150, w: 32, h: 170 },

      // South-west alcove
      { x: 200, y: 470, w: 32, h: 130 },
      { x: 200, y: 568, w: 220, h: 32 },

      // North-east cloister
      { x: 870, y: 150, w: 210, h: 32 },
      { x: 1048, y: 150, w: 32, h: 170 },

      // South-east bastion
      { x: 860, y: 568, w: 220, h: 32 },
      { x: 1048, y: 470, w: 32, h: 130 },

      // Low stone crates / buttresses
      { x: 420, y: 340, w: 52, h: 52 },
      { x: 808, y: 340, w: 52, h: 52 },
    ];

    var braziers = [
      { id: "NW", x: 120, y: 120, lit: false, progress: 0, radius: 18 },
      { id: "SW", x: 120, y: 600, lit: false, progress: 0, radius: 18 },
      { id: "NE", x: 1160, y: 120, lit: false, progress: 0, radius: 18 },
      { id: "SE", x: 1160, y: 600, lit: false, progress: 0, radius: 18 },
    ];

    var staticLights = [
      { x: 640, y: 360, radius: 150, color: "255, 200, 120", intensity: 0.45 },
      { x: 640, y: 96, radius: 120, color: "130, 170, 235", intensity: 0.22 },
      { x: 640, y: 624, radius: 120, color: "130, 170, 235", intensity: 0.22 },
    ];

    var enemies = [
      { x: 340, y: 260, vx: 0, vy: 0, radius: 16, speed: 92, baseSpeed: 92, stunned: 0, patrol: [{ x: 340, y: 260 }, { x: 470, y: 120 }, { x: 320, y: 420 }], targetIdx: 1 },
      { x: 940, y: 260, vx: 0, vy: 0, radius: 16, speed: 96, baseSpeed: 96, stunned: 0, patrol: [{ x: 940, y: 260 }, { x: 810, y: 120 }, { x: 960, y: 430 }], targetIdx: 1 },
      { x: 640, y: 540, vx: 0, vy: 0, radius: 16, speed: 102, baseSpeed: 102, stunned: 0, patrol: [{ x: 480, y: 540 }, { x: 800, y: 540 }], targetIdx: 1 },
    ];

    return {
      width: WORLD_W,
      height: WORLD_H,
      spawn: { x: 640, y: 360 },
      walls: walls,
      braziers: braziers,
      staticLights: staticLights,
      enemies: enemies,
    };
  }

  /**
   * Draw the stone floor, subtle flagstones, and wall geometry.
   */
  function drawLevel(ctx, level, time) {
    // Base courtyard stone
    ctx.fillStyle = "#161d2b";
    ctx.fillRect(0, 0, level.width, level.height);

    // Flagstone grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    var tile = 64;
    ctx.beginPath();
    for (var x = tile; x < level.width; x += tile) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, level.height);
    }
    for (var y = tile; y < level.height; y += tile) {
      ctx.moveTo(0, y);
      ctx.lineTo(level.width, y);
    }
    ctx.stroke();

    // Central courtyard emblem
    ctx.save();
    ctx.translate(level.width / 2, level.height / 2);
    ctx.strokeStyle = "rgba(240, 185, 90, 0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Braziers
    for (var b = 0; b < level.braziers.length; b++) {
      var bz = level.braziers[b];
      ctx.save();
      ctx.translate(bz.x, bz.y);

      // Stone base
      ctx.fillStyle = "#2b3240";
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = bz.lit ? "#f0b95a" : "#56637a";
      ctx.stroke();

      if (bz.lit) {
        var flicker = 0.85 + Math.sin(time * 9 + b * 2.1) * 0.15;
        var fireGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 13 * flicker);
        fireGrad.addColorStop(0, "#fff5cc");
        fireGrad.addColorStop(0.5, "#f59e0b");
        fireGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = fireGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 13 * flicker, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#181d26";
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.52, 0, Math.PI * 2);
        ctx.fill();

        // Interaction progress ring
        if (bz.progress > 0) {
          ctx.strokeStyle = "#f0b95a";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            bz.radius + 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * bz.progress
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Walls with top bevel and drop shadow
    for (var i = 0; i < level.walls.length; i++) {
      var w = level.walls[i];
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.fillRect(w.x + 5, w.y + 6, w.w, w.h);

      ctx.fillStyle = "#262f3f";
      ctx.fillRect(w.x, w.y, w.w, w.h);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
    }
  }

  NW.Level = {
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    createDefaultLevel: createDefaultLevel,
    drawLevel: drawLevel,
  };
})(window);
