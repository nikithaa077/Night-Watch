/**
 * Night Watch — Player Watchman Module
 * Classic script (file:// compatible, no ES module imports).
 *
 * Features:
 * - Smooth normalized WASD / Arrow movement
 * - Shift sprint with stamina drain/recovery
 * - Sub-stepped circle-vs-AABB obstacle collision
 * - Directional pixel-art watchman sprite with animated states:
 *   - idle (breathing / blinking)
 *   - walking (4-frame stride / scarf sway)
 *   - defending (braced ward shield)
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  function createPlayer(x, y) {
    return {
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      radius: 13,
      speed: 145,
      sprintSpeed: 220,
      defendSpeed: 72,
      angle: -Math.PI / 2,
      facing: "down", // up | down | left | right
      health: 100,
      stamina: 100,
      flashlightOn: true,
      flashlightEnergy: 100,
      flashlightOverheated: false,
      flashlightDrainRate: 14, // % per second while ON
      flashlightRegenRate: 11, // % per second while OFF
      flashlightRange: 290,
      flashlightHalfFov: 0.42,
      state: "idle", // idle | walking | defending
      defending: false,
      animTime: 0,
      walkPhase: 0,
    };
  }

  function angleToFacing(angle) {
    var deg = (angle * 180) / Math.PI;
    if (deg >= -45 && deg < 45) return "right";
    if (deg >= 45 && deg < 135) return "down";
    if (deg >= -135 && deg < -45) return "up";
    return "left";
  }

  /**
   * Update player movement, sprint, state animation, and sub-stepped collision.
   */
  function updatePlayer(player, keys, mouse, level, dt) {
    var Collision = NW.Collision;

    player.animTime += dt;

    var mx = 0;
    var my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;

    // Ward shield blocking via C / K / Right-Click
    var defending = !!(keys["c"] || keys["k"] || keys["_ward"]);
    player.defending = defending;

    var moving = mx !== 0 || my !== 0;
    var sprinting = moving && !defending && !!keys["shift"] && player.stamina > 8;

    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - 32 * dt);
    } else if (defending) {
      player.stamina = Math.min(100, player.stamina + 8 * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + 22 * dt);
    }

    // Smooth normalized velocity
    var targetVx = 0;
    var targetVy = 0;
    if (moving) {
      var len = Math.hypot(mx, my);
      var moveSpeed = defending
        ? player.defendSpeed
        : sprinting
          ? player.sprintSpeed
          : player.speed;
      targetVx = (mx / len) * moveSpeed;
      targetVy = (my / len) * moveSpeed;
    }

    var accel = 1 - Math.exp(-16 * dt);
    player.vx += (targetVx - player.vx) * accel;
    player.vy += (targetVy - player.vy) * accel;

    // Sub-stepped obstacle collision to prevent tunneling at high speed
    var moveX = player.vx * dt;
    var moveY = player.vy * dt;
    var totalDist = Math.hypot(moveX, moveY);
    var steps = Math.max(1, Math.ceil(totalDist / 4));
    var stepX = moveX / steps;
    var stepY = moveY / steps;

    for (var s = 0; s < steps; s++) {
      player.x += stepX;
      player.y += stepY;
      Collision.resolveCircleWalls(player, level.walls, level.width, level.height);
    }

    // Facing / aim angle
    if (mouse && mouse.active) {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    } else if (moving) {
      player.angle = Math.atan2(my, mx);
    }
    player.facing = angleToFacing(player.angle);

    // Flashlight energy (0-100%), slow automatic regen, overheat lockout at 0%
    if (player.flashlightOn && !player.flashlightOverheated) {
      player.flashlightEnergy = Math.max(
        0,
        player.flashlightEnergy - player.flashlightDrainRate * dt
      );
      if (player.flashlightEnergy <= 0) {
        player.flashlightEnergy = 0;
        player.flashlightOn = false;
        player.flashlightOverheated = true;
      }
    } else {
      player.flashlightEnergy = Math.min(
        100,
        player.flashlightEnergy + player.flashlightRegenRate * dt
      );
      if (player.flashlightOverheated && player.flashlightEnergy >= 25) {
        player.flashlightOverheated = false;
      }
    }

    // State machine & animation clock
    var speedNow = Math.hypot(player.vx, player.vy);
    if (defending) {
      player.state = "defending";
    } else if (speedNow > 12) {
      player.state = "walking";
      player.walkPhase += dt * (sprinting ? 12 : 8);
    } else {
      player.state = "idle";
    }
  }

  /**
   * Draw the directional pixel-art watchman sprite at integer-aligned coords.
   */
  function drawPlayer(ctx, player, hitFlash) {
    var px = Math.round(player.x);
    var py = Math.round(player.y);

    var frame4 = Math.floor(player.walkPhase) % 4;
    var isWalking = player.state === "walking";
    var isDefending = player.state === "defending";

    // Idle breathing bob & blink
    var breathe = player.state === "idle" ? Math.round(Math.sin(player.animTime * 2.6) * 0.8) : 0;
    var blinking = player.state === "idle" && (player.animTime % 4.2) > 4.02;

    // 4-frame stride offsets
    var leftFoot = isWalking ? (frame4 === 0 ? -3 : frame4 === 2 ? 3 : 0) : 0;
    var rightFoot = isWalking ? (frame4 === 0 ? 3 : frame4 === 2 ? -3 : 0) : 0;
    var scarfSway = isWalking
      ? (frame4 === 1 ? -2 : frame4 === 3 ? 2 : 0)
      : Math.round(Math.sin(player.animTime * 2.2));

    ctx.save();
    ctx.translate(px, py);

    // Ground shadow
    ctx.fillStyle = "rgba(4, 8, 16, 0.55)";
    ctx.fillRect(-10, 8, 20, 6);

    // Flip horizontally when facing left
    var flip = player.facing === "left" ? -1 : 1;
    ctx.scale(flip, 1);

    // Boots / feet
    ctx.fillStyle = "#1e2430";
    ctx.fillRect(-7, 6 + leftFoot, 5, 5);
    ctx.fillRect(2, 6 + rightFoot, 5, 5);

    // Cloak / torso
    ctx.fillStyle = hitFlash ? "#fca5a5" : "#2d3b52";
    ctx.fillRect(-9, -6 + breathe, 18, 14);
    ctx.fillStyle = hitFlash ? "#fecaca" : "#445878";
    ctx.fillRect(-7, -4 + breathe, 14, 10);

    // Watchman scarf (trailing sway)
    ctx.fillStyle = "#c94a4a";
    ctx.fillRect(-8, -7 + breathe, 16, 4);
    ctx.fillRect(-11, -5 + breathe + scarfSway, 5, 6);

    // Head / hood
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-8, -18 + breathe, 16, 12);
    ctx.fillStyle = "#334155";
    ctx.fillRect(-6, -16 + breathe, 12, 8);

    // Face & blinking eyes (hidden when facing away / up)
    if (player.facing !== "up") {
      ctx.fillStyle = "#e2c2a2";
      ctx.fillRect(-5, -13 + breathe, 10, 6);
      if (!blinking) {
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-3, -11 + breathe, 2, 2);
        ctx.fillRect(2, -11 + breathe, 2, 2);
      } else {
        ctx.fillStyle = "#8c6d53";
        ctx.fillRect(-3, -10 + breathe, 2, 1);
        ctx.fillRect(2, -10 + breathe, 2, 1);
      }
    }

    // Lantern held on the right side
    ctx.fillStyle = player.flashlightOn ? "#f59e0b" : "#64748b";
    ctx.fillRect(8, -2 + breathe, 5, 7);
    if (player.flashlightOn) {
      ctx.fillStyle = "#fef3c7";
      ctx.fillRect(9, -1 + breathe, 3, 4);
    }

    // Braced ward shield when defending
    if (isDefending) {
      ctx.fillStyle = "#1e3a5f";
      ctx.fillRect(-13, -10, 8, 18);
      ctx.fillStyle = "#60a5fa";
      ctx.fillRect(-12, -8, 6, 14);
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(-10, -5, 2, 8);
    }

    ctx.restore();
  }

  function toggleFlashlight(player) {
    if (!player) return;
    if (player.flashlightOverheated) {
      player.flashlightOn = false;
      return;
    }
    player.flashlightOn = !player.flashlightOn;
  }

  NW.Player = {
    createPlayer: createPlayer,
    updatePlayer: updatePlayer,
    drawPlayer: drawPlayer,
    toggleFlashlight: toggleFlashlight,
  };
})(window);
