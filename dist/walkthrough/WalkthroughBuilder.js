import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
// ─── The project builder (edit mode) ───────────────────────────────
// Rail, canvas, inspector. The canvas is the stage itself, so what you author
// is what plays: selecting a step puts the stage into the state that step
// describes.
//
// The apps are edited in one place, from the toolbar, because the pool is
// shared by every project — a step only ever picks which app it runs.
//
// The inspector offers a step only what that step can actually use, which is
// decided by what it displays. On a running app, targets are picked by clicking
// the product: it is same-origin, so the builder can read what was clicked and
// keep its mark id, or its path in the page when it has none. An embed or
// an image can't be read, so the author drags a rectangle instead. A slide
// covers the stage and carries its own copy, so the panel fields, the overlays
// drawn over the stage and the choice of what advances it all go away — on a
// slide they would be controls whose effect the reader never sees.
import { useEffect, useMemo, useState } from "react";
import { Reorder } from "motion/react";
import { ChevronDown, ChevronUp, Copy, Crosshair, Image as ImageIcon, LayoutGrid, Layers, Play, Plus, Square, Trash2, X } from "lucide-react";
import { ACCENT } from "../core.js";
import { SlideFields, SlideView, newScreen } from "../slide.js";
import { CopyInput, Field, ImageField, PreviewCardSettings, inputStyle } from "../editors.js";
import { Button, ButtonRound, Segment, SegmentedControl } from "@tomcoggia/ui";
import { WalkthroughPlayer, marksOf } from "./WalkthroughPlayer.js";
import { AreaDraw, Callouts, HoverOutline, SPOT_STRENGTH, STAGE_BG, Spotlight, StageNotice, StageStill, areaBox, spotlightBox, toBox, useApp } from "./stage.js";
import { appRuns, bootsApp, contentOf, contentsOf, stepLabel, stepMarks } from "./types.js";
const ADVANCE_KINDS = [
    { value: "manual", label: "A button", hint: "The reader presses Next in the panel." },
    { value: "click", label: "A click", hint: "The reader clicks a marked element in the app." },
    { value: "path", label: "A route", hint: "The app navigates to a hash route." },
    { value: "signal", label: "A signal", hint: "The app fires wt:signal with this name." },
    { value: "any", label: "Any of…", hint: "Whichever of these happens first." },
];
const CONTENT_KINDS = [
    { value: "slide", label: "Slide", hint: "A composed slide, full screen. It carries its own copy, so the panel steps aside for it." },
    { value: "image", label: "Image", hint: "A still. Whatever the step is running keeps running behind it." },
    { value: "app", label: "App", hint: "The app this step is running. The reader uses it, and the step can watch what they do." },
    { value: "embed", label: "URL", hint: "Any page in a frame — a Figma prototype, a live site. The reader can click inside it; nothing out here can see them do it." },
];
const uid = () => `step-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
/** A step inserted after `after` starts out running the same app, so it carries on in it
 * rather than stopping it. It's a starting value: the step stores it and owns it from here.
 * It displays a slide until another display is picked.
 * It has no copy: a field the author hasn't filled is left out of the panel, so stand-in
 * text would only be something to find and delete. The inputs say what goes in them. */
const newStep = (after) => ({
    id: uid(),
    app: after?.app,
    content: { kind: "slide", screen: newScreen() },
    advance: { on: "manual" },
});
const appName = (apps, id) => !id ? "No app" : (apps.find((a) => a.id === id)?.label ?? id);
export function WalkthroughBuilder({ content, setContent, apps = [], projectName, onClose }) {
    const [selected, setSelected] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [showThumb, setShowThumb] = useState(false);
    const [picking, setPicking] = useState(null);
    const [drawing, setDrawing] = useState(null);
    const [hover, setHover] = useState(null);
    const [warning, setWarning] = useState(null);
    const steps = content.steps;
    const index = Math.min(selected, Math.max(0, steps.length - 1));
    const step = steps[index];
    const markIds = useMemo(() => stepMarks(step), [step]);
    // The app the selected step runs, and what it displays over it.
    const app = useMemo(() => apps.find((a) => a.id === step?.app), [apps, step?.app]);
    // What the picker offers: the pool minus the hidden ones, plus whichever app
    // this step already runs. Hiding retires an app from new use without
    // rewriting the steps that found it first.
    const offered = useMemo(() => apps.filter((a) => !a.hidden || a.id === step?.app), [apps, step?.app]);
    const shown = contentOf(step);
    const demo = useApp(app?.src, markIds, app);
    const { driver } = demo;
    const runs = useMemo(() => appRuns(steps), [steps]);
    const runStarts = useMemo(() => new Map(runs.map((r) => [r.from, r])), [runs]);
    const boots = bootsApp(steps, index);
    // What the contents would call this step without a label of its own, and how
    // many steps it lists.
    const contentsLabel = stepLabel(step).title?.replace(/\s+/g, " ").trim();
    const listedCount = useMemo(() => contentsOf(steps).length, [steps]);
    // What is on screen decides what can be pointed at, and there are three
    // answers rather than two. A running app can be read into, so a mark follows
    // its element as the app reflows. An embed or an image can't be read but can
    // still be pointed at, by a rectangle drawn over the stage. A slide covers
    // the stage outright and carries its own copy, so nothing is drawn over it
    // and the panel has nothing to say — the inspector drops those fields rather
    // than offering controls whose effect the reader would never see.
    const driveable = demo.live && !!driver && shown.kind === "app";
    const framed = shown.kind === "embed" || shown.kind === "image";
    const isSlide = shown.kind === "slide";
    const update = (patch) => setContent((prev) => ({ ...prev, steps: prev.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
    // ── The pool ──
    // Ingesting and renaming reach the filesystem, so they are the host's to do;
    // the panel only collects what they need and reports what went wrong.
    // ── Steps ──
    const patchCallout = (at, patch) => update({ callouts: (step.callouts ?? []).map((c, i) => (i === at ? { ...c, ...patch } : c)) });
    /** Edit the slide this step displays, if it displays one. */
    const patchSlide = (patch) => update({ content: shown.kind === "slide" ? { kind: "slide", screen: { ...shown.screen, ...patch } } : shown });
    const patchAction = (at, action) => update({ actions: (step.actions ?? []).map((a, i) => (i === at ? action : a)) });
    const addCallout = () => update({ callouts: [...(step.callouts ?? []), { text: "" }] });
    const removeCallout = (at) => update({ callouts: (step.callouts ?? []).filter((_, i) => i !== at) });
    const addStep = () => {
        setContent((prev) => {
            const next = [...prev.steps];
            next.splice(index + 1, 0, newStep(prev.steps[index]));
            return { ...prev, steps: next };
        });
        setSelected(index + 1);
    };
    const duplicateStep = () => {
        setContent((prev) => {
            const next = [...prev.steps];
            next.splice(index + 1, 0, { ...prev.steps[index], id: uid() });
            return { ...prev, steps: next };
        });
        setSelected(index + 1);
    };
    const deleteStep = () => {
        if (steps.length <= 1)
            return;
        setContent((prev) => ({ ...prev, steps: prev.steps.filter((_, i) => i !== index) }));
        setSelected(Math.max(0, index - 1));
    };
    const move = (delta) => {
        const to = index + delta;
        if (to < 0 || to >= steps.length)
            return;
        setContent((prev) => {
            const next = [...prev.steps];
            const [s] = next.splice(index, 1);
            next.splice(to, 0, s);
            return { ...prev, steps: next };
        });
        setSelected(to);
    };
    // A step's screen is a hash route inside the app: "#/orders". An address
    // pasted here still applies — as a hash on the app the step is already
    // running — so nothing throws and the app never changes. Catch the shapes an
    // address takes: a file, a full URL, or a hash that isn't rooted at "/".
    const start = step?.start ?? "";
    const route = start.replace(/^#/, "");
    const misroute = !!start && (!route.startsWith("/") || route.includes(".html") || start.includes("://"));
    // Selecting a step shows it the way a reader arriving at it would: booted at
    // its starting screen, with its actions performed. Editing the step's copy
    // must not reload the app, so this watches the app and the screen only.
    const actionKey = JSON.stringify(step?.actions ?? []);
    useEffect(() => {
        if (!driver || !step)
            return;
        let live = true;
        const timers = [];
        void (async () => {
            await driver.open(step.start, { reload: true });
            if (!live)
                return;
            for (const action of step.actions ?? []) {
                if (!live)
                    return;
                if (action.do === "wait")
                    await new Promise((r) => setTimeout(r, action.ms));
                else if (action.do === "click")
                    driver.click(action.mark);
                else
                    driver.type(action.mark, action.text);
            }
            if (!live)
                return;
            const first = marksOf(step.spotlight?.mark)[0];
            if (first)
                driver.reveal(first);
            demo.measure();
            timers.push(window.setTimeout(demo.measure, 160), window.setTimeout(demo.measure, 480));
        })();
        return () => {
            live = false;
            timers.forEach((t) => clearTimeout(t));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [driver, index, start, actionKey]);
    const applyMark = (slot, mark) => {
        if (slot.field === "spotlight") {
            update({ spotlight: { ...(step.spotlight ?? {}), mark, area: undefined } });
            return;
        }
        if (slot.field === "callout") {
            update({ callouts: (step.callouts ?? []).map((c, i) => (i === slot.at ? { ...c, mark, area: undefined } : c)) });
            return;
        }
        if (slot.field === "advance") {
            update({ advance: { on: "click", mark } });
            return;
        }
        if (slot.field === "action") {
            const action = step.actions?.[slot.at];
            if (action && action.do !== "wait")
                patchAction(slot.at, { ...action, mark });
            return;
        }
        const advance = step.advance;
        if (advance.on !== "any")
            return;
        update({ advance: { ...advance, of: advance.of.map((a, i) => (i === slot.at ? { on: "click", mark } : a)) } });
    };
    const applyArea = (slot, area) => {
        if (slot.field === "spotlight")
            update({ spotlight: { ...(step.spotlight ?? {}), area, mark: undefined } });
        if (slot.field === "callout") {
            update({ callouts: (step.callouts ?? []).map((c, i) => (i === slot.at ? { ...c, area, mark: undefined } : c)) });
        }
    };
    // Pick mode: the driver swallows the demo's own interactions and reports
    // what was pointed at instead.
    useEffect(() => {
        if (!driver)
            return;
        driver.setPicking(!!picking);
        if (!picking)
            return;
        const offPick = driver.onPick((hit) => {
            if (!hit.mark) {
                setWarning(`That ${hit.label} can't be singled out in the page. Try the element around it.`);
                return;
            }
            applyMark(picking, hit.mark);
            setWarning(null);
            setPicking(null);
        });
        const offHover = driver.onHover(setHover);
        return () => {
            offPick();
            offHover();
            driver.setPicking(false);
            setHover(null);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [driver, picking, step]);
    useEffect(() => {
        if (!picking)
            return;
        const onKey = (e) => e.key === "Escape" && setPicking(null);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [picking]);
    const box = useMemo(() => spotlightBox(step?.spotlight, demo.rects, demo.bounds), [step?.spotlight, demo.rects, demo.bounds]);
    const calloutBox = (callout) => {
        if (callout.area)
            return areaBox(callout.area, demo.bounds);
        const rect = callout.mark ? demo.rects[callout.mark] : undefined;
        return rect ? toBox([rect], 0) : null;
    };
    // The pick reports its rect in the app's pixels, which the centering margin
    // moves along before it is a stage pixel, as `useApp` does for the marks.
    const hoverBox = hover && toBox([{ ...hover.rect, x: hover.rect.x + demo.offsetX }], 2);
    const overlaid = !!picking || !!drawing;
    if (playing) {
        return _jsx(WalkthroughPlayer, { content: content, apps: apps, startIndex: index, onExit: () => setPlaying(false) });
    }
    if (!step) {
        return (_jsx("div", { style: shell, children: _jsxs("div", { style: { margin: "auto", textAlign: "center", color: "#5a554e" }, children: [_jsx("p", { style: { marginBottom: 14 }, children: "This walkthrough has no steps yet." }), _jsx(Button, { variant: "primary", icon: _jsx(Plus, { size: 16 }), onClick: addStep, style: { margin: "0 auto" }, children: "Add the first step" })] }) }));
    }
    return (_jsxs("div", { style: shell, children: [_jsxs("div", { style: toolbar, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, fontWeight: 600, fontSize: 15 }, children: [onClose ? (_jsxs("button", { onClick: onClose, title: "All projects", style: { display: "flex", alignItems: "center", gap: 10, padding: 0, border: 0, background: "none", font: "inherit", color: "inherit", cursor: "pointer" }, children: [_jsx(LayoutGrid, { size: 18, style: { color: ACCENT } }), " ProjectBuilder"] })) : (_jsxs(_Fragment, { children: [_jsx(LayoutGrid, { size: 18, style: { color: ACCENT } }), " ProjectBuilder"] })), projectName && (_jsxs(_Fragment, { children: [_jsx("span", { style: { color: "#cfcbc4", fontWeight: 400 }, children: "/" }), _jsx("span", { style: { color: "#5a554e", fontWeight: 600 }, children: projectName })] }))] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, position: "relative" }, children: [_jsx(Button, { variant: "tertiary", icon: _jsx(ImageIcon, { size: 16 }), onClick: () => setShowThumb((v) => !v), title: "Projects page preview card", children: "Project settings" }), _jsx(Button, { variant: "primary", icon: _jsx(Play, { size: 16 }), onClick: () => setPlaying(true), children: "Preview" }), onClose && _jsx(Button, { variant: "secondary", onClick: onClose, children: "Done" }), showThumb && (_jsx(PreviewCardSettings, { preview: content.preview ?? {}, onChange: (patch) => setContent((prev) => ({ ...prev, preview: { ...prev.preview, ...patch } })), onClose: () => setShowThumb(false) }))] })] }), _jsxs("div", { style: { flex: 1, display: "flex", minHeight: 0 }, children: [_jsxs("div", { style: rail, children: [_jsx(Reorder.Group, { axis: "y", values: steps, onReorder: (next) => {
                                    const id = steps[index]?.id;
                                    setContent((prev) => ({ ...prev, steps: next }));
                                    const ni = next.findIndex((s) => s.id === id);
                                    if (ni >= 0)
                                        setSelected(ni);
                                }, style: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }, children: steps.map((s, i) => {
                                    const run = runStarts.get(i);
                                    const label = stepLabel(s);
                                    return (_jsxs(Reorder.Item, { value: s, onClick: () => setSelected(i), whileDrag: { scale: 1.04, boxShadow: "0 10px 24px rgba(0,0,0,0.22)", cursor: "grabbing" }, style: { cursor: "grab" }, children: [run && (runs.length > 1 || !!run.app) && (_jsxs("div", { style: runBand, children: [_jsx(Layers, { size: 11, style: { flex: "none", opacity: 0.7 } }), _jsx("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: appName(apps, run.app) }), _jsx("span", { style: { marginLeft: "auto", opacity: 0.6 }, children: run.to - run.from + 1 })] })), _jsxs("div", { style: {
                                                    position: "relative", textAlign: "left", borderRadius: 8, padding: 10, minHeight: 58,
                                                    border: i === index ? `2px solid ${ACCENT}` : "1px solid #dcd8d2", background: "#fff", color: "#1a1a1a", overflow: "hidden",
                                                }, children: [_jsx("div", { style: { fontSize: 10, opacity: 0.5, position: "absolute", top: 6, right: 8 }, children: i + 1 }), _jsx("div", { style: { fontSize: 9, letterSpacing: "0.12em", textTransform: "uppercase", color: ACCENT, marginBottom: 4 }, children: label.eyebrow }), _jsx("div", { style: { fontSize: 12, fontWeight: 600, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }, children: label.title || s.id })] })] }, s.id));
                                }) }), _jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(Plus, { size: 16 }), onClick: addStep, style: { ...fill, marginTop: 4 }, children: "Add step" })] }), _jsx("div", { style: { flex: 1, minWidth: 0, position: "relative", overflow: "hidden", display: "flex", background: demo.live || framed || isSlide ? STAGE_BG : "#e9e7e3" }, children: demo.live || framed || isSlide ? (_jsxs("div", { ref: demo.stageRef, style: { flex: 1, position: "relative", overflowX: "auto", overflowY: "hidden" }, children: [demo.live && app && _jsx("iframe", { ref: demo.frameRef, title: app.label, style: demo.frameStyle }, app.src), shown.kind === "slide" && (_jsx("div", { style: { position: "absolute", inset: 0, background: "var(--ui-surface-pale, #f5f5f5)" }, children: _jsx(SlideView, { screen: shown.screen, reduced: true, logoSrc: content.preview?.logo, onAnnotationMove: (id, x, y) => patchSlide({ items: (shown.screen.items ?? []).map((it) => (it.id === id ? { ...it, x, y } : it)) }) }) })), shown.kind === "image" && _jsx(StageStill, { image: shown }), shown.kind === "embed" && (_jsx("iframe", { src: shown.url, title: "Embedded page", allowFullScreen: true, style: { position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 } }, shown.url)), !overlaid && _jsx(Spotlight, { box: box, shape: step.spotlight?.shape, spread: step.spotlight?.spread, strength: step.spotlight?.strength, pulse: step.spotlight?.pulse, dim: step.spotlight?.dim, lock: false, stageW: demo.contentW }), !overlaid && step.callouts?.length ? _jsx(Callouts, { items: step.callouts, boxFor: calloutBox, bounds: demo.bounds, scrollX: demo.scrollX }) : null, picking && _jsx(HoverOutline, { box: hoverBox, ok: !!hover?.mark }), drawing && (_jsx(AreaDraw, { bounds: demo.bounds, onDone: (area) => {
                                        applyArea(drawing, area);
                                        setDrawing(null);
                                    }, onCancel: () => setDrawing(null) })), (picking || drawing) && (_jsxs("div", { style: pickBanner, children: [picking ? _jsx(Crosshair, { size: 15 }) : _jsx(Square, { size: 15 }), picking ? "Click the element to mark" : "Drag the area to point at", _jsx("button", { onClick: () => (picking ? setPicking(null) : setDrawing(null)), style: pickCancel, title: "Cancel (Esc)", children: _jsx(X, { size: 14 }) })] }))] })) : (_jsx(StageNotice, { blocked: demo.blocked, src: app?.src })) }), _jsxs("div", { style: inspector, children: [_jsxs(Field, { label: "Display", collapsible: true, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "What this step displays", style: track, children: CONTENT_KINDS.map((k) => (_jsx(Segment, { selected: shown.kind === k.value, onClick: () => update({
                                                ...carryCopy(k.value, step, shown),
                                                content: k.value === "app" ? undefined : blankContent(k.value, shown, step),
                                                // Nothing can be seen through a URL or an image, so a
                                                // step showing one can only be left by its button.
                                                advance: k.value === "app" || step.advance.on === "manual" ? step.advance : { on: "manual" },
                                            }), children: k.label }, k.value))) }), _jsx("p", { style: hint, children: CONTENT_KINDS.find((k) => k.value === shown.kind)?.hint }), shown.kind === "embed" && (_jsxs(_Fragment, { children: [_jsx("input", { value: shown.url, onChange: (e) => update({ content: { ...shown, url: e.target.value } }), placeholder: "https://embed.figma.com/\u2026", style: { ...inputStyle, marginTop: 8 } }), _jsxs("div", { style: { display: "flex", gap: 6, marginTop: 6 }, children: [_jsxs("label", { style: { ...hint, flex: 1 }, children: ["Width", _jsx("input", { type: "number", value: shown.width ?? "", onChange: (e) => update({ content: { ...shown, width: e.target.value ? Number(e.target.value) : undefined } }), style: inputStyle })] }), _jsxs("label", { style: { ...hint, flex: 1 }, children: ["Min width", _jsx("input", { type: "number", value: shown.minWidth ?? "", onChange: (e) => update({ content: { ...shown, minWidth: e.target.value ? Number(e.target.value) : undefined } }), style: inputStyle })] })] })] })), shown.kind === "slide" && (_jsx("div", { style: { marginTop: 12 }, children: _jsx(SlideFields, { screen: shown.screen, update: patchSlide, logoSrc: content.preview?.logo }) })), shown.kind === "image" && (_jsxs(_Fragment, { children: [_jsx("div", { style: { marginTop: 10 }, children: _jsx(ImageField, { value: shown.src, onChange: (v) => update({ content: { ...shown, src: v } }), label: "Image" }) }), _jsx(SegmentedControl, { size: "md", "aria-label": "How the image fits", style: { ...track, marginTop: 8 }, children: ["center", "fill"].map((fit) => (_jsx(Segment, { selected: (shown.fit ?? "center") === fit, onClick: () => update({ content: { ...shown, fit } }), children: fit === "center" ? "Centered" : "Fill" }, fit))) })] }))] }), shown.kind === "app" && (_jsxs(Field, { label: "App", collapsible: true, children: [_jsxs("select", { value: step.app ?? "", onChange: (e) => update({ app: e.target.value || undefined }), style: { ...inputStyle, cursor: "pointer" }, children: [_jsx("option", { value: "", children: "None \u2014 no app running" }), offered.map((a) => (_jsxs("option", { value: a.id, children: [a.label, a.hidden ? " (hidden)" : ""] }, a.id)))] }), !apps.length && (_jsx("p", { style: hint, children: "No apps in the pool yet \u2014 ingest one on the Apps screen and every project can run it." })), !!step.app && (_jsx("p", { style: hint, children: boots
                                            ? `Boots ${appName(apps, step.app)}. The steps after it keep it running, so whatever the reader does carries forward.`
                                            : `${appName(apps, step.app)} is already running from the step before, and keeps whatever the reader did.` })), !step.app && _jsx("p", { style: hint, children: "Nothing runs behind this step. It can still display a URL or an image." }), !!step.app && (_jsxs(_Fragment, { children: [_jsx("label", { style: { ...hint, display: "block", marginTop: 12 }, children: "Screen" }), _jsxs("div", { style: { display: "flex", gap: 6, marginTop: 4 }, children: [_jsx("input", { value: step.start ?? "", onChange: (e) => update({ start: e.target.value || undefined }), placeholder: boots ? "#/orders" : "Where the reader left it", style: inputStyle }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => driver && update({ start: driver.currentPath() || undefined }), disabled: !driver, style: nowrap, title: "Use the screen the app is showing", children: "Use current" })] }), misroute && (_jsx("div", { style: warn, children: _jsxs("span", { children: ["That isn't a screen \u2014 it's an address. A screen is a route ", _jsx("strong", { children: "inside" }), " ", appName(apps, step.app), ", like ", _jsx("code", { children: "#/orders" }), ". To show something else, change the app above or this step's Display."] }) })), _jsx("p", { style: hint, children: boots
                                                    ? "Where the app opens. Navigate it on the left and press Use current rather than typing one."
                                                    : "Leave it blank to keep the app wherever the reader left it, or name a screen to take it there. Navigate it on the left and press Use current rather than typing one." })] }))] })), _jsxs(Field, { label: "Does", collapsible: true, children: [(step.actions ?? []).map((action, at) => (_jsxs("div", { style: { border: "1px solid #e3e0db", borderRadius: 8, padding: 10, marginBottom: 8 }, children: [_jsxs("div", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "What this does", style: track, children: ["click", "type", "wait"].map((kind) => (_jsx(Segment, { selected: action.do === kind, onClick: () => patchAction(at, blankAction(kind, action)), children: kind }, kind))) }), _jsx(ButtonRound, { size: "sm", variant: "tertiary", tone: "danger", icon: _jsx(X, { size: 13 }), onClick: () => update({ actions: (step.actions ?? []).filter((_, i) => i !== at) }), title: "Remove", "aria-label": "Remove this action", style: { marginLeft: "auto" } })] }), action.do === "wait" ? (_jsx("input", { type: "number", value: action.ms, onChange: (e) => patchAction(at, { do: "wait", ms: Number(e.target.value) || 0 }), placeholder: "400", style: { ...inputStyle, marginTop: 6 } })) : (_jsxs("div", { style: { marginTop: 6 }, children: [_jsx(Anchor, { mark: action.mark, byArea: false, onMark: (mark) => patchAction(at, { ...action, mark }), onPick: () => setPicking({ field: "action", at }), onDraw: () => { }, busy: picking?.field === "action" && picking.at === at, disabled: !driveable }), action.do === "type" && (_jsx("input", { value: action.text, onChange: (e) => patchAction(at, { do: "type", mark: action.mark, text: e.target.value }), placeholder: "Simpson", style: { ...inputStyle, marginTop: 6 } }))] }))] }, at))), _jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(Plus, { size: 15 }), onClick: () => update({ actions: [...(step.actions ?? []), { do: "click", mark: "" }] }), disabled: !step.app, children: "Add an action" }), _jsx("p", { style: hint, children: step.app
                                            ? "Done to the running app as the step opens, in order. A wait is for the gap a click opens — a menu's options don't exist until the menu does."
                                            : "A step with no app running has nothing to act on." })] }), _jsxs("div", { style: { display: "flex", gap: 6, margin: "18px 0" }, children: [_jsx(ButtonRound, { variant: "tertiary", icon: _jsx(ChevronUp, { size: 16 }), onClick: () => move(-1), disabled: index === 0, title: "Move up", "aria-label": "Move up" }), _jsx(ButtonRound, { variant: "tertiary", icon: _jsx(ChevronDown, { size: 16 }), onClick: () => move(1), disabled: index === steps.length - 1, title: "Move down", "aria-label": "Move down" }), _jsx(ButtonRound, { variant: "tertiary", icon: _jsx(Copy, { size: 16 }), onClick: duplicateStep, title: "Duplicate", "aria-label": "Duplicate" }), _jsx(ButtonRound, { variant: "tertiary", tone: "danger", icon: _jsx(Trash2, { size: 16 }), onClick: deleteStep, disabled: steps.length <= 1, title: "Delete", "aria-label": "Delete" })] }), !isSlide && (_jsxs(_Fragment, { children: [_jsx(Field, { label: "Eyebrow", children: _jsx(CopyInput, { value: step.eyebrow ?? "", onChange: (e) => update({ eyebrow: e.target.value }), placeholder: "Where the reader is (none)", rows: 1, style: { ...inputStyle, resize: "vertical" } }) }), _jsx(Field, { label: "Title", children: _jsx(CopyInput, { value: step.title ?? "", onChange: (e) => update({ title: e.target.value }), placeholder: "What this step is about (none)", rows: 2, style: { ...inputStyle, resize: "vertical" } }) }), _jsx(Field, { label: "Body", children: _jsx(CopyInput, { value: step.body ?? "", onChange: (e) => update({ body: e.target.value }), placeholder: "What the reader should do here (none)", rows: 4, style: { ...inputStyle, resize: "vertical" } }) }), _jsx(Field, { label: "Panel image", collapsible: true, children: _jsx(ImageField, { value: step.imageUrl ?? "", onChange: (v) => update({ imageUrl: v || undefined }), label: "Panel image" }) })] })), _jsxs(Field, { label: "Contents", collapsible: true, children: [_jsxs("label", { style: checkRow, children: [_jsx("input", { type: "checkbox", checked: !!step.listed, onChange: (e) => update({ listed: e.target.checked || undefined }), style: { accentColor: ACCENT } }), "List this step in the contents"] }), step.listed && (_jsx("input", { value: step.listLabel ?? "", onChange: (e) => update({ listLabel: e.target.value || undefined }), placeholder: contentsLabel || "Its name in the list", style: inputStyle })), step.listed && !contentsLabel && !step.listLabel?.trim() && (_jsx("p", { style: hint, children: "It has no title to list it by, so it's left out until it has a name here." })), step.listed && step.app && !boots && !step.start && (_jsx("p", { style: hint, children: "A jump here skips the steps before it, so give it a Screen above, or it opens wherever the reader was." })), !isSlide && (_jsxs("label", { style: { ...checkRow, marginTop: 10 }, children: [_jsx("input", { type: "checkbox", checked: !!step.showContents, onChange: (e) => update({ showContents: e.target.checked || undefined }), style: { accentColor: ACCENT } }), "Show the contents in this step's panel"] })), _jsx("input", { value: content.contentsTitle ?? "", onChange: (e) => {
                                            const contentsTitle = e.target.value || undefined;
                                            setContent((prev) => ({ ...prev, contentsTitle }));
                                        }, placeholder: "Title over the list (none)", "aria-label": "Contents title", style: { ...inputStyle, marginTop: 6 } }), _jsxs("p", { style: hint, children: ["The title is the same on every step that shows the contents. ", listedCount === 0
                                                ? "No step is listed yet."
                                                : `${listedCount} ${listedCount === 1 ? "step is" : "steps are"} listed. Each is a jump to its step, and the reader's section is marked.`] })] }), !isSlide && (_jsxs(_Fragment, { children: [_jsx(Field, { label: "Spotlight", collapsible: true, children: step.spotlight ? (_jsxs(_Fragment, { children: [_jsx(Anchor, { mark: marksOf(step.spotlight.mark).join(", "), area: step.spotlight.area, byArea: framed, onMark: (v) => {
                                                        const list = v.split(",").map((m) => m.trim()).filter(Boolean);
                                                        update({ spotlight: { ...step.spotlight, mark: list.length === 1 ? list[0] : list } });
                                                    }, onPick: () => setPicking({ field: "spotlight" }), onDraw: () => setDrawing({ field: "spotlight" }), busy: picking?.field === "spotlight" || drawing?.field === "spotlight", disabled: !framed && !driveable }), _jsxs("div", { style: { display: "flex", gap: 6, marginTop: 8, alignItems: "center" }, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "Spotlight shape", style: track, children: ["rect", "pill", "circle"].map((shape) => (_jsx(Segment, { selected: (step.spotlight.shape ?? "rect") === shape, onClick: () => update({ spotlight: { ...step.spotlight, shape } }), children: shape === "rect" ? "Rounded" : shape === "pill" ? "Pill" : "Circle" }, shape))) }), !framed && (_jsx("input", { type: "number", value: step.spotlight.pad ?? "", onChange: (e) => update({ spotlight: { ...step.spotlight, pad: e.target.value ? Number(e.target.value) : undefined } }), placeholder: "Pad", style: { ...inputStyle, width: 70 } }))] }), !framed && (_jsxs("label", { style: { ...hint, display: "flex", alignItems: "center", gap: 7, marginTop: 10 }, children: [_jsx("input", { type: "checkbox", checked: step.spotlight.fit === "content", onChange: (e) => update({ spotlight: { ...step.spotlight, fit: e.target.checked ? "content" : undefined } }) }), "Fit to content \u2014 wrap its text and icons, not its whole box"] })), _jsx("div", { style: { ...hint, marginTop: 10 }, children: "Move edges (px, + out / \u2212 in)" }), _jsx("div", { style: { display: "flex", gap: 6, marginTop: 4 }, children: ["top", "right", "bottom", "left"].map((side) => (_jsxs("label", { style: { ...hint, flex: 1, minWidth: 0 }, children: [side[0].toUpperCase() + side.slice(1), _jsx("input", { type: "number", value: step.spotlight.edges?.[side] ?? "", placeholder: "0", onChange: (e) => {
                                                                    const edges = { ...step.spotlight.edges, [side]: e.target.value ? Number(e.target.value) : undefined };
                                                                    const any = Object.values(edges).some((v) => v !== undefined);
                                                                    update({ spotlight: { ...step.spotlight, edges: any ? edges : undefined } });
                                                                }, style: inputStyle })] }, side))) }), _jsx(Slider, { label: "Spread", value: step.spotlight.spread ?? 26, min: 0, max: 96, unit: "px", onChange: (v) => update({ spotlight: { ...step.spotlight, spread: v === 26 ? undefined : v } }) }), _jsx(Slider, { label: "Strength", value: Math.round((step.spotlight.strength ?? SPOT_STRENGTH) * 100), min: 5, max: 100, unit: "%", onChange: (v) => update({ spotlight: { ...step.spotlight, strength: v === Math.round(SPOT_STRENGTH * 100) ? undefined : v / 100 } }) }), _jsxs("label", { style: { ...hint, display: "flex", alignItems: "center", gap: 7, marginTop: 10 }, children: [_jsx("input", { type: "checkbox", checked: !!step.spotlight.pulse, onChange: (e) => update({ spotlight: { ...step.spotlight, pulse: e.target.checked || undefined } }) }), "Pulse"] }), _jsxs("label", { style: { ...hint, display: "flex", alignItems: "center", gap: 7, marginTop: 6 }, children: [_jsx("input", { type: "checkbox", checked: !!step.spotlight.dim, onChange: (e) => update({ spotlight: { ...step.spotlight, dim: e.target.checked || undefined } }) }), "Dim the rest of the stage"] }), _jsxs("label", { style: { ...hint, display: "flex", alignItems: "center", gap: 7, marginTop: 6 }, children: [_jsx("input", { type: "checkbox", checked: !!step.spotlight.lock, onChange: (e) => update({ spotlight: { ...step.spotlight, lock: e.target.checked || undefined } }) }), "Block clicks everywhere else"] }), _jsx(Button, { variant: "ghost", size: "sm", tone: "danger", onClick: () => update({ spotlight: undefined }), style: { marginTop: 10 }, children: "Remove spotlight" })] })) : (_jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(Plus, { size: 15 }), onClick: () => update({ spotlight: {} }), children: "Add a spotlight" })) }), _jsxs(Field, { label: "Callouts", collapsible: true, children: [(step.callouts ?? []).map((callout, at) => (_jsxs("div", { style: { border: "1px solid #e3e0db", borderRadius: 8, padding: 10, marginBottom: 8 }, children: [_jsx(Anchor, { mark: callout.mark ?? "", area: callout.area, byArea: framed, onMark: (v) => patchCallout(at, { mark: v }), onPick: () => setPicking({ field: "callout", at }), onDraw: () => setDrawing({ field: "callout", at }), busy: (picking?.field === "callout" && picking.at === at) || (drawing?.field === "callout" && drawing.at === at), disabled: !framed && !driveable }), _jsx(CopyInput, { value: callout.text, onChange: (e) => patchCallout(at, { text: e.target.value }), rows: 2, placeholder: "What this element is for", style: { ...inputStyle, resize: "vertical", marginTop: 6 } }), _jsxs("div", { style: { display: "flex", gap: 6, marginTop: 6, alignItems: "center" }, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "Which side the callout sits on", style: track, children: ["auto", "top", "right", "bottom", "left"].map((side) => (_jsx(Segment, { selected: (callout.placement ?? "auto") === side, onClick: () => patchCallout(at, { placement: side === "auto" ? undefined : side }), children: side }, side))) }), _jsx(ButtonRound, { size: "sm", variant: "tertiary", tone: "danger", icon: _jsx(X, { size: 13 }), onClick: () => removeCallout(at), title: "Remove", "aria-label": "Remove callout", style: { marginLeft: "auto" } })] })] }, at))), _jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(Plus, { size: 15 }), onClick: addCallout, children: "Add a callout" }), _jsx("p", { style: hint, children: framed
                                                    ? "Anchored to an area of the stage, which an embed or a mock-up can't move out from under them."
                                                    : "Anchored to a mark, so they follow the element as the app reflows." })] }), _jsxs(Field, { label: "Advances on", collapsible: true, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "What advances this step", style: track, children: ADVANCE_KINDS.filter((k) => !framed || k.value === "manual").map((k) => (_jsx(Segment, { selected: step.advance.on === k.value, onClick: () => update({ advance: blankAdvance(k.value, step.advance) }), children: k.label }, k.value))) }), _jsx("p", { style: hint, children: framed
                                                    ? "Nothing can be observed inside an embed or a mock-up, so a step on one is left with the panel's button."
                                                    : ADVANCE_KINDS.find((k) => k.value === step.advance.on)?.hint }), step.advance.on === "manual" && (() => {
                                                const advance = step.advance;
                                                const shown = advance.button !== false;
                                                return (_jsxs(_Fragment, { children: [_jsxs("label", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#1a1a1a", cursor: "pointer", margin: "4px 0 8px" }, children: [_jsx("input", { type: "checkbox", checked: shown, onChange: (e) => update({ advance: { ...advance, button: e.target.checked ? undefined : false } }), style: { accentColor: ACCENT } }), "Show the button in the panel"] }), shown ? (_jsx("input", { value: advance.label ?? "", onChange: (e) => update({ advance: { ...advance, label: e.target.value || undefined } }), placeholder: "Button label (Next)", style: inputStyle })) : (_jsx("p", { style: hint, children: "The reader moves on with the toolbar's arrow or the \u2192 key." }))] }));
                                            })(), framed && step.advance.on !== "manual" && (_jsx("div", { style: warn, children: "This step waits for something inside the stage, which can't be seen from here. The player will show its button instead." })), !framed && (step.advance.on === "click" || step.advance.on === "path" || step.advance.on === "signal") && (_jsx(SimpleAdvance, { advance: step.advance, onChange: (a) => update({ advance: a }), onPick: () => setPicking({ field: "advance" }), picking: picking?.field === "advance", canPick: driveable, currentPath: driver?.currentPath() })), !framed && step.advance.on === "any" && (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [step.advance.of.map((a, at) => (_jsxs("div", { style: { border: "1px solid #e3e0db", borderRadius: 8, padding: 10 }, children: [_jsxs("div", { style: { display: "flex", gap: 6, marginBottom: 8, alignItems: "center" }, children: [_jsx(SegmentedControl, { size: "md", "aria-label": "What this way waits for", style: track, children: ["click", "path", "signal"].map((on) => (_jsx(Segment, { selected: a.on === on, onClick: () => updateAny(step.advance, at, blankAdvance(on, a), update), children: on }, on))) }), _jsx(ButtonRound, { size: "sm", variant: "tertiary", tone: "danger", icon: _jsx(X, { size: 13 }), onClick: () => {
                                                                            const any = step.advance;
                                                                            update({ advance: { ...any, of: any.of.filter((_, i) => i !== at) } });
                                                                        }, title: "Remove", "aria-label": "Remove this way", style: { marginLeft: "auto" } })] }), _jsx(SimpleAdvance, { advance: a, onChange: (next) => updateAny(step.advance, at, next, update), onPick: () => setPicking({ field: "any", at }), picking: picking?.field === "any" && picking.at === at, canPick: driveable, currentPath: driver?.currentPath() })] }, at))), _jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(Plus, { size: 15 }), onClick: () => {
                                                            const any = step.advance;
                                                            update({ advance: { ...any, of: [...any.of, { on: "click", mark: "" }] } });
                                                        }, style: undefined, children: "Add a way" })] }))] })] })), warning && (_jsxs("div", { style: warn, children: [warning, _jsx(ButtonRound, { size: "sm", variant: "tertiary", icon: _jsx(X, { size: 13 }), onClick: () => setWarning(null), "aria-label": "Dismiss", style: { flex: "none" } })] }))] })] })] }));
}
/** A fresh content of the given kind, keeping anything the old one can lend —
 * a new slide takes the panel's copy, so it opens on what was written. */
