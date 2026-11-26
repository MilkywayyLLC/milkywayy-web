"use client";

import { Fragment, useId, useState } from "react";
import type { Media } from "@/content/types";
import { getPath, type AdminCtx, type Field, type Option } from "@/lib/admin/fields";
import { isInstagramUrl } from "@/lib/instagram-link";
import { isFileVideo, MEDIA } from "@/lib/media-config";
import { embedUrl, VIDEO_HINT, VIDEO_REFUSED } from "@/lib/video";
import { ImageField } from "./ImageField";
import { VideoUpload } from "./MediaParts";
import { PortfolioMedia } from "./PortfolioMedia";

const NO_CTX: AdminCtx = {
  portfolio: [],
  avatarOrder: [],
  categories: [],
  placements: { pins: [], modes: {} },
};

type Values = Record<string, unknown>;

/** Renders a list of fields against a value object (dotted paths), reporting edits upward. */
export function FormFields({
  fields,
  values,
  onChange,
  errors = {},
  isOwner,
  portfolio = [],
  ctx = NO_CTX,
}: {
  fields: Field[];
  values: Values;
  onChange: (name: string, value: unknown) => void;
  errors?: Record<string, string>;
  isOwner: boolean;
  /** Choices for "related portfolio items". */
  portfolio?: Option[];
  /** The rest of the content, for "Used on". */
  ctx?: AdminCtx;
}) {
  return (
    <>
      {fields
        .filter((f) => (!f.ownerOnly || isOwner) && (!f.when || f.when(values)))
        .map((f) => {
          const line = f.line?.(values, ctx);
          return (
            <Fragment key={f.name}>
              <FieldInput
                field={f}
                value={getPath(values, f.name)}
                onChange={(v) => onChange(f.name, v)}
                error={errors[f.name]}
                portfolio={portfolio}
                row={values}
                ctx={ctx}
                setField={onChange}
              />
              {line && (
                <p className="ad-appears" role="status" data-testid={`line-${f.name}`}>
                  {line}
                </p>
              )}
            </Fragment>
          );
        })}
    </>
  );
}

