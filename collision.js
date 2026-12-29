/**
 * Night Watch — Collision & Geometry Module
 * Classic script (file:// compatible, no ES module imports).
 */
(function (global) {
  "use strict";

  var NW = (global.NightWatch = global.NightWatch || {});

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function distSq(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return dx * dx + dy * dy;
  }

  function circleIntersectsRect(cx, cy, r, rect) {
    var closestX = clamp(cx, rect.x, rect.x + rect.w);
    var closestY = clamp(cy, rect.y, rect.y + rect.h);
    return distSq(cx, cy, closestX, closestY) < r * r;
  }

  function circleIntersectsCircle(ax, ay, ar, bx, by, br) {
    var sum = ar + br;
    return distSq(ax, ay, bx, by) < sum * sum;
  }

  /**
   * Resolve a moving circle against a list of axis-aligned wall rectangles.
   * Mutates and returns the entity's {x, y}.
   */
  function resolveCircleWalls(entity, walls, worldW, worldH) {
    var r = entity.radius;
    entity.x = clamp(entity.x, r, worldW - r);
    entity.y = clamp(entity.y, r, worldH - r);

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
          // Center is inside rect; push out along shallowest axis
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

    entity.x = clamp(entity.x, r, worldW - r);
    entity.y = clamp(entity.y, r, worldH - r);
    return entity;
  }

  /**
   * Ray vs axis-aligned rectangle intersection.
   * Returns distance t in [0, maxDist] or null if no hit.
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
    return tmin >= 0 ? tmin : tmax;
  }

  /**
   * Cast a ray against all walls and return the nearest hit distance <= maxDist.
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
   * Returns true if the straight line between (ax, ay) and (bx, by)
   * is unobstructed by any wall rectangle.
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
   * Check whether a target point lies inside a flashlight cone and is visible.
   */
  function isPointInCone(ox, oy, facingAngle, halfFov, range, tx, ty, walls) {
    var dx = tx - ox;
    var dy = ty - oy;
    var dist = Math.hypot(dx, dy);
    if (dist > range) return false;

    var angleToTarget = Math.atan2(dy, dx);
    var diff = Math.atan2(
      Math.sin(angleToTarget - facingAngle),
      Math.cos(angleToTarget - facingAngle)
    );
    if (Math.abs(diff) > halfFov) return false;

    return hasLineOfSight(ox, oy, tx, ty, walls);
  }

  NW.Collision = {
    clamp: clamp,
    distSq: distSq,
    circleIntersectsRect: circleIntersectsRect,
    circleIntersectsCircle: circleIntersectsCircle,
    resolveCircleWalls: resolveCircleWalls,
    rayRectIntersect: rayRectIntersect,
    castRay: castRay,
    hasLineOfSight: hasLineOfSight,
    isPointInCone: isPointInCone,
  };
})(window);