function blankContent(kind, from, step) {
    if (kind === "app")
        return { kind: "app" };
    if (kind === "embed")
        return { kind: "embed", url: from.kind === "embed" ? from.url : "" };
    if (kind === "slide") {
        if (from.kind === "slide")
            return from;
        const screen = newScreen();
        return {
            kind: "slide",
            screen: { ...screen, eyebrow: step.eyebrow ?? screen.eyebrow, title: step.title ?? screen.title, body: step.body ?? screen.body },
        };
    }
    return { kind: "image", src: from.kind === "image" ? from.src : "", fit: from.kind === "image" ? from.fit : undefined };
}
/** The eyebrow, title and body move with the step when it crosses between
 * the panel and a slide: a slide carries its own copy, so the panel's moves
 * into it, and leaving a slide hands its copy back to the panel. */
function carryCopy(kind, step, from) {
    if ((kind === "slide") === (from.kind === "slide"))
        return {};
    if (from.kind === "slide") {
        const { eyebrow, title, body } = from.screen;
        return { eyebrow, title, body };
    }
    return { eyebrow: undefined, title: undefined, body: undefined };
}
/** A fresh action of the given kind, keeping the mark the old one was on. */
function blankAction(kind, from) {
    const mark = from.do === "wait" ? "" : from.mark;
    if (kind === "wait")
        return { do: "wait", ms: 400 };
    if (kind === "click")
        return { do: "click", mark };
    return { do: "type", mark, text: from.do === "type" ? from.text : "" };
}
/** Where a spotlight or a callout points: a mark on a driveable stage, an area
 * on one that can only be shown. The same field, because it is the same idea —
 * only the way of naming the spot differs. */
