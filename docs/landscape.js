// A deterministic alpine print. Each ridge is a new octave stack.
export function paint(canvas, variant = 0) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  let seed = 946 + variant;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const palettes = [
    [
      "#588fc4",
      "#fedbb0",
      "#ffb276",
      "#fff6cf",
      "#d48d79",
      "#a26868",
      "#694e63",
      "#364464",
      "#1b3552",
      "#0b2339",
    ],
    [
      "#1f3561",
      "#bc9ce5",
      "#ef93a2",
      "#fff7ea",
      "#9066ac",
      "#655895",
      "#3a4277",
      "#2e345a",
      "#14254c",
      "#071831",
    ],
    [
      "#105673",
      "#88d4d5",
      "#fff1cd",
      "#ffffec",
      "#75b4ac",
      "#559096",
      "#287182",
      "#23506a",
      "#0c3f51",
      "#062431",
    ],
  ];
  const p = palettes[variant],
    sunX = [945, 490, 780][variant],
    sunY = [290, 205, 240][variant];
  function gradient(y, bottom, ...stops) {
    const g = c.createLinearGradient(0, y, 0, bottom);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  }
  c.fillStyle = gradient(0, 585, ...p.slice(0, 3));
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff9ea20";
  for (let i = 0; i < 180; i++)
    c.fillRect(random() * w, random() * 350, random() * 260, random() * 2);
  c.fillStyle = p[3];
  c.shadowBlur = 85;
  c.shadowColor = p[3];
  c.beginPath();
  c.arc(sunX, sunY, 81, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  function ridge(base, amplitude, color, side, trees = false) {
    const heights = Array(w + 1).fill(0);
    for (let span = 320; span >= 1; span /= 2) {
      let a = random() - 0.5,
        b = random() - 0.5;
      for (let x = 0; x <= w; x++) {
        if (x % span === 0) {
          a = b;
          b = random() - 0.5;
        }
        heights[x] +=
          (a + ((b - a) * (x % span)) / span) *
          amplitude *
          Math.pow(span / 320, 0.78);
      }
    }
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x++) {
      const dist = Math.abs(x - sunX) / w;
      const y = base + heights[x] - dist * 180 + side * (x / w - 0.5);
      c.lineTo(x, y);
      if (trees && random() < 0.18) {
        const height = 4 + random() * random() * 55;
        for (let j = 3; j >= 1; j--) {
          c.lineTo(x - (height * 0.085 * j) / 3, y - height * (1 - j / 3));
          c.lineTo(x, y - height * (1.4 - j / 3));
        }
        c.lineTo(x + height * 0.11, y + 3);
      }
    }
    c.lineTo(w, h);
    c.fill();
  }
  ridge(414, 160, p[4], 80);
  ridge(458, 140, p[5], -125);
  ridge(520, 90, p[6], 170);
  ridge(544, 75, p[7], -130);
  c.fillStyle = gradient(550, h, p[2], p[7], p[9]);
  c.fillRect(0, 550, w, h - 550);
  for (let i = 0; i < 2400; i++) {
    const y = random() * 290 + 550,
      x = random() * w;
    c.fillStyle =
      Math.abs(x - sunX) < random() * 125 ? p[3] + "88" : p[7] + "28";
    c.fillRect(x, y, random() * 61, random() * 3);
  }
  ridge(711, 35, p[8], 336, true);
  ridge(780, 60, p[9], -350, true);
  c.fillStyle = gradient(530, h, "#06182b00", "#04142dc0");
  c.fillRect(0, 530, w, h - 530);
  const image = c.getImageData(0, 0, w, h);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = 12 * (random() - 0.5);
    for (let j = 0; j < 3; j++) image.data[i + j] += grain;
  }
  c.putImageData(image, 0, 0);
}
