/**
 * Night Watch — Moonlit Forest Level & Backdrop Cache Module
 * Classic script (file:// compatible, no ES module imports).
 * World space: 24 × 14 tiles @ 40 px = 960 × 560 px.
 * Renders a moonlit dark-blue pixel-art forest to an offscreen backdrop cache
 * per level for fast rendering.
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  var TILE_SIZE = (NW.Collision && NW.Collision.TILE_SIZE) || 40;
  var GRID_COLS = (NW.Collision && NW.Collision.GRID_COLS) || 24;
  var GRID_ROWS = (NW.Collision && NW.Collision.GRID_ROWS) || 14;
  var WORLD_W = GRID_COLS * TILE_SIZE; // 960
  var WORLD_H = GRID_ROWS * TILE_SIZE; // 560

  // Deterministic pseudo-random generator for repeatable forest dressing
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Tile legend:
  // '.' = dark forest grass
  // 'p' = dirt footpath
  // 't' = layered pine tree (solid)
  // 'b' = mossy boulder (solid)
  // 'f' = auto-joining wooden split-rail fence (solid)
  var LEVEL_MAP_1 = [
    "ttttttttttpppppppppttttt",
    "t..f..t...p......p...t.t",
    "t..f..b...p..bb..p...f.t",
    "t..f......p......p...f.t",
    "t..ffff..pp..tt..pp..f.t",
    "t........p........p....t",
    "p..ppppp.p...pp...p.pppp",
    "t..p.....p..pppp..p....t",
    "t..p..f..p...pp...p..b.t",
    "t..b..f..pp......pp..f.t",
    "t.....f...p..tt..p...f.t",
    "t..t..f...p......p...f.t",
    "t.....b...p..pp..p.....t",
    "ttttttttttpppppppppttttt",
  ];

  var backdropCache = Object.create(null);

  function parseTileMap(rows) {
    var grid = [];
    var walls = [];
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var gRow = [];
      for (var c = 0; c < row.length; c++) {
        var ch = row[c];
        gRow.push(ch);
        if (ch === "t" || ch === "b" || ch === "f") {
          walls.push({
            x: c * TILE_SIZE,
            y: r * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            type: ch,
            col: c,
            row: r,
          });
        }
      }
      grid.push(gRow);
    }
    return { grid: grid, walls: walls };
  }

  function isFence(grid, c, r) {
    if (r < 0 || r >= grid.length || c < 0 || c >= grid[0].length) return false;
    return grid[r][c] === "f";
  }

  function drawDirtTile(ctx, x, y, rand) {
    ctx.fillStyle = "#1d2233";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    ctx.fillStyle = "#262c40";
    ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

    // Subtle packed dirt speckles
    for (var i = 0; i < 6; i++) {
      var sx = x + 4 + Math.floor(rand() * (TILE_SIZE - 10));
      var sy = y + 4 + Math.floor(rand() * (TILE_SIZE - 10));
      ctx.fillStyle = rand() > 0.5 ? "#30364f" : "#181d2b";
      ctx.fillRect(sx, sy, 4, 2);
    }
  }

  function drawGrassTile(ctx, x, y, rand) {
    ctx.fillStyle = "#0e1a2b";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Subtle moonlit turf patches
    ctx.fillStyle = "#12233a";
    ctx.fillRect(x + 4, y + 4, 14, 10);
    ctx.fillRect(x + 22, y + 20, 12, 12);

    // Grass tufts
    if (rand() < 0.75) {
      var tx = x + 6 + Math.floor(rand() * 24);
      var ty = y + 8 + Math.floor(rand() * 22);
      ctx.fillStyle = "#1c3852";
      ctx.fillRect(tx, ty + 2, 2, 4);
      ctx.fillRect(tx + 3, ty, 2, 6);
      ctx.fillRect(tx + 6, ty + 2, 2, 4);
    }

    // Wildflowers
    if (rand() < 0.22) {
      var fx = x + 8 + Math.floor(rand() * 24);
      var fy = y + 8 + Math.floor(rand() * 24);
      ctx.fillStyle = rand() > 0.5 ? "#8fb8ff" : "#e8d5a3";
      ctx.fillRect(fx, fy, 3, 3);
      ctx.fillStyle = "#1a3347";
      ctx.fillRect(fx + 1, fy + 3, 1, 3);
    }
  }

  function drawPineTree(ctx, x, y) {
    // Ground shadow
    ctx.fillStyle = "rgba(4, 8, 16, 0.55)";
    ctx.fillRect(x + 4, y + 28, 32, 10);

    // Trunk
    ctx.fillStyle = "#261c1a";
    ctx.fillRect(x + 16, y + 26, 8, 12);

    // Layered pine canopy (dark blue-teal moonlit tones)
    ctx.fillStyle = "#0f2936";
    ctx.fillRect(x + 4, y + 20, 32, 10);
    ctx.fillRect(x + 8, y + 12, 24, 10);
    ctx.fillRect(x + 12, y + 5, 16, 9);

    // Moonlit rim highlight on top/left edge
    ctx.fillStyle = "#1d4a5e";
    ctx.fillRect(x + 6, y + 20, 20, 4);
    ctx.fillRect(x + 10, y + 12, 16, 4);
    ctx.fillRect(x + 14, y + 5, 10, 4);
    ctx.fillRect(x + 18, y + 2, 4, 4);

    // Crisp pixel tip highlight
    ctx.fillStyle = "#3f7a91";
    ctx.fillRect(x + 18, y + 2, 2, 2);
    ctx.fillRect(x + 12, y + 12, 4, 2);
    ctx.fillRect(x + 8, y + 20, 4, 2);
  }

  function drawMossyBoulder(ctx, x, y) {
    // Shadow
    ctx.fillStyle = "rgba(4, 8, 16, 0.5)";
    ctx.fillRect(x + 4, y + 28, 32, 9);

    // Stone body
    ctx.fillStyle = "#2a3345";
    ctx.fillRect(x + 6, y + 12, 28, 22);
    ctx.fillRect(x + 10, y + 8, 20, 6);

    // Moonlit top bevel
    ctx.fillStyle = "#41506b";
    ctx.fillRect(x + 10, y + 8, 14, 4);
    ctx.fillRect(x + 8, y + 12, 12, 6);

    // Moss cap
    ctx.fillStyle = "#1f4d43";
    ctx.fillRect(x + 10, y + 8, 16, 4);
    ctx.fillRect(x + 6, y + 12, 10, 6);
    ctx.fillRect(x + 24, y + 12, 8, 4);
    ctx.fillStyle = "#357a68";
    ctx.fillRect(x + 12, y + 8, 8, 2);
  }

  function drawSplitRailFence(ctx, grid, c, r, x, y) {
    var left = isFence(grid, c - 1, r);
    var right = isFence(grid, c + 1, r);
    var up = isFence(grid, c, r - 1);
    var down = isFence(grid, c, r + 1);

    // Shadow
    ctx.fillStyle = "rgba(4, 8, 16, 0.45)";
    ctx.fillRect(x + 14, y + 28, 12, 6);

    // Horizontal rails (auto-joining left/right)
    if (left) {
      ctx.fillStyle = "#3c2e2a";
      ctx.fillRect(x, y + 12, 20, 4);
      ctx.fillRect(x, y + 22, 20, 4);
      ctx.fillStyle = "#5c473f";
      ctx.fillRect(x, y + 12, 20, 2);
    }
    if (right) {
      ctx.fillStyle = "#3c2e2a";
      ctx.fillRect(x + 20, y + 12, 20, 4);
      ctx.fillRect(x + 20, y + 22, 20, 4);
      ctx.fillStyle = "#5c473f";
      ctx.fillRect(x + 20, y + 12, 20, 2);
    }

    // Vertical rails (auto-joining up/down)
    if (up) {
      ctx.fillStyle = "#3c2e2a";
      ctx.fillRect(x + 17, y, 6, 20);
      ctx.fillStyle = "#5c473f";
      ctx.fillRect(x + 17, y, 2, 20);
    }
    if (down) {
      ctx.fillStyle = "#3c2e2a";
      ctx.fillRect(x + 17, y + 20, 6, 20);
      ctx.fillStyle = "#5c473f";
      ctx.fillRect(x + 17, y + 20, 2, 20);
    }

    // Center fence post
    ctx.fillStyle = "#302421";
    ctx.fillRect(x + 15, y + 8, 10, 24);
    ctx.fillStyle = "#5e4a42";
    ctx.fillRect(x + 15, y + 8, 4, 24);
    ctx.fillStyle = "#7a6357";
    ctx.fillRect(x + 15, y + 8, 10, 3);
  }

  /**
   * Build (or retrieve) the offscreen backdrop cache canvas for a level.
   */
  function buildBackdropCache(level) {
    var key = level.cacheKey || "level-1";
    if (backdropCache[key]) {
      return backdropCache[key];
    }

    var cache = document.createElement("canvas");
    cache.width = level.width;
    cache.height = level.height;
    var cctx = cache.getContext("2d");
    cctx.imageSmoothingEnabled = false;

    var rand = mulberry32(level.seed || 1337);
    var grid = level.grid;

    // Pass 1: ground tiles (dirt footpaths, grass tufts, wildflowers)
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        var ch = grid[r][c];
        var x = c * TILE_SIZE;
        var y = r * TILE_SIZE;
        if (ch === "p") {
          drawDirtTile(cctx, x, y, rand);
        } else {
          drawGrassTile(cctx, x, y, rand);
        }
      }
    }

    // Pass 2: props (layered pine trees, mossy boulders, auto-joining fences)
    for (var r2 = 0; r2 < grid.length; r2++) {
      for (var c2 = 0; c2 < grid[r2].length; c2++) {
        var ch2 = grid[r2][c2];
        var x2 = c2 * TILE_SIZE;
        var y2 = r2 * TILE_SIZE;
        if (ch2 === "t") {
          drawPineTree(cctx, x2, y2);
        } else if (ch2 === "b") {
          drawMossyBoulder(cctx, x2, y2);
        } else if (ch2 === "f") {
          drawSplitRailFence(cctx, grid, c2, r2, x2, y2);
        }
      }
    }

    // Pass 3: glowing forest mushrooms placed near trees/edges
    if (level.mushrooms) {
      for (var m = 0; m < level.mushrooms.length; m++) {
        var sh = level.mushrooms[m];
        cctx.fillStyle = "rgba(72, 224, 194, 0.22)";
        cctx.fillRect(sh.x - 4, sh.y - 4, 12, 10);
        cctx.fillStyle = "#b8f7e9";
        cctx.fillRect(sh.x + 1, sh.y + 3, 2, 4);
        cctx.fillStyle = "#48e0c2";
        cctx.fillRect(sh.x, sh.y, 4, 3);
      }
    }

    backdropCache[key] = cache;
    return cache;
  }

  function createDefaultLevel() {
    var parsed = parseTileMap(LEVEL_MAP_1);

    var braziers = [
      { id: "NW", x: 100, y: 100, lit: false, progress: 0, radius: 14 },
      { id: "SW", x: 100, y: 460, lit: false, progress: 0, radius: 14 },
      { id: "NE", x: 860, y: 100, lit: false, progress: 0, radius: 14 },
      { id: "SE", x: 860, y: 460, lit: false, progress: 0, radius: 14 },
    ];

    var staticLights = [
      { x: 480, y: 280, radius: 140, color: "255, 200, 120", intensity: 0.42 },
      { x: 480, y: 80, radius: 110, color: "130, 170, 235", intensity: 0.2 },
      { x: 480, y: 480, radius: 110, color: "130, 170, 235", intensity: 0.2 },
    ];

    var mushrooms = [
      { x: 86, y: 168 },
      { x: 260, y: 132 },
      { x: 650, y: 120 },
      { x: 780, y: 204 },
      { x: 196, y: 380 },
      { x: 380, y: 440 },
      { x: 710, y: 386 },
      { x: 860, y: 332 },
    ];

    var enemies = [
      {
        x: 260,
        y: 220,
        vx: 0,
        vy: 0,
        radius: 13,
        speed: 82,
        baseSpeed: 82,
        stunned: 0,
        patrol: [
          { x: 260, y: 220 },
          { x: 360, y: 120 },
          { x: 220, y: 340 },
        ],
        targetIdx: 1,
      },
      {
        x: 700,
        y: 220,
        vx: 0,
        vy: 0,
        radius: 13,
        speed: 86,
        baseSpeed: 86,
        stunned: 0,
        patrol: [
          { x: 700, y: 220 },
          { x: 620, y: 120 },
          { x: 740, y: 340 },
        ],
        targetIdx: 1,
      },
      {
        x: 480,
        y: 420,
        vx: 0,
        vy: 0,
        radius: 13,
        speed: 90,
        baseSpeed: 90,
        stunned: 0,
        patrol: [
          { x: 360, y: 420 },
          { x: 600, y: 420 },
        ],
        targetIdx: 1,
      },
    ];

    return {
      cacheKey: "forest-level-1",
      seed: 4207,
      width: WORLD_W,
      height: WORLD_H,
      grid: parsed.grid,
      walls: parsed.walls,
      spawn: { x: 480, y: 280 },
      braziers: braziers,
      staticLights: staticLights,
      mushrooms: mushrooms,
      enemies: enemies,
    };
  }

  /**
   * Draw the cached moonlit forest backdrop and animated braziers / mushroom glow.
   */
  function drawLevel(ctx, level, time) {
    var cache = buildBackdropCache(level);
    ctx.drawImage(cache, 0, 0);

    // Soft animated pulse on glowing mushrooms
    if (level.mushrooms) {
      for (var m = 0; m < level.mushrooms.length; m++) {
        var sh = level.mushrooms[m];
        var pulse = 0.25 + 0.15 * Math.sin(time * 3.2 + m * 1.4);
        ctx.fillStyle = "rgba(72, 224, 194, " + pulse.toFixed(3) + ")";
        ctx.fillRect(sh.x - 4, sh.y - 4, 12, 10);
      }
    }

    // Watch braziers
    for (var b = 0; b < level.braziers.length; b++) {
      var bz = level.braziers[b];
      var bx = Math.round(bz.x);
      var by = Math.round(bz.y);
      ctx.save();
      ctx.translate(bx, by);

      ctx.fillStyle = "#2b3240";
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = bz.lit ? "#f0b95a" : "#56637a";
      ctx.stroke();

      if (bz.lit) {
        var flicker = 0.85 + Math.sin(time * 9 + b * 2.1) * 0.15;
        var fireGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 11 * flicker);
        fireGrad.addColorStop(0, "#fff5cc");
        fireGrad.addColorStop(0.5, "#f59e0b");
        fireGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = fireGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 11 * flicker, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#181d26";
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();

        if (bz.progress > 0) {
          ctx.strokeStyle = "#f0b95a";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            bz.radius + 6,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * bz.progress
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  NW.Level = {
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    createDefaultLevel: createDefaultLevel,
    buildBackdropCache: buildBackdropCache,
    drawLevel: drawLevel,
  };
})(window);
