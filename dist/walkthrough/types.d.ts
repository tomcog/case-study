import type { ProjectPreview, Screen } from "../core.js";
/** What a step shows. The app named by `WalkthroughStep.app` keeps running
 * whichever of these is on screen. */
export type StepContent = 
/** The running app itself. Nothing to show if the step names no app. */
{
    kind: "app";
}
/** Any URL in a frame — a Figma prototype, a live site. The reader can click
 * inside it; nothing outside it can see them do it, so a step on one is
 * anchored by area and left by the panel's button. */
 | {
    kind: "embed";
    url: string;
    width?: number;
    minWidth?: number;
}
/** A still. Same anchoring and the same way out as an embed. */
 | {
    kind: "image";
    src: string;
    fit?: "center" | "fill";
}
/** A composed slide, on the fixed 1280×720 canvas the case-study layouts are
 * drawn on. It carries its own copy, so the panel steps aside and the slide
 * takes the whole viewport. The app keeps running behind it either way, so a
 * slide between two demo steps doesn't cost the reader their work. */
 | {
    kind: "slide";
    screen: Screen;
};
/** Something the step does to the running app as it opens, in order.
 *
 * Both reach the app the way a reader would — through its DOM, by mark — so
 * neither needs anything added to the app. `wait` is for the gap a click
 * opens: a menu's options don't exist until the menu does. */
export type StepAction = {
    do: "click";
    mark: string;
} | {
    do: "type";
    mark: string;
    text: string;
} | {
    do: "wait";
    ms: number;
};
/** A rectangle on the stage, in fractions of its width and height (0–1).
 *
 * An embed and an image anchor to one of these rather than to a mark. Marks
 * exist because a live app reflows, scrolls and changes with its data, so a
 * position that was right when it was authored wouldn't stay right. Neither of
 * those reflows — and neither can be measured anyway — so a rectangle is both
 * safe and the only thing available. */
