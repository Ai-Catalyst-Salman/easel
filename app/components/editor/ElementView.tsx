"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from "react";
import type { EditorElement, FrameElement, ImageElement, PathElement, ShapeElement, SvgElement, TextElement } from "@/lib/schema";
import { adjustToCssFilter, coverPlacement, croppedImageRect, isFullCrop } from "@/lib/imageFilters";
import { frameLayout } from "@/lib/frames";
import { htmlToPlainText, sanitizeHtml, sanitizeSvg } from "@/lib/sanitize";
import { useEditor } from "@/store/editor";
import { dashArray, linearVector, shapeGeometry } from "@/lib/shapes";
import { curveLayout, effectCss, measureTextWidth } from "@/lib/textEffects";
import { loadFont } from "@/lib/fonts";
import { smoothPath } from "@/lib/draw";
import { curvedLayer, shadowFilter } from "@/lib/shadow";
import { ChartView, PhotoGridView, TableView } from "./DataViews";
import { useId } from "./svgId";


interface Props {
  el: EditorElement;
  interactive: boolean;
  editing?: boolean;
  /** Batch 4C: tag the wrapper so the slide player can find it (Present, /view). */
  animTarget?: boolean;
}

export const ElementView = memo(function ElementView({ el, interactive, editing = false, animTarget = false }: Props) {
  return (
    <div
      data-element-id={interactive ? el.id : undefined}
      data-anim-id={animTarget ? el.id : undefined}
      className="absolute"
      style={{
        left: el.x,
        top: el.y,
        width: el.width,
        height: el.type === "text" ? "auto" : el.height,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        transformOrigin: el.type === "text" ? `50% ${el.height / 2}px` : "50% 50%",
        opacity: el.opacity,
        cursor: interactive ? (el.locked ? "default" : editing ? "text" : "move") : undefined,
      }}
    >
      <ShadowWrap el={el}>
        {el.type === "text" && <TextView el={el} interactive={interactive} editing={editing} />}
        {el.type === "shape" && <ShapeView el={el} />}
        {el.type === "image" && <ImageView el={el} />}
        {el.type === "svg" && <SvgView el={el} />}
        {el.type === "path" && <PathView el={el} />}
        {el.type === "frame" && <FrameView el={el} interactive={interactive} />}
        {el.type === "table" && <TableView el={el} interactive={interactive} />}
        {el.type === "grid" && <PhotoGridView el={el} interactive={interactive} />}
        {el.type === "chart" && <ChartView el={el} />}
      </ShadowWrap>
    </div>
  );
});

/**
 * Element shadow (batch 4A §3): glow / drop / outline as CSS drop-shadow
 * filters that follow the rendered alpha; curved as a blurred layer behind.
 * Plain CSS so the raster export (SVG foreignObject) reproduces it exactly.
 */