function Anchor({ mark, area, byArea, onMark, onPick, onDraw, busy, disabled }) {
    if (byArea) {
        const at = area ? `${Math.round(area.x * 100)}%, ${Math.round(area.y * 100)}% · ${Math.round(area.w * 100)}×${Math.round(area.h * 100)}` : "Nothing yet";
        return (_jsxs("div", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [_jsx("span", { style: { ...inputStyle, display: "flex", alignItems: "center", color: area ? "#1a1a1a" : "#8a857d", fontSize: 12 }, children: at }), _jsx(Button, { size: "sm", variant: busy ? "primary" : "ghost", icon: _jsx(Square, { size: 14 }), onClick: onDraw, disabled: disabled, title: disabled ? "Needs the stage" : "Drag the area on the stage", style: nowrap, children: "Draw" })] }));
    }
    return (_jsxs("div", { style: { display: "flex", gap: 6 }, children: [_jsx("input", { value: mark, onChange: (e) => onMark(e.target.value), placeholder: "Mark id, or pick an element", style: inputStyle }), _jsx(Button, { size: "sm", variant: busy ? "primary" : "ghost", icon: _jsx(Crosshair, { size: 14 }), onClick: onPick, disabled: disabled, title: disabled ? "Needs a code stage" : "Pick it by clicking the app", style: nowrap, children: "Pick" })] }));
}
/** One adjustable number, dragged rather than typed so its effect can be
 * watched on the stage as it changes. */