export interface Area {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface Spotlight {
    /** One or more targets — mark ids, or `css:` paths for unmarked elements —
     * when the app is what's on screen. The first is what gets revealed. */
    mark?: string | string[];
    /** Where to draw it over an embed or an image, which have no marks. */
    area?: Area;
    /** The glow's outline (Figma: `Highlight`, 978:3268). `rect` (the default)
     * and `pill` follow the element's box; `circle` rings its longer side, as
     * the Figma does. */
    shape?: "rect" | "pill" | "circle";
    /** Clear space between the element and the glow, in app px (default 6).
     * Marks only. */
    pad?: number;
    /** Wrap what's inside the element — its text, icons and fields — rather
     * than its whole box, so a wide cell holding a short name is lit around the
     * name. Measured live, so it follows the content as it changes. Marks only. */
    fit?: "content";
    /** Move each edge after everything else, in px: out when positive, in when
     * negative. For the part of an element a demo is actually about. */
    edges?: {
        top?: number;
        right?: number;
        bottom?: number;
        left?: number;
    };
    /** How far the glow reaches out from the element, in px (default 26, the
     * Figma's). */
    spread?: number;
    /** The glow's opacity where it meets the element, fading to nothing at
     * `spread` (0–1, default 0.38, the Figma's). */
    strength?: number;
    /** Breathe in and out, for an element that is easy to miss. Still under
     * reduced motion. */
    pulse?: boolean;
    /** Dim the rest of the frame (default false). Off leaves the app at full
     * strength with only the glow to draw the eye. */
    dim?: boolean;
    /** Block clicks everywhere but the marked element. Independent of `dim`:
     * the shield is there either way, it just isn't visible without it. */
    lock?: boolean;
}
/** A label pointing at something on screen: a mark on a running app, a
 * rectangle on an embed or an image. */
export interface Callout {
    mark?: string;
    area?: Area;
    /** The copy, in the same inline markup as the panel's. The bubble is as
     * wide as it, up to a limit, and a callout with none isn't drawn. */
    text: string;
    /** Which side of the element it sits on. Given, it is kept, and the bubble
     * is held inside the stage where that side has no room; absent, it goes on
     * whichever side has room. */
    placement?: "top" | "right" | "bottom" | "left";
    /** Nudge from that position, in frame pixels. */
    offset?: {
        x?: number;
        y?: number;
    };
}
export type StepAdvance = 
/** The reader moves on themselves. `button: false` leaves the panel's
 * button out, as a slide can, so the toolbar's arrow and the arrow key are
 * the way on; absent shows it. */
{
    on: "manual";
    label?: string;
    button?: false;
} | {
    on: "click";
    mark: string;
} | {
    on: "path";
    path: string;
} | {
    on: "signal";
    name: string;
} | {
    on: "any";
    of: StepAdvance[];
};
export interface WalkthroughStep {
    /** Stable id. Deep links key off it. */
    id: string;
    /** The panel's copy. A step displaying a slide has no panel — the slide
     * covers the viewport and carries its own copy — so these four say nothing
     * on one, and the builder doesn't offer them there. `stepLabel` is how a
     * list asks a step what it's called without having to know which it is. */
    eyebrow?: string;
    title?: string;
    /** In the same inline markup as a screen's text fields. */
    body?: string;
    /** Panel illustration, and what stands in for the frame on a small screen. */
    imageUrl?: string;
    /** The ingested app running behind this step, by id. Absent is "none": no
     * app at all, which is a choice rather than a fallback. */
    app?: string;
    /** Which screen the app shows, as a hash route ("#/orders"). On a step that
     * boots the app — one whose `app` differs from the step before it — it is
     * where the app opens, and absent is the app's default screen. On the rest
     * the app is already open and the reader may have moved around in it, so
     * absent leaves them where they are; set, it routes the app there without
     * reloading it, so anything the route doesn't name carries forward. */
    start?: string;
    /** What this step shows. Defaults to the running app. */
    content?: StepContent;
    /** Performed on the running app as the step opens, in order. */
    actions?: StepAction[];
    /** Drawn over the stage, so neither means anything on a step displaying a
     * slide: the slide covers the stage outright. */
    spotlight?: Spotlight;
    /** Labels pointing at parts of what's on screen, shown for as long as the
     * step is. */
    callouts?: Callout[];
    /** What carries the reader on. A slide is always `manual`: it has no panel
     * to put a button in, so it is clicked through like a deck. */
    advance: StepAdvance;
    /** ms to wait before the panel offers a way past this step (default 12000). */
    nudgeAfter?: number;
    /** Lets Ask AI Tom offer a jump to another step while the reader is on this
     * one. Off everywhere else, so an answer can't pull a reader out of the
     * sequence mid-presentation; the last step always allows it. */
    askLinks?: boolean;
    /** Lists this step in the project's contents, a jump to it. Which steps are
     * listed is the author's choice, not every step: the contents names the
     * sections, and the steps inside one aren't sections. The flag lives on the
     * step so reordering or deleting one can't leave the list pointing wrong. */
    listed?: boolean;
    /** What the contents calls this step, where its title reads too long in a
     * list. Absent is its title (`stepLabel`). */
    listLabel?: string;
    /** Shows the contents in this step's panel, under its copy. A slide has no
     * panel, so it means nothing on one. */
    showContents?: boolean;
}
export interface WalkthroughContent {
    schemaVersion?: number;
    title?: string;
    draft?: boolean;
    preview?: ProjectPreview;
    /** Which side the copy sits on (default "left"). */
    panelSide?: "left" | "right";
    /** The heading over the contents, wherever a step shows it. One for the
     * project, since every step shows the same list. Absent is no heading. */
    contentsTitle?: string;
    /** Ask AI Tom about this project. What it answers from is the project's
     * ask.md beside project.json, read by the host's endpoint, never shipped. */
    ask?: {
        /** Shows the FAB, where the host has given an endpoint and an id. */
        enabled?: boolean;
        /** The suggestion pills before the first question (ASK_SUGGESTIONS by default). */
        suggestions?: string[];
        /** The Google Doc ask.md is pulled from, in ProjectBuilder. Pulling
         * replaces ask.md; nothing reads the Doc when a question is asked. */
        source?: string;
    };
    steps: WalkthroughStep[];
}
/** What a new project starts as: one step displaying a blank slide, running nothing, with no copy —
 * an unfilled field is left out of the layout rather than shown as a stand-in. */
export declare const DEFAULT_WALKTHROUGH: WalkthroughContent;
/** What a step shows, defaulted. */
export declare const contentOf: (step?: WalkthroughStep) => StepContent;
/** The slide a step displays, if it displays one. */
export declare const slideOf: (step?: WalkthroughStep) => Screen | undefined;
/** What to call a step in a list. A step displaying a slide has no panel to
 * put copy in — the slide carries its own — so the slide's copy is the only
 * copy that step has. Anything in the step's own fields was authored before
 * it became a slide and can't be seen, so it doesn't get to name it. */
export declare function stepLabel(step?: WalkthroughStep): {
    eyebrow?: string;
    title?: string;
};
export interface ContentsEntry {
    /** The listed step's index in `steps`. */
    index: number;
    label: string;
}
/** The project's contents: its listed steps, in order, each named by its list
 * label or else its title. Derived every time, like `appRuns`, so it can't fall
 * out of step with the steps. A listed step with nothing to call it is left out
 * rather than drawn as a blank line. */
export declare function contentsOf(steps: WalkthroughStep[]): ContentsEntry[];
/** Which entry the reader is in: the last listed step at or before where they
 * are, or -1 before the first. */
export declare function currentEntry(contents: ContentsEntry[], at: number): number;
/** Whether what's on screen can be read into — marks, live geometry, advancing
 * on what the reader does. Only a running app can; an embed is another origin
 * and an image is a picture. */
export declare const isLive: (step?: WalkthroughStep) => boolean;
/** Whether this step boots its app rather than inheriting a running one. The
 * first step always boots; after that it is a step whose app differs from the
 * one before it. */
export declare function bootsApp(steps: WalkthroughStep[], index: number): boolean;
export interface AppRun {
    /** The ingested app's id, or null for the steps running nothing. */
    app: string | null;
    /** Inclusive step indices. */
    from: number;
    to: number;
}
/** The steps grouped into the runs that share an app. Derived, never stored:
 * a run is just "consecutive steps holding the same app", so reordering steps
 * can't put the grouping out of step with them. */
export declare function appRuns(steps: WalkthroughStep[]): AppRun[];
/** Every mark a step points at, spotlight and callouts together, in the order
 * they were authored and without repeats. Empty unless the app is on screen,
 * where the same things are anchored by rectangle instead. */
export declare function stepMarks(step?: WalkthroughStep): string[];