function ShadowWrap({ el, children }: { el: EditorElement; children: React.ReactNode }) {
  const s = el.shadow;
  if (!s || s.kind === "none") return <>{children}</>;
  const filter = shadowFilter(s, el.width, el.height);
  const curved = curvedLayer(s, el.width, el.height);
  const fill = el.type === "text" ? undefined : "100%";
  return (
    <>
      {curved && (
        <div
          aria-hidden
          data-shadow="curved"
          className="pointer-events-none absolute"
          style={{ left: curved.left, top: curved.top, width: curved.width, height: curved.height, borderRadius: "50%", background: curved.background, filter: `blur(${curved.blur}px)` }}
        />
      )}
      <div data-shadow={s.kind} style={{ position: "relative", width: "100%", height: fill, filter }}>
        {children}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- text

function textStyle(el: TextElement): React.CSSProperties {
  const deco = [el.underline && "underline", el.strike && "line-through"].filter(Boolean).join(" ") || "none";
  return {
    fontFamily: el.fontFamily,
    fontSize: el.fontSize,
    fontWeight: el.fontWeight,
    fontStyle: el.italic ? "italic" : "normal",
    textDecoration: deco,
    textTransform: el.uppercase ? "uppercase" : "none",
    color: el.color,
    textAlign: el.align,
    lineHeight: el.lineHeight,
    letterSpacing: el.letterSpacing,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    outline: "none",
    minHeight: Math.round(el.fontSize * el.lineHeight),
  };
}

/** Re-render once web fonts settle (curved text measures glyph widths). */
function useFontsVersion(): number {
  const [v, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (typeof document === "undefined" || !("fonts" in document)) return;
    const on = () => bump();
    document.fonts.addEventListener("loadingdone", on);
    return () => document.fonts.removeEventListener("loadingdone", on);
  }, []);
  return v;
}

function TextView({ el, interactive, editing }: { el: TextElement; interactive: boolean; editing: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const curved = el.curve !== 0 && !editing;
  const fx = effectCss(el);

  // Make sure the face is loaded (lazy Google Fonts stylesheet + glyphs).
  useEffect(() => {
    void loadFont(el.fontFamily, el.fontWeight, el.italic);
  }, [el.fontFamily, el.fontWeight, el.italic]);

  // Auto-height: keep the stored height in sync with the rendered text so
  // selection boxes, snapping and exports agree. Not recorded in history.
  // Measurement waits for document.fonts.ready so web-font metrics are final.
  useLayoutEffect(() => {
    if (!interactive || !ref.current) return;
    const node = ref.current;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const h = node.offsetHeight; // layout px are logical units (unaffected by CSS scale)
      const current = useEditor.getState().doc.pages.flatMap((p) => p.elements).find((e) => e.id === el.id);
      if (current && h > 0 && Math.abs(current.height - h) > 0.5)
        useEditor.getState().updateElements([el.id], { height: h }, { silent: true });
    };
    const sync = () => {
      if (typeof document !== "undefined" && "fonts" in document && document.fonts.status !== "loaded") void document.fonts.ready.then(measure);
      else measure();
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [interactive, el.id, curved]);

  // Enter edit mode: load HTML once, focus, select all.
  useEffect(() => {
    if (!editing || !ref.current) return;
    const node = ref.current;
    node.innerHTML = el.html;
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  if (editing) {
    return (
      <div style={fx.wrapper}>
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          data-text-editor={el.id}
          className="easel-text"
          style={{ ...textStyle(el), ...fx.text }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") (e.currentTarget as HTMLDivElement).blur();
          }}
          onBlur={(e) => {
            const html = sanitizeHtml(e.currentTarget.innerHTML);
            const s = useEditor.getState();
            const plain = e.currentTarget.textContent?.trim() ?? "";
            if (!plain) {
              s.select([el.id]);
              s.deleteSelected();
            } else if (html !== el.html) {
              s.updateElements([el.id], { html, height: e.currentTarget.offsetHeight });
            }
            if (useEditor.getState().editingId === el.id) useEditor.getState().setEditing(null);
          }}
        />
      </div>
    );
  }
  if (curved) {
    return (
      <div ref={ref} style={{ ...fx.wrapper, minHeight: Math.round(el.fontSize * el.lineHeight) }}>
        <CurvedText el={el} textCss={fx.text} />
      </div>
    );
  }
  return (
    <div ref={ref} style={fx.wrapper}>
      <div className="easel-text" style={{ ...textStyle(el), ...fx.text }} dangerouslySetInnerHTML={{ __html: el.html }} />
    </div>
  );
}

function CurvedText({ el, textCss }: { el: TextElement; textCss: React.CSSProperties }) {
  const fontsVersion = useFontsVersion();
  const pathId = useId();
  const text = useMemo(() => htmlToPlainText(el.html), [el.html]);
  const layout = useMemo(
    () => curveLayout(el.curve, measureTextWidth(text, el), el.fontSize),
    // fontsVersion re-measures once the face has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [el.curve, text, el.fontFamily, el.fontSize, el.fontWeight, el.italic, el.letterSpacing, el.uppercase, fontsVersion],
  );
  if (!layout) return null;
  const left = (el.width - layout.width) / 2;
  return (
    <svg
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      overflow="visible"
      style={{ display: "block", marginLeft: left }}
      aria-label={text}
    >
      <defs>
        <path id={pathId} d={layout.d} />
      </defs>
      <text
        fill={el.color}
        style={{
          fontFamily: el.fontFamily,
          fontSize: el.fontSize,
          fontWeight: el.fontWeight,
          fontStyle: el.italic ? "italic" : "normal",
          letterSpacing: el.letterSpacing,
          textTransform: el.uppercase ? "uppercase" : "none",
          textDecoration: [el.underline && "underline", el.strike && "line-through"].filter(Boolean).join(" ") || "none",
          ...textCss,
        }}
      >
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          {text}
        </textPath>
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------- shapes

function Cap({ kind, x, y, dir, size, color }: { kind: ShapeElement["startCap"]; x: number; y: number; dir: 1 | -1; size: number; color: string }) {
  switch (kind) {
    case "arrow":
      return <polygon points={`${x - dir * size},${y - size * 0.6} ${x},${y} ${x - dir * size},${y + size * 0.6}`} fill={color} />;
    case "circle":
      return <circle cx={x - (dir * size) / 2} cy={y} r={size / 2} fill={color} />;
    case "square":
      return <rect x={x - (dir > 0 ? size : 0)} y={y - size / 2} width={size} height={size} fill={color} />;
    case "diamond":
      return <polygon points={`${x},${y} ${x - (dir * size) / 2},${y - size / 2} ${x - dir * size},${y} ${x - (dir * size) / 2},${y + size / 2}`} fill={color} />;
    default:
      return null;
  }
}

function ShapeView({ el }: { el: ShapeElement }) {
  const gid = useId();
  const { width: w, height: h, strokeWidth: sw } = el;
  const stroke = sw > 0 ? el.stroke : "none";
  const dash = dashArray(el.strokeDash, sw);
  const linecap = el.strokeDash === "dotted" ? ("round" as const) : undefined;
  const fill = el.gradient ? `url(#${gid})` : el.fill;

  let body: React.ReactNode;
  if (el.shape === "line" || el.shape === "arrow") {
    const lineW = sw || 1;
    const capSize = Math.min(w * 0.4, Math.max(lineW * 3.5, 16));
    const startCap = el.shape === "arrow" ? "none" : el.startCap;
    const endCap = el.shape === "arrow" ? "arrow" : el.endCap;
    const x1 = startCap === "none" ? 0 : startCap === "arrow" ? capSize * 0.8 : capSize * 0.5;
    const x2 = endCap === "none" ? w : endCap === "arrow" ? w - capSize * 0.8 : w - capSize * 0.5;
    body = (
      <>
        <line x1={x1} y1={h / 2} x2={x2} y2={h / 2} stroke={el.stroke} strokeWidth={lineW} strokeLinecap={linecap ?? "round"} strokeDasharray={dash} />
        <Cap kind={startCap} x={0} y={h / 2} dir={-1} size={capSize} color={el.stroke} />
        <Cap kind={endCap} x={w} y={h / 2} dir={1} size={capSize} color={el.stroke} />
      </>
    );
  } else if (el.shape === "divider") {
    const lineW = sw || 1;
    const d = Math.min(h * 0.8, Math.max(lineW * 4, 12));
    const cx = w / 2;
    body = (
      <>
        <line x1={0} y1={h / 2} x2={cx - d} y2={h / 2} stroke={el.stroke} strokeWidth={lineW} strokeLinecap="round" strokeDasharray={dash} />
        <line x1={cx + d} y1={h / 2} x2={w} y2={h / 2} stroke={el.stroke} strokeWidth={lineW} strokeLinecap="round" strokeDasharray={dash} />
        <polygon points={`${cx},${h / 2 - d / 2} ${cx + d / 2},${h / 2} ${cx},${h / 2 + d / 2} ${cx - d / 2},${h / 2}`} fill={el.stroke} />
      </>
    );
  } else {
    const g = shapeGeometry(el);
    const common = { fill, stroke, strokeWidth: sw, strokeDasharray: dash, strokeLinecap: linecap, strokeLinejoin: "round" as const };
    if (g?.kind === "rect") body = <rect x={g.x} y={g.y} width={g.width} height={g.height} rx={g.rx} {...common} />;
    else if (g?.kind === "ellipse") body = <ellipse cx={g.cx} cy={g.cy} rx={g.rx} ry={g.ry} {...common} />;
    else if (g?.kind === "path") body = <path d={g.d} {...common} />;
  }

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" overflow="visible" style={{ display: "block" }}>
      {el.gradient && (
        <defs>
          {el.gradient.type === "linear" ? (
            <linearGradient id={gid} {...linearVector(el.gradient.angle)}>
              {el.gradient.stops.map((s, i) => (
                <stop key={i} offset={s.offset} stopColor={s.color} />
              ))}
            </linearGradient>
          ) : (
            <radialGradient id={gid} cx="0.5" cy="0.5" r="0.5">
              {el.gradient.stops.map((s, i) => (
                <stop key={i} offset={s.offset} stopColor={s.color} />
              ))}
            </radialGradient>
          )}
        </defs>
      )}
      {body}
    </svg>
  );
}

// ---------------------------------------------------------------- svg / path / image

function SvgView({ el }: { el: SvgElement }) {
  // Markup is sanitized on the way in; sanitize again at render as defence in depth.
  const markup = useMemo(() => sanitizeSvg(el.markup) ?? "", [el.markup]);
  return (
    <div
      className="easel-svg h-full w-full"
      style={{
        color: el.recolor ? el.color : undefined,
        ["--easel-sw" as string]: el.strokeWidth > 0 ? String(el.strokeWidth) : undefined,
      }}
      data-stroke={el.strokeWidth > 0 ? "1" : undefined}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

function PathView({ el }: { el: PathElement }) {
  const d = useMemo(() => smoothPath(el.points), [el.points]);
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${el.baseWidth} ${el.baseHeight}`}
      preserveAspectRatio="none"
      overflow="visible"
      style={{ display: "block", mixBlendMode: el.brush === "highlighter" ? "multiply" : undefined }}
    >
      <path
        d={d}
        fill="none"
        stroke={el.stroke}
        strokeOpacity={el.strokeOpacity}
        strokeWidth={el.strokeWidth}
        strokeLinecap={el.brush === "highlighter" ? "square" : "round"}
        strokeLinejoin="round"
      />
    </svg>
  );
}

const flipTransform = (fx: boolean, fy: boolean) => (fx || fy ? `scale(${fx ? -1 : 1}, ${fy ? -1 : 1})` : undefined);

/** Border drawn as an SVG rect inside the box so dash patterns and rounding match exactly. */
function BorderOverlay({ w, h, radius, width, color, style }: { w: number; h: number; radius: number; width: number; color: string; style: ImageElement["borderStyle"] }) {
  const sw = Math.min(width, Math.min(w, h) / 2);
  if (sw <= 0) return null;
  const dash = style === "long-dash" ? `${sw * 3} ${sw * 1.6}` : style === "short-dash" ? `${sw * 1.2} ${sw * 1.2}` : style === "dots" ? `0 ${sw * 2}` : undefined;
  return (
    <svg className="pointer-events-none absolute inset-0" width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <rect
        x={sw / 2}
        y={sw / 2}
        width={Math.max(0, w - sw)}
        height={Math.max(0, h - sw)}
        rx={Math.max(0, Math.min(radius, Math.min(w, h) / 2) - sw / 2)}
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeDasharray={dash}
        strokeLinecap={style === "dots" ? "round" : "butt"}
      />
    </svg>
  );
}

/**
 * Image: non-destructive crop window, flips, CSS filter pipeline, rounding
 * and border. The same markup renders on the stage, in thumbnails, in
 * present mode and in export.
 */
function ImageView({ el }: { el: ImageElement }) {
  const filter = adjustToCssFilter(el.adjust, Math.min(el.width, el.height));
  const cropped = !isFullCrop(el.crop);
  const r = cropped ? croppedImageRect(el.crop, el.width, el.height) : null;
  return (
    <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: el.cornerRadius }}>
      <div className="absolute inset-0" style={{ transform: flipTransform(el.flipX, el.flipY), filter }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={el.src}
          alt={el.name ?? ""}
          draggable={false}
          className="block select-none"
          style={
            r
              ? { position: "absolute", left: r.x, top: r.y, width: r.width, height: r.height, maxWidth: "none", pointerEvents: "none" }
              : { width: "100%", height: "100%", objectFit: el.fit, pointerEvents: "none" }
          }
        />
      </div>
      <BorderOverlay w={el.width} h={el.height} radius={el.cornerRadius} width={el.borderWidth} color={el.borderColor} style={el.borderStyle} />
    </div>
  );
}

/** Original placeholder art for empty frames: soft tint, sun and hills. */
function FramePlaceholder({ hole, tint }: { hole: { x: number; y: number; width: number; height: number }; tint: string }) {
  const s = Math.min(hole.width, hole.height);
  const cx = hole.x + hole.width / 2;
  const cy = hole.y + hole.height / 2;
  const k = s * 0.22;
  return (
    <g>
      <rect x={hole.x} y={hole.y} width={hole.width} height={hole.height} fill={tint} />
      <rect x={hole.x} y={hole.y} width={hole.width} height={hole.height} fill="#ffffff" opacity={0.25} />
      <circle cx={cx + k * 0.55} cy={cy - k * 0.45} r={k * 0.22} fill="#ffffff" opacity={0.85} />
      <path
        d={`M${cx - k} ${cy + k * 0.6} L${cx - k * 0.35} ${cy - k * 0.15} L${cx + k * 0.05} ${cy + k * 0.3} L${cx + k * 0.4} ${cy} L${cx + k} ${cy + k * 0.6} Z`}
        fill="#ffffff"
        opacity={0.85}
      />
    </g>
  );
}

/** Frame (mask): SVG clipPath hole, optional device/paper chrome, image or placeholder. */
export function FrameGraphic({ el, panning = false }: { el: FrameElement; panning?: boolean }) {
  const cid = useId();
  const L = useMemo(() => frameLayout(el.mask, el.width, el.height), [el.mask, el.width, el.height]);
  const img = el.image;
  const place = img ? coverPlacement(img.naturalWidth, img.naturalHeight, L.hole, img.scale, img.focusX, img.focusY) : null;
  const filter = img ? adjustToCssFilter(img.adjust, Math.min(L.hole.width, L.hole.height)) : undefined;
  const paint = (f: string) => (f === "chrome" ? el.chrome : f);
  const flipT =
    img && place && (img.flipX || img.flipY)
      ? `translate(${place.x + place.width / 2} ${place.y + place.height / 2}) scale(${img.flipX ? -1 : 1} ${img.flipY ? -1 : 1}) translate(${-(place.x + place.width / 2)} ${-(place.y + place.height / 2)})`
      : undefined;
  const picture =
    img && place ? (
      <g transform={flipT}>
        <image href={img.src} x={place.x} y={place.y} width={place.width} height={place.height} preserveAspectRatio="none" style={{ filter }} />
      </g>
    ) : null;
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${el.width} ${el.height}`} preserveAspectRatio="none" overflow="visible" style={{ display: "block" }}>
      <defs>
        <clipPath id={cid} clipPathUnits="userSpaceOnUse">
          <path d={L.clip} />
        </clipPath>
      </defs>
      {L.under.map((p, i) => (
        <path key={`u${i}`} d={p.d} fill={paint(p.fill)} opacity={p.opacity} />
      ))}
      {panning && picture && <g opacity={0.35}>{picture}</g>}
      <g clipPath={`url(#${cid})`}>{picture ?? <FramePlaceholder hole={L.hole} tint={el.placeholder} />}</g>
      {L.over.map((p, i) => (
        <path key={`o${i}`} d={p.d} fill={paint(p.fill)} opacity={p.opacity} />
      ))}
    </svg>
  );
}

function FrameView({ el, interactive }: { el: FrameElement; interactive: boolean }) {
  const panning = useEditor((s) => interactive && s.panId === el.id);
  return (
    <div className="h-full w-full" data-frame={el.image ? "filled" : "empty"}>
      <FrameGraphic el={el} panning={panning} />
    </div>
  );
}
