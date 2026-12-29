/**
 * Night Watch — Collision, Raycasting & Visibility Module
 * World grid: 24 × 14 tiles @ 40 px = 960 × 560 px.
 * Classic script (file:// compatible, no ES module imports).
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  // World constants (24 × 14 @ 40 px = 960 × 560)
  var TILE_SIZE = 40;
  var GRID_COLS = 24;
  var GRID_ROWS = 14;
  var WORLD_W = GRID_COLS * TILE_SIZE; // 960
  var WORLD_H = GRID_ROWS * TILE_SIZE; // 560

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function normalizeAngle(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  function distSq(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return dx * dx + dy * dy;
  }

  /**
   * Clamp a circular entity inside the playable canvas boundaries.
   */
  function clampToWorld(entity, worldW, worldH) {
    var w = worldW !== undefined ? worldW : WORLD_W;
    var h = worldH !== undefined ? worldH : WORLD_H;
    var r = entity.radius || 0;
    entity.x = clamp(entity.x, r, w - r);
    entity.y = clamp(entity.y, r, h - r);
    return entity;
  }

  /**
   * Circle vs axis-aligned bounding box (AABB) overlap test.
   */
  function circleIntersectsRect(cx, cy, r, rect) {
    var closestX = clamp(cx, rect.x, rect.x + rect.w);
    var closestY = clamp(cy, rect.y, rect.y + rect.h);
    return distSq(cx, cy, closestX, closestY) < r * r;
  }

  /**
   * Circle vs circle overlap test.
   */
  function circleIntersectsCircle(ax, ay, ar, bx, by, br) {
    var sum = ar + br;
    return distSq(ax, ay, bx, by) < sum * sum;
  }

  /**
   * Resolve a circular entity against wall AABBs with smooth wall sliding
   * and clamp it within the world bounds.
   */
  function resolveCircleWalls(entity, walls, worldW, worldH) {
    var w = worldW !== undefined ? worldW : WORLD_W;
    var h = worldH !== undefined ? worldH : WORLD_H;
    var r = entity.radius || 0;

    clampToWorld(entity, w, h);

    // Two relaxation passes keep sliding smooth inside corners
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < walls.length; i++) {
        var rect = walls[i];
        var closestX = clamp(entity.x, rect.x, rect.x + rect.w);
        var closestY = clamp(entity.y, rect.y, rect.y + rect.h);
        var dx = entity.x - closestX;
        var dy = entity.y - closestY;
        var d2 = dx * dx + dy * dy;

        if (d2 < r * r) {
          if (d2 > 1e-6) {
            var d = Math.sqrt(d2);
            var push = r - d;
            entity.x += (dx / d) * push;
            entity.y += (dy / d) * push;
          } else {
            // Center is inside the rect; push out along the shallowest axis
            var left = entity.x - rect.x;
            var right = rect.x + rect.w - entity.x;
            var top = entity.y - rect.y;
            var bottom = rect.y + rect.h - entity.y;
            var minPen = Math.min(left, right, top, bottom);
            if (minPen === left) entity.x = rect.x - r;
            else if (minPen === right) entity.x = rect.x + rect.w + r;
            else if (minPen === top) entity.y = rect.y - r;
            else entity.y = rect.y + rect.h + r;
          }
        }
      }
      clampToWorld(entity, w, h);
    }

    return entity;
  }

  /**
   * Slab-method ray-vs-AABB intersection.
   * Ray starts at (ox, oy) with unit direction (dx, dy) and max length maxDist.
   * Returns hit distance t in [0, maxDist], or null if there is no intersection.
   */
  function rayRectIntersect(ox, oy, dx, dy, maxDist, rect) {
    var invX = Math.abs(dx) > 1e-8 ? 1 / dx : Infinity;
    var invY = Math.abs(dy) > 1e-8 ? 1 / dy : Infinity;

    var t1 = (rect.x - ox) * invX;
    var t2 = (rect.x + rect.w - ox) * invX;
    var t3 = (rect.y - oy) * invY;
    var t4 = (rect.y + rect.h - oy) * invY;

    var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax < 0 || tmin > tmax || tmin > maxDist) {
      return null;
    }
    var t = tmin >= 0 ? tmin : tmax;
    return t <= maxDist ? t : null;
  }

  /**
   * Cast a ray from (ox, oy) at angle (radians) up to maxDist against all walls.
   * Returns the nearest hit distance <= maxDist.
   */
  function castRay(ox, oy, angle, maxDist, walls) {
    var dx = Math.cos(angle);
    var dy = Math.sin(angle);
    var best = maxDist;

    for (var i = 0; i < walls.length; i++) {
      var hit = rayRectIntersect(ox, oy, dx, dy, best, walls[i]);
      if (hit !== null && hit < best) {
        best = hit;
      }
    }
    return best;
  }

  /**
   * Line-of-sight check between (ax, ay) and (bx, by).
   * Returns true if no wall AABB blocks the segment.
   */
  function hasLineOfSight(ax, ay, bx, by, walls) {
    var dx = bx - ax;
    var dy = by - ay;
    var dist = Math.hypot(dx, dy);
    if (dist < 1e-5) return true;

    var ndx = dx / dist;
    var ndy = dy / dist;

    for (var i = 0; i < walls.length; i++) {
      var hit = rayRectIntersect(ax, ay, ndx, ndy, dist, walls[i]);
      if (hit !== null && hit < dist - 2) {
        return false;
      }
    }
    return true;
  }

  /**
   * Cone visibility check: returns true if (tx, ty) lies within the cone
   * centered at (ox, oy) facing `facingAngle` with half-angle `halfFov` and `range`,
   * and has an unobstructed line of sight.
   */
  function isPointInCone(ox, oy, facingAngle, halfFov, range, tx, ty, walls) {
    var dx = tx - ox;
    var dy = ty - oy;
    var dist = Math.hypot(dx, dy);
    if (dist > range) return false;

    var angleToTarget = Math.atan2(dy, dx);
    var diff = normalizeAngle(angleToTarget - facingAngle);
    if (Math.abs(diff) > halfFov) return false;

    return walls ? hasLineOfSight(ox, oy, tx, ty, walls) : true;
  }

  NW.Collision = {
    TILE_SIZE: TILE_SIZE,
    GRID_COLS: GRID_COLS,
    GRID_ROWS: GRID_ROWS,
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    clamp: clamp,
    normalizeAngle: normalizeAngle,
    distSq: distSq,
    clampToWorld: clampToWorld,
    circleIntersectsRect: circleIntersectsRect,
    circleIntersectsCircle: circleIntersectsCircle,
    resolveCircleWalls: resolveCircleWalls,
    rayRectIntersect: rayRectIntersect,
    castRay: castRay,
    hasLineOfSight: hasLineOfSight,
    isPointInCone: isPointInCone,
  };
})(window);
