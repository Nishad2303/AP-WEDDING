"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";

const FRAME_COUNT = 180;
const INITIAL_FRAME_COUNT = 8;
const frameUrl = (index: number) => `/frames/ezgif-frame-${String(index + 1).padStart(3, "0")}.webp`;

export default function HomePage() {
  const trackRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<number, ImageBitmap>());
  const pending = useRef(new Map<number, Promise<ImageBitmap | null>>());
  const currentFrame = useRef(0);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ["start start", "end end"] });
  const titleOpacity = useTransform(scrollYProgress, [0, 0.06], [1, 0]);
  const closingOpacity = useTransform(scrollYProgress, [0.985, 1], [0, 1]);
  const closingScale = useTransform(scrollYProgress, [0.985, 1], [0.72, 1]);
  const [loaded, setLoaded] = useState(0);
  const [ready, setReady] = useState(false);

  const loadFrame = useCallback((index: number) => {
    const cached = cache.current.get(index);
    if (cached) return Promise.resolve(cached);
    const inFlight = pending.current.get(index);
    if (inFlight) return inFlight;

    const request = fetch(frameUrl(index), { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Frame ${index + 1} could not load`);
        return response.blob();
      })
      .then((blob) => createImageBitmap(blob))
      .then((bitmap) => {
        cache.current.set(index, bitmap);
        while (cache.current.size > 12) {
          const oldest = cache.current.keys().next().value;
          if (oldest === undefined) break;
          cache.current.get(oldest)?.close();
          cache.current.delete(oldest);
        }
        return bitmap;
      })
      .catch(() => null)
      .finally(() => pending.current.delete(index));
    pending.current.set(index, request);
    return request;
  }, []);

  const paint = useCallback((index: number) => {
    const canvas = canvasRef.current;
    const bitmap = cache.current.get(index);
    const context = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !context || !bitmap) return;
    cache.current.delete(index);
    cache.current.set(index, bitmap);

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const progress = index / (FRAME_COUNT - 1);
    const start = [42, 91, 116];
    const end = [132, 94, 48];
    const color = start.map((value, channel) => Math.round(value + (end[channel] - value) * progress));
    context.fillStyle = `rgb(${color[0]} ${color[1]} ${color[2]})`;
    context.fillRect(0, 0, width, height);

    const scale = Math.min(width / bitmap.width, height / bitmap.height);
    const frameWidth = bitmap.width * scale;
    const frameHeight = bitmap.height * scale;
    context.drawImage(bitmap, (width - frameWidth) / 2, (height - frameHeight) / 2, frameWidth, frameHeight);
  }, []);

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    if (reducedMotion) return;
    const index = Math.min(FRAME_COUNT - 1, Math.round(progress * (FRAME_COUNT - 1)));
    const direction = index >= currentFrame.current ? 1 : -1;
    currentFrame.current = index;
    if (cache.current.has(index)) paint(index);
    else void loadFrame(index).then((bitmap) => { if (bitmap && currentFrame.current === index) paint(index); });
    for (let offset = 1; offset <= 4; offset += 1) {
      const neighbor = index + direction * offset;
      if (neighbor >= 0 && neighbor < FRAME_COUNT) void loadFrame(neighbor);
    }
  });

  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      const first = await loadFrame(0);
      if (cancelled) return;
      if (!first) {
        setReady(true);
        return;
      }
      paint(0);
      if (reducedMotion) {
        const last = await loadFrame(FRAME_COUNT - 1);
        if (!cancelled) {
          if (last) {
            currentFrame.current = FRAME_COUNT - 1;
            paint(FRAME_COUNT - 1);
          }
          setLoaded(FRAME_COUNT);
          setReady(true);
        }
        return;
      }

      setLoaded(1);
      for (let start = 1; start < INITIAL_FRAME_COUNT && !cancelled; start += 4) {
        const batch = Array.from({ length: Math.min(4, INITIAL_FRAME_COUNT - start) }, (_, offset) => start + offset);
        await Promise.all(batch.map(loadFrame));
        if (!cancelled) setLoaded(start + batch.length);
      }
      if (!cancelled) setReady(true);
    };
    void prepare();
    const resize = () => paint(currentFrame.current);
    window.addEventListener("resize", resize);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", resize);
      cache.current.forEach((bitmap) => bitmap.close());
      cache.current.clear();
    };
  }, [loadFrame, paint, reducedMotion]);

  return (
    <main className="frame-page">
      <section className="frame-track" ref={trackRef} aria-label="Temple journey">
        <div className="frame-stage">
          <canvas ref={canvasRef} className="frame-canvas" role="img" aria-label="A continuous journey down a temple tower and into its glowing sanctum" />
          <motion.h1 className="opening-title" style={{ opacity: reducedMotion ? 1 : titleOpacity }}><span>Forever</span><span>begins</span><span>here</span></motion.h1>
          <motion.div className="closing-overlay-wrap" style={{ opacity: reducedMotion ? 1 : closingOpacity }}>
            <motion.div className="closing-overlay" style={{ scale: reducedMotion ? 1 : closingScale }}>
              <div className="closing-copy">
                <p className="closing-blessing">With the heavenly blessings of</p>
                <p className="closing-family">Smt. Anuradha J Hooli<br />&amp; Shri. Jinesh T Hooli</p>
                <p className="closing-invite">We joyfully invite you to be part of the wedding celebrations of</p>
                <div className="closing-person">
                  <h2>Akshay</h2>
                  <p>son of<br />Smt. Anuradha J Hooli<br />&amp; Shri. Jinesh T Hooli</p>
                </div>
                <p className="closing-and">&amp;</p>
                <div className="closing-person closing-person-last">
                  <h2>Pallavi</h2>
                  <p>daughter of<br />Smt. Shushila Devadiga<br />&amp; Shri Mahalinga Devadiga</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
          {!ready && <div className="frame-loader" aria-hidden="true"><span style={{ width: `${Math.round((loaded / INITIAL_FRAME_COUNT) * 100)}%` }} /></div>}
        </div>
      </section>
    </main>
  );
}
