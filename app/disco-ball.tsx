"use client";

import { useEffect, useRef, useState } from "react";

const size = 520;
const radius = 158;
const centerX = size / 2;
const centerY = 249;
const turn = 2 * Math.PI;

function variation(index: number) {
  const noise = Math.sin(index * 127.1 + 74.7) * 43758.5453;
  return noise - Math.floor(noise);
}

const mirrors = Array.from({ length: 26 }, (_, row) => {
  const top = ((row + 0.045) / 26 - 0.5) * Math.PI;
  const bottom = ((row + 0.955) / 26 - 0.5) * Math.PI;
  const latitude = (top + bottom) / 2;
  const count = Math.max(7, Math.round(Math.cos(latitude) * 49));
  const width = turn / count;

  return Array.from({ length: count }, (_, column) => ({
    longitude: (column + 0.5) * width,
    halfWidth: width * 0.456,
    topY: Math.sin(top) * radius,
    bottomY: Math.sin(bottom) * radius,
    topRadius: Math.cos(top) * radius,
    bottomRadius: Math.cos(bottom) * radius,
    y: Math.sin(latitude),
    ring: Math.cos(latitude),
    noise: variation(row * 53 + column),
  }));
}).flat();

const reflections = Array.from({ length: 106 }, (_, index) => ({
  angle: variation(index * 5) * turn,
  distance: 184 + variation(index * 5 + 1) * 186,
  size: 0.4 + variation(index * 5 + 2) ** 3 * 4.6,
  brightness: 0.08 + variation(index * 5 + 3) * 0.43,
}));

function paint(context: CanvasRenderingContext2D, angle: number) {
  context.clearRect(0, 0, size, size);

  for (const reflection of reflections) {
    const orbit = reflection.angle + angle * 0.45;
    const x = centerX + Math.cos(orbit) * reflection.distance;
    const y = centerY + Math.sin(orbit) * reflection.distance * 0.83;
    const alpha = reflection.brightness * (0.7 + Math.sin(orbit * 3) * 0.28);
    context.fillStyle = `rgba(237, 237, 247, ${alpha})`;
    context.beginPath();
    context.ellipse(x, y, reflection.size, reflection.size * 0.45, orbit, 0, turn);
    context.fill();
  }

  context.save();
  context.translate(centerX, centerY);
  const shell = context.createRadialGradient(-65, -69, 8, 0, 0, radius);
  shell.addColorStop(0, "#3a3a3d");
  shell.addColorStop(1, "#0d0d11");
  context.fillStyle = shell;
  context.beginPath();
  context.arc(0, 0, radius, 0, turn);
  context.fill();
  context.clip();
  context.rotate(-0.15);

  for (const mirror of mirrors) {
    const longitude = mirror.longitude + angle;
    const depth = Math.cos(longitude);
    if (depth <= 0) continue;

    const x = Math.sin(longitude) * mirror.ring;
    const y = mirror.y;
    const z = depth * mirror.ring;
    const primary = Math.max(0, -0.55 * x - 0.48 * y + 0.68 * z);
    const rim = Math.max(0, 0.92 * x + 0.12 * y + 0.15 * z);
    const studio = Math.max(0, Math.cos(26 * x + 4 * y)) ** 2;
    const light = 15 + 31 * z + primary ** 4 * (70 + 92 * mirror.noise)
      + rim ** 10 * (42 + 132 * mirror.noise)
      + studio * 32 * primary + mirror.noise ** 3 * (25 + 45 * z);
    const silver = Math.round(Math.min(253, light));
    const left = Math.sin(longitude - mirror.halfWidth);
    const right = Math.sin(longitude + mirror.halfWidth);

    context.fillStyle = `rgb(${silver} ${silver} ${Math.min(255, silver + 5)})`;
    context.beginPath();
    context.moveTo(left * mirror.topRadius, mirror.topY);
    context.lineTo(right * mirror.topRadius, mirror.topY);
    context.lineTo(right * mirror.bottomRadius, mirror.bottomY);
    context.lineTo(left * mirror.bottomRadius, mirror.bottomY);
    context.closePath();
    context.fill();
  }

  context.restore();
}

export default function DiscoBall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const angleRef = useRef(0.2);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation = 0;
    let visible = true;
    let previousTime = 0;

    function render(timestamp: number) {
      if (!context) return;
      if (previousTime === 0 || timestamp - previousTime >= 1000 / 30) {
        if (previousTime !== 0) {
          angleRef.current += Math.min(timestamp - previousTime, 100) * turn / 42000;
        }
        previousTime = timestamp;
        paint(context, angleRef.current);
      }
      animation = requestAnimationFrame(render);
    }

    function updateAnimation() {
      cancelAnimationFrame(animation);
      previousTime = 0;
      if (visible && !paused && !motionPreference.matches) {
        animation = requestAnimationFrame(render);
      }
    }

    function resize() {
      if (!canvas || !context) return;
      const resolution = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
      if (!resolution) return;
      canvas.width = resolution;
      canvas.height = resolution;
      const scale = resolution / size;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      paint(context, angleRef.current);
      canvas.dataset.ready = "";
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateAnimation();
    });
    visibilityObserver.observe(canvas);
    motionPreference.addEventListener("change", updateAnimation);
    resize();

    return () => {
      cancelAnimationFrame(animation);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      motionPreference.removeEventListener("change", updateAnimation);
    };
  }, [paused]);

  return (
    <div className={paused ? "disco disco-paused" : "disco"}>
      <div className="disco-wire" aria-hidden="true" />
      <canvas className="disco-canvas" ref={canvasRef} aria-hidden="true" />
      <span className="disco-glint" aria-hidden="true">✦</span>
      <button
        className="motion-toggle"
        type="button"
        aria-label={paused ? "Play disco ball animation" : "Pause disco ball animation"}
        onClick={() => setPaused(!paused)}
      >
        <span aria-hidden="true" className={paused ? "play-icon" : "pause-icon"} />
      </button>
    </div>
  );
}
