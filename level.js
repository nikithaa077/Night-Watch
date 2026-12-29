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

    // North timber archway (spanning the north entrance into the clearing)
    drawTimberArchway(cctx, 420, 40);

    // Central campsite clearing props
    drawCanvasTent(cctx, 356, 214);
    drawLogBench(cctx, 428, 306, true);
    drawLogBench(cctx, 514, 248, false);
    drawWoodpile(cctx, 578, 224);
    drawSupplyCrate(cctx, 576, 308);
    drawCampfireBase(cctx, 480, 280);

    backdropCache[key] = cache;
    return cache;
  }

  function drawTimberArchway(ctx, x, y) {
    // Ground shadows
    ctx.fillStyle = "rgba(4, 8, 16, 0.5)";
    ctx.fillRect(x - 2, y + 40, 14, 8);
    ctx.fillRect(x + 108, y + 40, 14, 8);

    // Left & right timber posts
    ctx.fillStyle = "#3b281e";
    ctx.fillRect(x, y + 6, 10, 40);
    ctx.fillRect(x + 110, y + 6, 10, 40);
    ctx.fillStyle = "#5c3f30";
    ctx.fillRect(x + 2, y + 6, 4, 40);
    ctx.fillRect(x + 112, y + 6, 4, 40);

    // Crossbeam
    ctx.fillStyle = "#2f2018";
    ctx.fillRect(x - 6, y, 132, 10);
    ctx.fillStyle = "#6e4c3a";
    ctx.fillRect(x - 4, y + 2, 128, 4);

    // Lanterns hanging on either side
    ctx.fillStyle = "#f0b95a";
    ctx.fillRect(x + 16, y + 10, 4, 5);
    ctx.fillRect(x + 100, y + 10, 4, 5);
  }

  function drawCanvasTent(ctx, x, y) {
    // Shadow
    ctx.fillStyle = "rgba(4, 8, 16, 0.48)";
    ctx.fillRect(x + 4, y + 38, 48, 8);

    // Canvas A-frame body
    ctx.fillStyle = "#59606e";
    ctx.fillRect(x + 4, y + 14, 44, 26);
    ctx.fillStyle = "#7a8394";
    ctx.fillRect(x + 8, y + 8, 36, 10);
    ctx.fillStyle = "#95a0b2";
    ctx.fillRect(x + 14, y + 4, 24, 6);

    // Dark interior opening
    ctx.fillStyle = "#171d29";
    ctx.fillRect(x + 20, y + 22, 12, 18);

    // Ridge pole & guy lines
    ctx.fillStyle = "#3b281e";
    ctx.fillRect(x + 24, y + 2, 4, 20);
    ctx.fillStyle = "#2c3442";
    ctx.fillRect(x, y + 38, 4, 4);
    ctx.fillRect(x + 48, y + 38, 4, 4);
  }

  function drawLogBench(ctx, x, y, horizontal) {
    ctx.fillStyle = "rgba(4, 8, 16, 0.42)";
    if (horizontal) {
      ctx.fillRect(x + 2, y + 8, 38, 5);
      ctx.fillStyle = "#4d3426";
      ctx.fillRect(x, y, 40, 9);
      ctx.fillStyle = "#73503c";
      ctx.fillRect(x + 2, y + 1, 36, 3);
      // Cut end grain
      ctx.fillStyle = "#9c785c";
      ctx.fillRect(x, y + 2, 3, 5);
      ctx.fillRect(x + 37, y + 2, 3, 5);
    } else {
      ctx.fillRect(x + 2, y + 32, 9, 5);
      ctx.fillStyle = "#4d3426";
      ctx.fillRect(x, y, 10, 34);
      ctx.fillStyle = "#73503c";
      ctx.fillRect(x + 2, y + 2, 3, 30);
    }
  }

  function drawWoodpile(ctx, x, y) {
    ctx.fillStyle = "rgba(4, 8, 16, 0.42)";
    ctx.fillRect(x + 2, y + 18, 28, 5);

    // Stacked split logs
    var rows = [
      { dy: 10, count: 4 },
      { dy: 5, count: 3 },
      { dy: 0, count: 2 },
    ];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var startX = x + i * 3;
      for (var j = 0; j < r.count; j++) {
        ctx.fillStyle = "#4a3225";
        ctx.fillRect(startX + j * 7, y + r.dy, 6, 6);
        ctx.fillStyle = "#9c785c";
        ctx.fillRect(startX + j * 7 + 1, y + r.dy + 1, 4, 4);
      }
    }
  }

  function drawSupplyCrate(ctx, x, y) {
    ctx.fillStyle = "rgba(4, 8, 16, 0.45)";
    ctx.fillRect(x + 3, y + 18, 22, 5);

    ctx.fillStyle = "#5c422c";
    ctx.fillRect(x, y, 22, 20);
    ctx.fillStyle = "#7d5b3e";
    ctx.fillRect(x + 2, y + 2, 18, 16);

    // Cross braces
    ctx.fillStyle = "#473221";
    ctx.fillRect(x, y + 9, 22, 2);
    ctx.fillRect(x + 10, y, 2, 20);
    ctx.strokeStyle = "#332317";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, 21, 19);
  }

  function drawCampfireBase(ctx, cx, cy) {
    // Ash bed
    ctx.fillStyle = "#232630";
    ctx.fillRect(cx - 10, cy - 8, 20, 16);

    // Ring of stones
    var stones = [
      [-12, -4], [-10, -10], [-3, -12], [5, -12], [11, -8],
      [12, 0], [10, 7], [3, 10], [-5, 10], [-11, 5],
    ];
    for (var i = 0; i < stones.length; i++) {
      var sx = cx + stones[i][0];
      var sy = cy + stones[i][1];
      ctx.fillStyle = "#3a4559";
      ctx.fillRect(sx - 3, sy - 3, 6, 5);
      ctx.fillStyle = "#627391";
      ctx.fillRect(sx - 2, sy - 2, 3, 2);
    }

    // Crossed logs
    ctx.fillStyle = "#4a2e1f";
    ctx.fillRect(cx - 8, cy - 2, 16, 4);
    ctx.fillRect(cx - 2, cy - 7, 4, 14);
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

    var briars = [
      { x: 290, y: 150, radius: 22 },
      { x: 660, y: 160, radius: 22 },
      { x: 290, y: 410, radius: 22 },
      { x: 670, y: 410, radius: 22 },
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
      briars: briars,
      enemies: enemies,
    };
  }

  /**
   * Draw the cached moonlit forest backdrop and animated braziers / mushroom glow.
   */
  function drawLevel(ctx, level, time) {
    var cache = buildBackdropCache(level);
    ctx.drawImage(cache, 0, 0);

    // Static pixel-art shadow briar thorn patches (gently slow movement, no instant damage)
    if (level.briars) {
      for (var br = 0; br < level.briars.length; br++) {
        var bPatch = level.briars[br];
        var bpx = Math.round(bPatch.x);
        var bpy = Math.round(bPatch.y);
        var r = bPatch.radius;
        ctx.fillStyle = "rgba(38, 22, 48, 0.72)";
        ctx.fillRect(bpx - r, bpy - r + 4, r * 2, r * 2 - 8);
        ctx.fillRect(bpx - r + 4, bpy - r, r * 2 - 8, r * 2);
        ctx.fillStyle = "#4c2c5e";
        ctx.fillRect(bpx - r + 5, bpy - 2, r * 2 - 10, 3);
        ctx.fillRect(bpx - 2, bpy - r + 5, 3, r * 2 - 10);
        // Tiny thorn pixels
        ctx.fillStyle = "#7c5295";
        ctx.fillRect(bpx - 8, bpy - 6, 2, 2);
        ctx.fillRect(bpx + 6, bpy - 8, 2, 2);
        ctx.fillRect(bpx - 4, bpy + 7, 2, 2);
        ctx.fillRect(bpx + 7, bpy + 5, 2, 2);
      }
    }

    // Soft animated pulse on glowing mushrooms
    if (level.mushrooms) {
      for (var m = 0; m < level.mushrooms.length; m++) {
        var sh = level.mushrooms[m];
        var pulse = 0.25 + 0.15 * Math.sin(time * 3.2 + m * 1.4);
        ctx.fillStyle = "rgba(72, 224, 194, " + pulse.toFixed(3) + ")";
        ctx.fillRect(sh.x - 4, sh.y - 4, 12, 10);
      }
    }

    // Animated pixel grass tufts swaying in the night breeze
    var tufts = [
      [184, 196], [244, 300], [320, 380], [640, 210],
      [690, 340], [740, 150], [150, 400], [820, 390],
    ];
    for (var t = 0; t < tufts.length; t++) {
      var gx = tufts[t][0];
      var gy = tufts[t][1];
      var sway = Math.round(Math.sin(time * 2.8 + t * 1.3));
      ctx.fillStyle = "#224a63";
      ctx.fillRect(gx, gy + 2, 2, 4);
      ctx.fillRect(gx + 3 + sway, gy, 2, 6);
      ctx.fillRect(gx + 6, gy + 2, 2, 4);
    }

    // Central campfire animated flame, scaled by fuel level (0-100)
    var fuelRatio = level.campFuel !== undefined ? Math.max(0.1, level.campFuel / 100) : 1;
    var cfx = 480;
    var cfy = 280;
    var flickerH = Math.round(Math.sin(time * 12) * 2 * fuelRatio);
    var glowHalf = Math.round(10 + 10 * fuelRatio);
    ctx.fillStyle = "rgba(255, 160, 60, " + (0.08 + 0.16 * fuelRatio).toFixed(3) + ")";
    ctx.fillRect(cfx - glowHalf, cfy - glowHalf, glowHalf * 2, glowHalf * 2);
    ctx.fillStyle = "#ea580c";
    ctx.fillRect(cfx - 5, cfy - Math.round(6 * fuelRatio) - flickerH, 10, Math.round(10 * fuelRatio) + flickerH);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(cfx - 3, cfy - Math.round(4 * fuelRatio) - flickerH, 6, Math.round(7 * fuelRatio) + flickerH);
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(cfx - 1, cfy - 2, 2, 4);

    // Smoke puffs drifting upward
    for (var s = 0; s < 4; s++) {
      var sp = (time * 0.42 + s * 0.25) % 1;
      var smx = Math.round(cfx + Math.sin(time * 1.6 + s * 2) * (6 + sp * 10));
      var smy = Math.round(cfy - 10 - sp * 42);
      var size = Math.round(4 + sp * 6);
      var alpha = (1 - sp) * 0.24;
      ctx.fillStyle = "rgba(180, 195, 215, " + alpha.toFixed(3) + ")";
      ctx.fillRect(smx - Math.floor(size / 2), smy - Math.floor(size / 2), size, size);
    }

    // Rising embers
    for (var e = 0; e < 6; e++) {
      var ep = (time * 0.85 + e * 0.17) % 1;
      var emx = Math.round(cfx + Math.sin(time * 4 + e * 1.9) * 9);
      var emy = Math.round(cfy - 6 - ep * 36);
      var ea = 1 - ep;
      ctx.fillStyle = "rgba(255, 210, 90, " + ea.toFixed(3) + ")";
      ctx.fillRect(emx, emy, 2, 2);
    }

    // Drifting fireflies across the forest clearing
    for (var f = 0; f < 10; f++) {
      var fx = Math.round(280 + ((f * 73) % 400) + Math.sin(time * 0.9 + f * 2.1) * 26);
      var fy = Math.round(120 + ((f * 59) % 320) + Math.cos(time * 1.1 + f * 1.7) * 20);
      var fa = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 3.5 + f * 2.7));
      ctx.fillStyle = "rgba(190, 255, 140, " + fa.toFixed(3) + ")";
      ctx.fillRect(fx, fy, 2, 2);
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
