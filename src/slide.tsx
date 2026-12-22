// ─── Slides ────────────────────────────────────────────────────────
// A slide is a screen composed on the fixed 1280×720 canvas: the ten layouts
// and the fields each of them uses. This file is only the slide itself — what
// a new one starts as, the one way of putting it on screen, and the one set
// of controls it is edited with, so no two of them can drift apart.

import { RED, DEFAULT_ACCENT } from "./theme.js";
import {
  ACCENT, THEMES,
  buttonAction, screenTheme, bleedBg, backdropFor, foldIntroImage, Stage, ScreenView,
} from "./core.js";
import type { ScreenLayout, Theme, Screen } from "./core.js";
import { Checkbox, Segment, SegmentedControl } from "@tomcoggia/ui";
import {
  MetricsEditor, ImageField, OverviewEditor, GalleryEditor, StatEditor, Field, ColorInput,
  ListEditor, CopyInput, inputStyle,
} from "./editors.js";

const LAYOUTS: { value: ScreenLayout; label: string }[] = [
  { value: "cover", label: "Title Card" },
  { value: "overview", label: "Intro" },
  { value: "basic1", label: "Basic - 1 Column" },
  { value: "basic2", label: "Basic - 2 Column" },
  { value: "quote", label: "Quote" },
  { value: "metrics", label: "Metrics" },
  { value: "gallery", label: "Gallery" },
  { value: "showcase", label: "Annotated" },
  { value: "bento", label: "Bento" },
  { value: "video", label: "Video" },
];

