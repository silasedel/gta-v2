// Map blips for the car systems (minimap and pause map read game.mapBlips: { x, z, kind, label, prio, draw }).
// Icons: garage (house with a door), car (personal vehicle), fuel (pump). Blip objects stay the same, so a caller can
// move one by writing its x / z.
const ICONS = new Map();

function icon(kind, color) {
  const key = kind + color;
  if (ICONS.has(key)) return ICONS.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fillStyle = '#10141c';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (kind === 'garage') {
    g.beginPath();
    g.moveTo(14, 30);
    g.lineTo(32, 16);
    g.lineTo(50, 30);
    g.stroke();
    g.fillRect(19, 30, 26, 18);
    g.fillStyle = '#10141c';
    g.fillRect(24, 35, 16, 13);
    g.fillStyle = color;
    g.fillRect(24, 39, 16, 2);
    g.fillRect(24, 43, 16, 2);
  } else if (kind === 'car') {
    g.beginPath();
    g.moveTo(14, 40);
    g.lineTo(16, 30);
    g.lineTo(22, 22);
    g.lineTo(42, 22);
    g.lineTo(48, 30);
    g.lineTo(50, 40);
    g.closePath();
    g.fill();
    g.fillStyle = '#10141c';
    g.fillRect(23, 25, 18, 6);
    g.beginPath();
    g.arc(22, 42, 5, 0, Math.PI * 2);
    g.arc(42, 42, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(22, 42, 3, 0, Math.PI * 2);
    g.arc(42, 42, 3, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'fuel') {
    g.fillRect(20, 18, 16, 30);
    g.fillStyle = '#10141c';
    g.fillRect(23, 22, 10, 7);
    g.beginPath();
    g.moveTo(36, 26);
    g.lineTo(42, 26);
    g.lineTo(44, 40);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(32, 32, 9, 0, Math.PI * 2);
    g.fill();
  }
  ICONS.set(key, c);
  return c;
}

export function createBlips(game) {
  return {
    add({
      x,
      z,
      icon: kind = 'dot',
      color = '#ffb35a',
      label = '',
      prio = 75,
      size = 8,
    }) {
      const img = icon(kind, color);
      const b = {
        x,
        z,
        kind: 'car:' + kind,
        label,
        prio,
        draw(g, sx, sy, k = 1) {
          const r = size * k;
          g.drawImage(img, sx - r, sy - r, r * 2, r * 2);
        },
      };
      game.mapBlips = (game.mapBlips || []).concat([b]);
      return b;
    },
    remove(b) {
      if (b && Array.isArray(game.mapBlips))
        game.mapBlips = game.mapBlips.filter((q) => q !== b);
    },
  };
}