function Slider({ label, value, min, max, unit, onChange }) {
    return (_jsxs("label", { style: { ...hint, display: "flex", alignItems: "center", gap: 8, marginTop: 8 }, children: [_jsx("span", { style: { width: 58, flex: "none" }, children: label }), _jsx("input", { type: "range", min: min, max: max, value: value, onChange: (e) => onChange(Number(e.target.value)), style: { flex: 1, minWidth: 0, accentColor: ACCENT } }), _jsxs("span", { style: { width: 40, flex: "none", textAlign: "right", fontVariantNumeric: "tabular-nums" }, children: [value, unit] })] }));
}
/** Replace one branch of an "any" advance. */
function updateAny(any, at, next, update) {
    update({ advance: { ...any, of: any.of.map((a, i) => (i === at ? next : a)) } });
}
/** A fresh advance of the given kind, keeping anything the old one can lend. */
function blankAdvance(on, from) {
    const mark = from && "mark" in from ? from.mark : "";
    switch (on) {
        case "manual":
            return { on: "manual" };
        case "click":
            return { on: "click", mark };
        case "path":
            return { on: "path", path: "" };
        case "signal":
            return { on: "signal", name: "" };
        case "any":
            return { on: "any", of: [from && from.on !== "any" && from.on !== "manual" ? from : { on: "click", mark }] };
    }
}
function SimpleAdvance({ advance, onChange, onPick, picking, canPick, currentPath }) {
    if (advance.on === "click") {
        return (_jsx(Anchor, { mark: advance.mark, byArea: false, onMark: (mark) => onChange({ on: "click", mark }), onPick: onPick, onDraw: () => { }, busy: picking, disabled: !canPick }));
    }
    if (advance.on === "path") {
        return (_jsxs("div", { style: { display: "flex", gap: 6 }, children: [_jsx("input", { value: advance.path, onChange: (e) => onChange({ on: "path", path: e.target.value }), placeholder: "#/settings", style: inputStyle }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => currentPath && onChange({ on: "path", path: currentPath }), disabled: !currentPath, style: nowrap, children: "Use current" })] }));
    }
    if (advance.on === "signal") {
        return _jsx("input", { value: advance.name, onChange: (e) => onChange({ on: "signal", name: e.target.value }), placeholder: "settings-saved", style: inputStyle });
    }
    return null;
}
const shell = {
    position: "fixed", inset: 0, zIndex: 55, background: "#e9e7e3", color: "#1a1a1a", display: "flex", flexDirection: "column",
};
const toolbar = {
    height: 60, flexShrink: 0, background: "#fff", borderBottom: "1px solid #e3e0db",
    display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px",
};
const rail = {
    width: 184, flexShrink: 0, background: "#f3f1ed", borderRight: "1px solid #e3e0db",
    overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 8,
};
const inspector = {
    width: 360, flexShrink: 0, background: "#fff", borderLeft: "1px solid #e3e0db", overflowY: "auto", padding: 18, paddingBottom: 104,
};
/** A segmented control holds as many options as the walkthrough has, and a
 * walkthrough that crosses four apps has a row the panel can't fit. Scrolling
 * the track keeps that row inside the inspector instead of pushing the whole
 * panel sideways; the thumb is positioned within the track, so it travels with
 * it. */