export function newScreen(): Screen {
  return {
    id: `s-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    layout: "basic1",
    basicTheme: "light",
    theme: "light",
    bg: THEMES.light.bg,
    fg: THEMES.light.fg,
    accent: DEFAULT_ACCENT,
  };
}


/** A slide on screen: the stage scaled to its parent, the bleed and backdrop
 * that fill the letterbox margins, and the screen drawn on the canvas. Every
 * place a slide appears goes through here — the player, the builder's canvas
 * and the project list's thumbnail — so a slide can't look like three
 * slightly different things depending on who drew it.
 *
 * `play` runs the entrance; a builder leaves it off, because the slide is
 * being edited rather than arrived at. `reduced` picks the reduced-motion
 * variants. */
export function SlideView({ screen, play = false, reduced = false, logoSrc, onAnnotationMove, footnote, onNext }: {
  screen: Screen;
  play?: boolean;
  reduced?: boolean;
  logoSrc?: string;
  /** Dragging a showcase annotation to a new spot on its image. Only the
   * annotated layout has any, and ScreenView hands it to that layout alone,
   * so a caller doesn't have to know which one that is. */
  onAnnotationMove?: (id: string, x: number, y: number) => void;
  /** A line the host sets at the foot of the content area, after the build. */
  footnote?: string;
  /** What a next button on the slide does: the player moves on a step. */
  onNext?: () => void;
}) {
  return (
    <Stage key={screen.id} background={bleedBg(screen)} backdrop={backdropFor(screen)}>
      <ScreenView screen={screen} play={play} reduced={reduced} logoSrc={logoSrc} onAnnotationMove={onAnnotationMove} footnote={footnote} onNext={onNext} />
    </Stage>
  );
}

/** Which half of the slide something sits in. Absent is the left. */
function SideField({ label, value = "left", onChange }: { label: string; value?: "left" | "right"; onChange: (side: "left" | "right") => void }) {
  return (
    <Field label={label}>
      <div style={{ display: "flex", gap: 6 }}>
        {([["left", "Left"], ["right", "Right"]] as const).map(([val, text]) => {
          const active = value === val;
          return <button key={val} onClick={() => onChange(val)} style={{ flex: 1, padding: "8px 0", fontSize: 12, fontWeight: 600, cursor: "pointer", borderRadius: 6, border: `1px solid ${active ? ACCENT : "#dcd8d2"}`, background: active ? ACCENT : "#fff", color: active ? "#fff" : "#5a554e" }}>{text}</button>;
        })}
      </div>
    </Field>
  );
}

/** Everything about one slide: its layout and the fields that layout uses.
 * Lifted out of the builder so a step displaying a slide edits it with exactly
 * the same controls, rather than a second set that drifts. */
export function SlideFields({ screen, update, logoSrc }: {
  screen: Screen;
  update: (patch: Partial<Screen>) => void;
  logoSrc?: string;
}) {
  const button = buttonAction(screen);
  return (
    <>
        <Field label="Layout" collapsible>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {LAYOUTS.map((l) => (
              <button key={l.value} onClick={() => update(foldIntroImage({ ...screen, layout: l.value }))}
                style={{
                  fontSize: 12, padding: "8px 6px", borderRadius: 6, cursor: "pointer",
                  border: screen.layout === l.value ? `1.5px solid ${ACCENT}` : "1px solid #dcd8d2",
                  background: screen.layout === l.value ? "#fff5f6" : "#fff", color: "#1a1a1a",
                }}>{l.label}</button>
            ))}
          </div>
        </Field>

        <Field label="Notes">
          <textarea aria-label="Notes" value={screen.notes ?? ""} onChange={(e) => update({ notes: e.target.value || undefined })} placeholder="Only shown here, never on the slide" rows={5} style={{ ...inputStyle, resize: "vertical" }} />
        </Field>

        <Field label="Eyebrow">
          <CopyInput value={screen.eyebrow ?? ""} onChange={(e) => update({ eyebrow: e.target.value })} placeholder="(none)" rows={1} style={{ ...inputStyle, resize: "vertical" }} />
        </Field>

        <Field label="Title">
          <CopyInput value={screen.title ?? ""} onChange={(e) => update({ title: e.target.value })} placeholder="(none)" rows={2} style={{ ...inputStyle, resize: "vertical" }} />
        </Field>

        {!["metrics", "showcase"].includes(screen.layout) && (
          <Field label={screen.layout === "bento" ? "Body (text cell)" : "Body"}>
            <CopyInput value={screen.body ?? ""} onChange={(e) => update({ body: e.target.value })} placeholder="(none)" rows={4} style={{ ...inputStyle, resize: "vertical" }} />
          </Field>
        )}

        {["cover", "overview", "basic1", "basic2"].includes(screen.layout) && (
          <>
            <Field label="">
              <Checkbox size="md" label="List" checked={screen.list !== undefined} onChange={(e) => update({ list: e.target.checked ? [""] : undefined })} />
            </Field>
            {screen.list && <ListEditor items={screen.list} onChange={(list) => update({ list })} />}
            <Field label="">
              <Checkbox size="md" label="Image" checked={screen.bodyImage !== undefined} onChange={(e) => update({ bodyImage: e.target.checked ? "" : undefined })} />
            </Field>
            {screen.bodyImage !== undefined && <ImageField label="" value={screen.bodyImage} onChange={(v) => update({ bodyImage: v })} />}
          </>
        )}

        {screen.layout === "video" && (
          <Field label="Video URL">
            <input value={screen.videoUrl ?? ""} onChange={(e) => update({ videoUrl: e.target.value })} placeholder="YouTube / Vimeo / .mp4 URL" style={inputStyle} />
          </Field>
        )}

        {screen.layout === "metrics" && (
          <MetricsEditor metrics={screen.metrics ?? []} onChange={(metrics) => update({ metrics })} />
        )}

        {screen.layout === "overview" && (
          <OverviewEditor label="Data points" items={screen.items ?? []} onChange={(items) => update({ items })} />
        )}

        {screen.layout === "gallery" && (
          <GalleryEditor images={screen.images ?? []} onChange={(images) => update({ images })} />
        )}

        {screen.layout === "showcase" && (
          <>
            <ImageField value={screen.imageUrl ?? ""} onChange={(v) => update({ imageUrl: v })} />
            <OverviewEditor label="Annotations" items={screen.items ?? []} onChange={(items) => update({ items })} />
          </>
        )}

        {screen.layout === "bento" && (
          <>
            <ImageField label="Large image" value={screen.imageUrl ?? ""} onChange={(v) => update({ imageUrl: v })} />
            <ImageField label="Small image" value={screen.imageUrl2 ?? ""} onChange={(v) => update({ imageUrl2: v })} />
            <StatEditor stat={screen.metrics?.[0]} onChange={(stat) => update({ metrics: [stat] })} />
          </>
        )}

        {(screen.layout === "basic1" || screen.layout === "basic2" || screen.layout === "cover" || screen.layout === "overview" || screen.layout === "quote") && (
          <>
            <Field label="Theme">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {(screen.layout === "basic2" || screen.layout === "overview"
                  ? ([["light", "Light", "#ffffff"], ["dark", "Dark", "#000000"], ["red", "Red", RED]] as const)
                  : ([["light", "Light", "#ffffff"], ["dark", "Dark", "#000000"], ["red", "Red", RED], ["image", "Image", "linear-gradient(135deg,#9a9a9a,#d8d8d8)"]] as const)
                ).map(([val, label, swatch]) => {
                  const active = (screen.basicTheme ?? "light") === val;
                  return (
                    <button key={val} onClick={() => update({ basicTheme: val })}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 12, padding: "9px 6px", borderRadius: 6, cursor: "pointer",
                        border: active ? `1.5px solid ${ACCENT}` : "1px solid #dcd8d2", background: active ? "#fff5f6" : "#fff", color: "#1a1a1a" }}>
                      <span style={{ width: 14, height: 14, borderRadius: 4, background: swatch, border: "1px solid #cfcbc4" }} />
                      {label}
                    </button>
                  );
                })}
              </div>
            </Field>

            {(screen.layout === "basic1" || screen.layout === "cover" || screen.layout === "quote") && (screen.basicTheme ?? "light") === "image" && (
              <>
                <ImageField label="Left image" value={screen.imageUrl ?? ""} onChange={(v) => update({ imageUrl: v })}
                  overlay={screen.overlay !== false} onOverlayChange={(v) => update({ overlay: v })}
                  mono={screen.mono === true} onMonoChange={(v) => update({ mono: v || undefined })} />
                <Field label="Text color">
                  <div style={{ display: "flex", gap: 6 }}>
                    {([["White", false], ["Black", true]] as const).map(([label, dark]) => {
                      const active = !!screen.imageTextDark === dark;
                      return <button key={label} onClick={() => update({ imageTextDark: dark })} style={{ flex: 1, padding: "8px 0", fontSize: 12, fontWeight: 600, cursor: "pointer", borderRadius: 6, border: `1px solid ${active ? ACCENT : "#dcd8d2"}`, background: active ? ACCENT : "#fff", color: active ? "#fff" : "#5a554e" }}>{label}</button>;
                    })}
                  </div>
                </Field>
              </>
            )}

            {screen.layout === "overview" && (
              <>
                <SideField label="Text side" value={screen.basicTextSide} onChange={(basicTextSide) => update({ basicTextSide })} />
                <Field label="">
                  <Checkbox size="md" label="Half-slide image" checked={screen.introImage === true} onChange={(e) => update({ introImage: e.target.checked || undefined })} />
                </Field>
                {screen.introImage && (
                  <>
                    <ImageField label="" value={screen.imageUrl ?? ""} onChange={(v) => update({ imageUrl: v })}
                      overlay={screen.overlay !== false} onOverlayChange={(v) => update({ overlay: v })}
                      mono={screen.mono === true} onMonoChange={(v) => update({ mono: v || undefined })} />
                    <SideField label="Image side" value={screen.introImageSide} onChange={(introImageSide) => update({ introImageSide })} />
                  </>
                )}
              </>
            )}

            {screen.layout === "basic2" && (
              <>
                <SideField label="Text side" value={screen.basicTextSide} onChange={(basicTextSide) => update({ basicTextSide })} />
                <Field label="Image">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                    {([["off", "Off"], ["fit", "Fit"], ["fill", "Fill"], ["bleed", "Bleed"], ["desktop", "Desktop"], ["mobile", "Mobile"]] as const).map(([val, label]) => {
                      const active = (screen.basicImage ?? "off") === val;
                      return <button key={val} onClick={() => update({ basicImage: val })} style={{ padding: "8px 0", fontSize: 12, fontWeight: 600, cursor: "pointer", borderRadius: 6, border: `1px solid ${active ? ACCENT : "#dcd8d2"}`, background: active ? ACCENT : "#fff", color: active ? "#fff" : "#5a554e" }}>{label}</button>;
                    })}
                  </div>
                </Field>
                {(screen.basicImage ?? "off") !== "off" && (
                  <ImageField value={screen.imageUrl ?? ""} onChange={(v) => update({ imageUrl: v })}
                    {...(screen.basicImage === "fill" || screen.basicImage === "bleed"
                      ? {
                          overlay: screen.overlay === true,
                          onOverlayChange: (v: boolean) => update({ overlay: v }),
                          mono: screen.mono === true,
                          onMonoChange: (v: boolean) => update({ mono: v || undefined }),
                        }
                      : {})} />
                )}
              </>
            )}
          </>
        )}

        <Field label="Button" collapsible>
          <SegmentedControl size="md" aria-label="What the button does" style={{ maxWidth: "100%", marginBottom: 6 }}>
            {([["none", "None"], ["link", "Link"], ["next", "Next step"]] as const).map(([action, label]) => (
              <Segment key={action} selected={button === action} onClick={() => update({ linkAction: action })}>{label}</Segment>
            ))}
          </SegmentedControl>
          {/* Typing keeps it a link, so clearing both fields doesn't turn it to None. */}
          {button === "link" && (
            <input value={screen.linkUrl ?? ""} onChange={(e) => update({ linkAction: "link", linkUrl: e.target.value })} placeholder="https://… (opens in a new tab)" style={inputStyle} />
          )}
          {button !== "none" && (
            <>
              <input value={screen.linkLabel ?? ""} onChange={(e) => update({ linkAction: button, linkLabel: e.target.value })}
                placeholder={button === "next" ? "Button label (default: Next)" : "Button label (default: View prototype)"} style={{ ...inputStyle, marginTop: 6 }} />
              <SegmentedControl size="md" aria-label="How the button looks" style={{ maxWidth: "100%", marginTop: 6 }}>
                <Segment selected={screen.linkStyle !== "ghost"} onClick={() => update({ linkStyle: undefined })}>Default</Segment>
                <Segment selected={screen.linkStyle === "ghost"} onClick={() => update({ linkStyle: "ghost" })}>Ghost</Segment>
              </SegmentedControl>
            </>
          )}
        </Field>

        <Field label="Logo">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#1a1a1a", cursor: "pointer" }}>
            <input type="checkbox" checked={!!screen.showLogo} onChange={(e) => update({ showLogo: e.target.checked })} style={{ accentColor: ACCENT }} />
            Display logo
          </label>
          {screen.showLogo && !logoSrc && (
            <div style={{ fontSize: 11, color: "#b42318", marginTop: 8 }}>No slide logo set yet — add one in <strong>Project settings</strong>.</div>
          )}
        </Field>

        {!(screen.layout === "basic1" || screen.layout === "basic2" || screen.layout === "cover" || screen.layout === "overview" || screen.layout === "quote") && (
          <>
            <Field label="Theme">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {(["light", "dark"] as Theme[]).map((t) => {
                  const active = screenTheme(screen) === t;
                  return (
                    <button key={t} onClick={() => update({ theme: t, ...THEMES[t] })}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        fontSize: 12, padding: "9px 6px", borderRadius: 6, cursor: "pointer",
                        border: active ? `1.5px solid ${ACCENT}` : "1px solid #dcd8d2",
                        background: active ? "#fff5f6" : "#fff", color: "#1a1a1a", textTransform: "capitalize",
                      }}>
                      <span style={{ width: 14, height: 14, borderRadius: 4, background: THEMES[t].bg, border: "1px solid #cfcbc4" }} />
                      {t}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label="Accent">
              <ColorInput label="Accent" value={screen.accent} onChange={(v) => update({ accent: v })} />
            </Field>
          </>
        )}
    </>
  );
}
