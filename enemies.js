/**
 * Night Watch — Enemies Module
 * Classic script (file:// compatible, no ES module imports).
 *
 * Archetypes:
 * - stalker      (medium speed & HP, prowling silhouette)
 * - mothWisp     (fast drifting/weaving wing-flap creature)
 * - wardenShade  (slow heavy horned shadow brute)
 *
 * Features:
 * - Approach from distinct forest directions to raid the central campfire (480, 280)
 * - Clean circle-to-circle separation between enemies
 * - Light reaction: reveal, corner brackets, '!' marker, burn HP bar, recoil & banish
 * - Glowing eyes rendered in a post-lighting pass so they shine in darkness
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  var ARCHETYPES = {
    stalker: {
      label: "Stalker",
      radius: 11,
      speed: 58,
      maxHp: 60,
      damage: 16,
      eyeColor: "#ff5566",
      bodyColor: "#141824",
      revealColor: "#3a4566",
    },
    mothWisp: {
      label: "Moth-Wisp",
      radius: 9,
      speed: 92,
      maxHp: 35,
      damage: 10,
      eyeColor: "#7ef9ff",
      bodyColor: "#1b2638",
      revealColor: "#4889a8",
    },
    wardenShade: {
      label: "Warden Shade",
      radius: 15,
      speed: 36,
      maxHp: 115,
      damage: 24,
      eyeColor: "#ffaa33",
      bodyColor: "#0e1018",
      revealColor: "#4a3b52",
    },
  };

  function createEnemy(type, x, y, speedMult) {
    var def = ARCHETYPES[type] || ARCHETYPES.stalker;
    var mult = speedMult || 1;
    return {
      type: type,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      radius: def.radius,
      baseSpeed: def.speed * mult,
      maxHp: def.maxHp,
      hp: def.maxHp,
      damage: def.damage,
      eyeColor: def.eyeColor,
      bodyColor: def.bodyColor,
      revealColor: def.revealColor,
      revealed: false,
      burning: false,
      recoilTimer: 0,
      banished: false,
      driftPhase: Math.random() * Math.PI * 2,
      spawnX: x,
      spawnY: y,
    };
  }

  /**
   * Create a balanced wave approaching from distinct forest edges.
   */
  function createWave(levelNum) {
    var mult = 1 + ((levelNum || 1) - 1) * 0.16;
    return [
      createEnemy("stalker", 100, 120, mult),      // NW
      createEnemy("mothWisp", 860, 120, mult),     // NE
      createEnemy("wardenShade", 480, 480, mult),  // S
      createEnemy("stalker", 860, 440, mult),      // SE
      createEnemy("mothWisp", 100, 440, mult),     // SW
    ];
  }

  /**
   * Update enemy AI (campfire raid + separation), flashlight burning, recoil & banish.
   */
  function updateEnemies(enemies, player, level, dt, time) {
    var Collision = NW.Collision;
    var campfireX = 480;
    var campfireY = 280;
    var banishedCount = 0;

    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (en.banished) continue;

      if (en.recoilTimer > 0) en.recoilTimer -= dt;

      // Check flashlight cone reveal / burn
      var inBeam =
        player &&
        player.flashlightOn &&
        Collision.isPointInCone(
          player.x,
          player.y,
          player.angle,
          player.flashlightHalfFov,
          player.flashlightRange * 0.94,
          en.x,
          en.y,
          NW.Lighting ? NW.Lighting.getShadowOccluders(level.walls) : level.walls
        );

      en.revealed = inBeam;
      en.burning = inBeam;

      if (inBeam) {
        // Burn HP and apply recoil pushback away from the watchman
        en.hp -= 38 * dt;
        var rx = en.x - player.x;
        var ry = en.y - player.y;
        var rd = Math.hypot(rx, ry) || 1;
        en.x += (rx / rd) * 44 * dt;
        en.y += (ry / rd) * 44 * dt;
        en.recoilTimer = 0.16;

        if (en.hp <= 0) {
          en.hp = 0;
          en.banished = true;
          banishedCount++;
          continue;
        }
      }

      // Target: chase player if close & visible, otherwise raid the campfire
      var dPlayer = player ? Math.hypot(player.x - en.x, player.y - en.y) : Infinity;
      var tx = dPlayer < 170 ? player.x : campfireX;
      var ty = dPlayer < 170 ? player.y : campfireY;

      var dx = tx - en.x;
      var dy = ty - en.y;
      var dist = Math.hypot(dx, dy) || 1;
      var dirX = dx / dist;
      var dirY = dy / dist;

      // Moth-Wisp weaves sideways as it drifts rapidly
      if (en.type === "mothWisp") {
        var weave = Math.sin(time * 5.2 + en.driftPhase) * 0.55;
        dirX += -dirY * weave;
        dirY += dirX * weave * 0.5;
        var wLen = Math.hypot(dirX, dirY) || 1;
        dirX /= wLen;
        dirY /= wLen;
      }

      var moveSpeed = en.baseSpeed * (inBeam ? 0.35 : 1);
      en.x += dirX * moveSpeed * dt;
      en.y += dirY * moveSpeed * dt;

      // Clean separation from other enemies
      for (var j = 0; j < enemies.length; j++) {
        if (i === j || enemies[j].banished) continue;
        var other = enemies[j];
        var sx = en.x - other.x;
        var sy = en.y - other.y;
        var sd = Math.hypot(sx, sy);
        var minDist = en.radius + other.radius + 6;
        if (sd > 0.001 && sd < minDist) {
          var push = (minDist - sd) * 0.5;
          en.x += (sx / sd) * push;
          en.y += (sy / sd) * push;
        }
      }

      Collision.resolveCircleWalls(en, level.walls, level.width, level.height);
    }

    return banishedCount;
  }

  /**
   * Draw pixel-art creature bodies (under lighting layer).
   */
  function drawEnemies(ctx, enemies, time) {
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (en.banished) continue;

      var x = Math.round(en.x);
      var y = Math.round(en.y);
      var body = en.revealed ? en.revealColor : en.bodyColor;

      ctx.save();
      ctx.translate(x, y);

      if (en.type === "mothWisp") {
        var flap = Math.round(Math.sin(time * 16 + en.driftPhase) * 3);
        ctx.fillStyle = en.revealed ? "#7ef9ff" : "#24445c";
        ctx.fillRect(-13, -4 + flap, 8, 5);
        ctx.fillRect(5, -4 - flap, 8, 5);
        ctx.fillStyle = body;
        ctx.fillRect(-5, -6, 10, 12);
      } else if (en.type === "wardenShade") {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(-12, 9, 24, 6);
        ctx.fillStyle = body;
        ctx.fillRect(-12, -12, 24, 24);
        // Horns
        ctx.fillRect(-14, -16, 4, 8);
        ctx.fillRect(10, -16, 4, 8);
      } else {
        // Stalker
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(-8, 8, 16, 5);
        ctx.fillStyle = body;
        ctx.fillRect(-8, -10, 16, 18);
        ctx.fillRect(-10, -4, 4, 10);
        ctx.fillRect(6, -4, 4, 10);
      }

      ctx.restore();
    }
  }

  /**
   * Post-lighting pass: glowing eyes visible in darkness + reveal UI
   * (corner brackets, '!' marker, burn HP bar).
   */
  function drawEnemiesOverlay(ctx, enemies) {
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (en.banished) continue;

      var x = Math.round(en.x);
      var y = Math.round(en.y);

      // Glowing eyes always visible even in darkness
      ctx.fillStyle = en.eyeColor;
      ctx.fillRect(x - 4, y - 3, 2, 2);
      ctx.fillRect(x + 2, y - 3, 2, 2);

      // Light reaction overlays when revealed by the flashlight cone
      if (en.revealed) {
        var b = en.radius + 5;
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 1.5;

        // Corner brackets
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x - b, y - b + 5); ctx.lineTo(x - b, y - b); ctx.lineTo(x - b + 5, y - b);
        // Top-right
        ctx.moveTo(x + b - 5, y - b); ctx.lineTo(x + b, y - b); ctx.lineTo(x + b, y - b + 5);
        // Bottom-left
        ctx.moveTo(x - b, y + b - 5); ctx.lineTo(x - b, y + b); ctx.lineTo(x - b + 5, y + b);
        // Bottom-right
        ctx.moveTo(x + b - 5, y + b); ctx.lineTo(x + b, y + b); ctx.lineTo(x + b, y + b - 5);
        ctx.stroke();

        // '!' alert marker
        ctx.fillStyle = "#fde68a";
        ctx.fillRect(x - 1, y - b - 10, 2, 5);
        ctx.fillRect(x - 1, y - b - 4, 2, 2);

        // Burn HP bar
        var barW = 24;
        var ratio = Math.max(0, en.hp / en.maxHp);
        ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
        ctx.fillRect(x - barW / 2, y + b + 3, barW, 4);
        ctx.fillStyle = "#fb923c";
        ctx.fillRect(x - barW / 2, y + b + 3, Math.round(barW * ratio), 4);
      }
    }
  }

  NW.Enemies = {
    ARCHETYPES: ARCHETYPES,
    createEnemy: createEnemy,
    createWave: createWave,
    updateEnemies: updateEnemies,
    drawEnemies: drawEnemies,
    drawEnemiesOverlay: drawEnemiesOverlay,
  };
})(window);