const track = { maxWidth: "100%", overflowX: "auto" };
/** The band that opens each run of steps sharing a stage. Derived from the
 * steps, so dragging one into another run simply moves the band. */
const runBand = {
    display: "flex", alignItems: "center", gap: 5, margin: "2px 0 6px",
    fontSize: 9.5, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: "#8a857d",
};
const hint = { fontSize: 11, color: "#8a857d", margin: "7px 0 0", lineHeight: 1.5 };
/** A checkbox and its sentence, as the advance's button switch has. */
const checkRow = { display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#1a1a1a", cursor: "pointer", margin: "4px 0 8px" };
const warn = {
    display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, lineHeight: 1.5,
    background: "#fff8e6", border: "1px solid #f0dca8", color: "#6b5516", borderRadius: 8, padding: 10, marginTop: 8,
};
const pickBanner = {
    position: "absolute", top: 14, left: "50%", transform: "translateX(-50%)",
    display: "flex", alignItems: "center", gap: 8, background: "#fff", border: `1px solid ${ACCENT}`,
    borderRadius: 999, padding: "7px 8px 7px 14px", fontSize: 13, fontWeight: 600, color: "#1a1a1a",
    boxShadow: "0 8px 24px rgba(0,0,0,0.25)", zIndex: 5,
};
const pickCancel = {
    width: 24, height: 24, borderRadius: "50%", border: "none", background: "#f0eeea",
    color: "#5a554e", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
};
/** A button that spans the list it ends, and one that must not wrap beside a
 * field. Everything else about these comes from the variant. */
const fill = { width: "100%", justifyContent: "center" };
const nowrap = { whiteSpace: "nowrap", flex: "none" };
//# sourceMappingURL=WalkthroughBuilder.js.map