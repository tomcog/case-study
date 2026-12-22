// ─── Walkthrough content ───────────────────────────────────────────
// A walkthrough is the second kind of project: a side panel of stepped copy
// beside whatever that copy is about. Every step says three things for itself,
// and they are independent of one another:
//
//   app      which ingested app is RUNNING, or none. A step that names the
//            same app as the step before it keeps that app's document alive,
//            so whatever the reader did carries forward. Naming a different
//            one throws the old document away and boots the new app.
//   content  what is VISIBLE: that app, a framed URL, an image, or a slide.
//            Anything but the app hides it without stopping it, so the step
//            after can pick the reader up where they left off.
//   actions  what the step DOES to the running app as it opens: click a mark,
//            type into one. The app is same-origin, so this needs nothing of
//            it beyond the marks a highlight already needs.
//
// Every step stores its own `app` — there is no "same as before" value. A new
// step copies the previous step's as its starting value and is independent
// after, so moving a step never silently re-homes the ones around it, and the
// control can always say truthfully what the step it belongs to is running.
//
// A "run" is then just consecutive steps holding the same app, which is what
// the rail bands. It is derived every time and never stored: there is nothing
// to get out of step with the steps themselves.
//
// An ingested app has to hold up two rules, and ingesting one means making
// them true of it:
//   1. hash routes, so a step's screen is an assignment rather than a load
//   2. built with base "./", since it is served from its own folder
// Anything in it can then be pointed at: picking keeps an element's
// data-walkthrough="<id>" when it has one, and its path in the page when it
// doesn't (see driver.ts). A mark is still worth adding to anything a demo
// leans on, since it survives a re-ingest that moves the element.
import { plainCopy } from "../ui/renderStyledText.js";
import { newScreen } from "../slide.js";
/** What a new project starts as: one step displaying a blank slide, running nothing, with no copy —
 * an unfilled field is left out of the layout rather than shown as a stand-in. */
export const DEFAULT_WALKTHROUGH = {
    steps: [{ id: "step-1", content: { kind: "slide", screen: newScreen() }, advance: { on: "manual" } }],
};
/** What a step shows, defaulted. */
export const contentOf = (step) => step?.content ?? { kind: "app" };
/** The slide a step displays, if it displays one. */
export const slideOf = (step) => {
    const content = contentOf(step);
    return content.kind === "slide" ? content.screen : undefined;
};
/** What to call a step in a list. A step displaying a slide has no panel to
 * put copy in — the slide carries its own — so the slide's copy is the only
 * copy that step has. Anything in the step's own fields was authored before
 * it became a slide and can't be seen, so it doesn't get to name it. */
export function stepLabel(step) {
    const slide = slideOf(step);
    // A blank field holds a place on the slide, but it's no name.
    const plain = (text) => (text && plainCopy(text).trim()) || undefined;
    return slide ? { eyebrow: plain(slide.eyebrow), title: plain(slide.title) } : { eyebrow: plain(step?.eyebrow), title: plain(step?.title) };
}
/** The project's contents: its listed steps, in order, each named by its list
 * label or else its title. Derived every time, like `appRuns`, so it can't fall
 * out of step with the steps. A listed step with nothing to call it is left out
 * rather than drawn as a blank line. */
export function contentsOf(steps) {
    return steps.flatMap((step, index) => {
        if (!step.listed)
            return [];
        // One line in a list: a title's line breaks fold into spaces.
        const label = (plainCopy(step.listLabel ?? "") || stepLabel(step).title || "").replace(/\s+/g, " ").trim();
        return label ? [{ index, label }] : [];
    });
}
/** Which entry the reader is in: the last listed step at or before where they
 * are, or -1 before the first. */
export function currentEntry(contents, at) {
    let current = -1;
    contents.forEach((entry, n) => entry.index <= at && (current = n));
    return current;
}
/** Whether what's on screen can be read into — marks, live geometry, advancing
 * on what the reader does. Only a running app can; an embed is another origin
 * and an image is a picture. */
export const isLive = (step) => !!step?.app && contentOf(step).kind === "app";
/** Whether this step boots its app rather than inheriting a running one. The
 * first step always boots; after that it is a step whose app differs from the
 * one before it. */
export function bootsApp(steps, index) {
    const step = steps[index];
    if (!step?.app)
        return false;
    return index === 0 || steps[index - 1]?.app !== step.app;
}
/** The steps grouped into the runs that share an app. Derived, never stored:
 * a run is just "consecutive steps holding the same app", so reordering steps
 * can't put the grouping out of step with them. */
export function appRuns(steps) {
    const out = [];
    steps.forEach((step, i) => {
        const app = step.app ?? null;
        const last = out[out.length - 1];
        if (last && last.app === app)
            last.to = i;
        else
            out.push({ app, from: i, to: i });
    });
    return out;
}
/** Every mark a step points at, spotlight and callouts together, in the order
 * they were authored and without repeats. Empty unless the app is on screen,
 * where the same things are anchored by rectangle instead. */
export function stepMarks(step) {
    const mark = step?.spotlight?.mark;
    const ids = !mark ? [] : Array.isArray(mark) ? [...mark] : [mark];
    for (const callout of step?.callouts ?? []) {
        if (callout.mark && !ids.includes(callout.mark))
            ids.push(callout.mark);
    }
    return ids;
}
//# sourceMappingURL=types.js.map