function FieldInput({
  field: f,
  value,
  onChange,
  error,
  portfolio,
  row,
  ctx,
  setField,
}: {
  field: Field;
  value: unknown;
  onChange: (v: unknown) => void;
  error?: string;
  portfolio: Option[];
  row: Values;
  ctx: AdminCtx;
  /** Another field of the same row (the portfolio media prefills an empty Title). */
  setField?: (name: string, v: unknown) => void;
}) {
  const id = useId();
  const described =
    [f.help && `${id}-help`, error && `${id}-err`].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described,
    "data-field": f.name,
  } as const;
  const label = f.label;

  if (f.kind === "image")
    return (
      <div data-field={f.name}>
        <ImageField
          label={f.label}
          value={value as Media}
          onChange={onChange}
          error={error}
          kind={f.media}
          usedOn={f.usedOn?.(row, ctx)}
          video={f.video}
          upload={f.upload}
          bright={f.bright}
          required={f.required}
        />
      </div>
    );

  if (f.kind === "portfolio-media")
    return (
      <div data-field={f.name}>
        <PortfolioMedia
          value={value as Media}
          onChange={onChange}
          row={row}
          ctx={ctx}
          error={error}
          setField={setField}
        />
      </div>
    );

  if (f.kind === "gallery") {
    const list = (Array.isArray(value) ? value : []) as Media[];
    return (
      <fieldset className="ad-field ad-gallery" data-field={f.name}>
        <legend className="ad-label">{f.label}</legend>
        {list.map((m, i) => (
          <div key={i} className="ad-card">
            <ImageField
              label={`Image ${i + 1}`}
              value={m}
              onChange={(next) => onChange(list.map((x, j) => (j === i ? next : x)))}
              kind={f.media}
              usedOn={i === 0 ? f.usedOn?.(row, ctx) : undefined}
              required
            />
            <button
              type="button"
              className="ad-btn danger small"
              onClick={() => onChange(list.filter((_, j) => j !== i))}
            >
              Remove image {i + 1}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="ad-btn ghost small"
          onClick={() => onChange([...list, { alt: "" }])}
        >
          Add an image
        </button>
        {error && (
          <span className="ad-err" role="alert">
            {error}
          </span>
        )}
      </fieldset>
    );
  }

  if (f.kind === "toggle")
    return (
      <div className="ad-field">
        <label className="ad-check">
          <input
            type="checkbox"
            {...common}
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span>
            <b>{f.label}</b>
            {f.help && (
              <span className="ad-help ad-block" id={`${id}-help`}>
                {f.help}
              </span>
            )}
          </span>
        </label>
        {error && (
          <span className="ad-err" id={`${id}-err`}>
            {error}
          </span>
        )}
      </div>
    );

  if (f.kind === "multi" || f.kind === "portfolio-picker") {
    const options = f.kind === "multi" ? f.options : portfolio;
    const chosen = (Array.isArray(value) ? value : []).map(String);
    return (
      <fieldset className="ad-field" data-field={f.name} aria-describedby={described}>
        <legend className="ad-label">{f.label}</legend>
        <div className="ad-checks">
          {options.map((o) => (
            <label key={o.value} className="ad-check">
              <input
                type="checkbox"
                checked={chosen.includes(o.value)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...chosen, o.value]
                    : chosen.filter((v) => v !== o.value);
                  onChange(f.kind === "multi" && f.numeric ? next.map(Number) : next);
                }}
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
        {f.help && (
          <span className="ad-help" id={`${id}-help`}>
            {f.help}
          </span>
        )}
        {error && (
          <span className="ad-err" id={`${id}-err`}>
            {error}
          </span>
        )}
      </fieldset>
    );
  }

  if (f.kind === "pairs") {
    const list = (Array.isArray(value) ? value : []) as { value: string; label: string }[];
    const set = (i: number, k: "value" | "label", v: string) =>
      onChange(list.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
    return (
      <fieldset className="ad-field" data-field={f.name}>
        <legend className="ad-label">{f.label}</legend>
        <div className="ad-pairs">
          {list.map((p, i) => (
            <div className="ad-pair" key={i}>
              <input
                type="text"
                aria-label={`Result ${i + 1} value`}
                placeholder="40"
                value={p.value}
                onChange={(e) => set(i, "value", e.target.value)}
              />
              <input
                type="text"
                aria-label={`Result ${i + 1} label`}
                placeholder="reels a month"
                value={p.label}
                onChange={(e) => set(i, "label", e.target.value)}
              />
              <button
                type="button"
                className="ad-icon-btn"
                aria-label={`Remove result ${i + 1}`}
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="ad-btn ghost small"
          onClick={() => onChange([...list, { value: "", label: "" }])}
        >
          Add a result
        </button>
        {error && <span className="ad-err">{error}</span>}
      </fieldset>
    );
  }

  if (f.kind === "versions") {
    const list = (Array.isArray(value) ? value : []) as { language: string; clip: string }[];
    const set = (i: number, k: "language" | "clip", v: string) =>
      onChange(list.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
    return (
      <fieldset className="ad-field" data-field={f.name}>
        <legend className="ad-label">{f.label}</legend>
        {f.help && <span className="ad-help">{f.help}</span>}
        <div className="ad-pairs">
          {list.map((p, i) => (
            <div className="ad-pair" key={i} style={{ flexWrap: "wrap" }}>
              <input
                type="text"
                list={`${id}-langs`}
                aria-label={`Version ${i + 1} language`}
                placeholder="Arabic"
                value={p.language}
                onChange={(e) => set(i, "language", e.target.value)}
              />
              {isFileVideo(p.clip) ? (
                <span className="ad-small">Uploaded video.</span>
              ) : (
                <input
                  type="url"
                  inputMode="url"
                  aria-label={`Version ${i + 1} video link`}
                  placeholder={VIDEO_HINT}
                  value={p.clip}
                  onChange={(e) => set(i, "clip", e.target.value)}
                />
              )}
              {f.upload && (
                <VideoUpload
                  kind={f.media}
                  folder={f.upload}
                  label={p.clip ? "Replace video" : "Upload video"}
                  onDone={(ref) => set(i, "clip", ref)}
                />
              )}
              <button
                type="button"
                className="ad-icon-btn"
                aria-label={`Remove version ${i + 1}`}
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <datalist id={`${id}-langs`}>
          {["English", "Arabic", "French", "Spanish", "German", "Russian", "Hindi", "Chinese"].map(
            (l) => (
              <option key={l} value={l} />
            ),
          )}
        </datalist>
        <button
          type="button"
          className="ad-btn ghost small"
          onClick={() => onChange([...list, { language: "", clip: "" }])}
        >
          Add a language
        </button>
        {error && <span className="ad-err">{error}</span>}
      </fieldset>
    );
  }

  let control;
  let help = f.help;
  switch (f.kind) {
    case "textarea":
      control = (
        <textarea
          {...common}
          rows={f.rows ?? 4}
          maxLength={f.max}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case "lines":
      control = (
        <textarea
          {...common}
          rows={Math.min(8, Math.max(2, f.exactly ?? f.max ?? 4))}
          value={(Array.isArray(value) ? value : []).join("\n")}
          onChange={(e) => onChange(e.target.value.split("\n"))}
        />
      );
      break;
    case "number":
      control = (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            {...common}
            type="number"
            inputMode={f.step && f.step < 1 ? "decimal" : "numeric"}
            min={f.min}
            max={f.max}
            step={f.step ?? 1}
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value === "" ? null : e.target.valueAsNumber)}
          />
          {f.unit && <span className="ad-mono ad-muted">{f.unit}</span>}
        </div>
      );
      break;
    case "select":
      control = (
        <select
          {...common}
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(f.numeric ? Number(e.target.value) : e.target.value)}
        >
          {!f.required && <option value="">—</option>}
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case "category":
      control = (
        <CategoryInput
          common={common}
          value={String(value ?? "")}
          options={ctx.categories}
          onChange={onChange}
        />
      );
      break;
    case "video": {
      const v = String(value ?? "");
      const file = isFileVideo(v);
      const ok = !v || file || !!embedUrl(v);
      control = (
        <>
          {file ? (
            <div className="ad-btns">
              <span className="ad-small">Uploaded video.</span>
              <button type="button" className="ad-btn quiet small" onClick={() => onChange("")}>
                Remove video
              </button>
            </div>
          ) : (
            <input
              {...common}
              type="url"
              inputMode="url"
              placeholder={VIDEO_HINT}
              value={v}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={!ok || !!error}
            />
          )}
          {f.upload && f.media && (
            <VideoUpload
              kind={f.media}
              folder={f.upload}
              label={file ? "Replace video" : "Or upload a video"}
              onDone={(ref) => onChange(ref)}
            />
          )}
        </>
      );
      if (!ok && !error)
        error = isInstagramUrl(v)
          ? "That’s an Instagram link. Instagram videos can’t play here: use a YouTube or Vimeo link, or upload the video."
          : VIDEO_REFUSED;
      if (f.media && !f.help) help = `${VIDEO_HINT}. Shown at ${MEDIA[f.media].ratioLabel}.`;
      break;
    }
    default:
      control = (
        <input
          {...common}
          type={f.kind === "url" ? "url" : "text"}
          inputMode={f.kind === "url" ? "url" : undefined}
          autoCapitalize={f.kind === "slug" || f.kind === "url" ? "none" : undefined}
          placeholder={
            f.kind === "text" ? f.placeholder : f.kind === "url" ? "https://" : undefined
          }
          maxLength={f.kind === "text" ? f.max : undefined}
          value={String(value ?? "")}
          onChange={(e) =>
            onChange(
              f.kind === "slug"
                ? e.target.value.toLowerCase().replace(/\s+/g, "-")
                : e.target.value,
            )
          }
        />
      );
  }
  return (
    <div className="ad-field">
      <label htmlFor={id}>{label}</label>
      {control}
      {help && (
        <span className="ad-help" id={`${id}-help`}>
          {help}
        </span>
      )}
      {error && (
        <span className="ad-err" id={`${id}-err`}>
          {error}
        </span>
      )}
    </div>
  );
}

/**
 * Category combobox: the saved categories as suggestions; a name that isn't one of them becomes
 * "new:<name>" and is saved as a category with the item (lib/admin/actions).
 */
function CategoryInput({
  common,
  value,
  options,
  onChange,
}: {
  common: Record<string, unknown>;
  value: string;
  options: Option[];
  onChange: (v: unknown) => void;
}) {
  const listId = useId();
  const [text, setText] = useState(
    value.startsWith("new:")
      ? value.slice(4)
      : (options.find((o) => o.value === value)?.label ?? value),
  );
  return (
    <>
      <input
        {...common}
        type="text"
        list={listId}
        autoComplete="off"
        maxLength={40}
        value={text}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const hit = options.find((o) => o.label.toLowerCase() === t.trim().toLowerCase());
          onChange(hit ? hit.value : t.trim() ? `new:${t.trim()}` : "");
        }}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o.value} value={o.label} />
        ))}
      </datalist>
      {value.startsWith("new:") && (
        <span className="ad-small ad-muted">New category: saved for future uploads.</span>
      )}
    </>
  );
}
