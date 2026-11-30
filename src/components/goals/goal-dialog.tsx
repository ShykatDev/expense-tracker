"use client";

import { CalendarDays, ImagePlus, Link2, Plus, X } from "lucide-react";
import * as React from "react";
import { toast } from "@yusufceng1z/ding-react";

import { IconPicker } from "@/components/categories/icon-picker";
import { AmountInput } from "@/components/ui/amount-input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  FormAmount,
  FormGroup,
  FormHeader,
  FormRow,
  FormRowInput,
  FormSubmit,
} from "@/components/ui/form-sheet";
import { DEFAULT_CATEGORY_ICON, getCategoryIconByKey } from "@/lib/category-icons";
import { useGoalImage } from "@/hooks/use-goal-image";
import {
  formatBytes,
  getGoalImageStats,
  getStorageEstimate,
  prepareGoalImage,
} from "@/lib/goal-images";
import { goalLinkLabel, goalPriceTimeline, normalizeGoalLink, type Goal } from "@/lib/goals";
import { formatCurrency } from "@/lib/transactions";
import { cn } from "@/lib/utils";

const MAX_LABEL_LENGTH = 40;
const MAX_LINKS = 5;
/** Below this much free space the storage line turns amber. */
const LOW_STORAGE_BYTES = 20 * 1024 * 1024;

interface StorageInfo {
  photos: { count: number; bytes: number } | null;
  estimate: { usage: number; quota: number; free: number } | null;
}

export interface GoalDialogInput {
  label: string;
  targetAmount: number;
  iconKey: string;
  targetDate?: number;
  links: string[];
  /** A new photo, null to remove the current one, undefined to keep it. */
  image?: Blob | null;
}

/** A date as "YYYY-MM-DD" in local time (toISOString would use UTC). */
function toLocalDateInput(time: number) {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "YYYY-MM-DD" → local midnight, so the saved day never shifts by timezone. */
function fromLocalDateInput(value: string) {
  return new Date(`${value}T00:00:00`).getTime();
}

/** "Mar 3" (adding the year when it isn't this year). */
function formatShortDay(time: number) {
  const date = new Date(time);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });
}

/** Earlier prices shown under the amount; older ones are summarised. */
const MAX_PRICES_SHOWN = 3;


/**
 * Add or edit a goal, built like the entry screen: the name in a pill, the
 * target amount large with the keypad beneath it, and the icon and target
 * date as chips. Tapping the icon chip swaps the keypad for the icon grid.
 */
export function GoalDialog({
  open,
  onOpenChange,
  mode,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initial?: Goal;
  onSubmit: (input: GoalDialogInput) => void;
}) {
  const [label, setLabel] = React.useState(initial?.label ?? "");
  const [amount, setAmount] = React.useState(initial ? String(initial.targetAmount) : "");
  const [iconKey, setIconKey] = React.useState(initial?.iconKey ?? DEFAULT_CATEGORY_ICON);
  const [targetDate, setTargetDate] = React.useState(
    initial?.targetDate ? toLocalDateInput(initial.targetDate) : "",
  );
  const dateInputRef = React.useRef<HTMLInputElement>(null);
  /** Today, captured once: target dates can't be in the past. */
  const [today] = React.useState(() => toLocalDateInput(Date.now()));

  // Open the platform's date picker. Phones open it on tap anyway; desktop
  // browsers only do with showPicker(), otherwise a click just selects the
  // day/month/year text.
  function openDatePicker() {
    const input = dateInputRef.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  }
  /** What sits under the chips: the keypad, the icon grid or the links. */
  const [panel, setPanel] = React.useState<"keypad" | "icon" | "links">("keypad");
  const pickingIcon = panel === "icon";
  const editingLinks = panel === "links";

  const [links, setLinks] = React.useState<string[]>(() =>
    initial?.links?.length ? [...initial.links] : [],
  );
  const filledLinks = links.filter((link) => link.trim()).length;

  /** A newly picked photo, null once removed, undefined if untouched. */
  const [image, setImage] = React.useState<Blob | null | undefined>(undefined);
  const [processingImage, setProcessingImage] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const storedImageUrl = useGoalImage(image === undefined ? initial?.imageId : undefined);
  const pickedImageUrl = React.useMemo(
    () => (image ? URL.createObjectURL(image) : null),
    [image],
  );
  React.useEffect(
    () => () => {
      if (pickedImageUrl) URL.revokeObjectURL(pickedImageUrl);
    },
    [pickedImageUrl],
  );
  const imageUrl = image === undefined ? storedImageUrl : pickedImageUrl;

  // Storage left on the device, re-read each time the dialog opens, so you
  // can decide whether a photo is worth adding.
  const [storage, setStorage] = React.useState<StorageInfo | null>(null);
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      getGoalImageStats().catch(() => null),
      getStorageEstimate().catch(() => null),
    ]).then(([photos, estimate]) => {
      if (!cancelled) setStorage({ photos, estimate });
    });
    return () => {
      cancelled = true;
    };
  }, [open]);
  const lowStorage =
    storage?.estimate != null &&
    storage.estimate.free - (image?.size ?? 0) < LOW_STORAGE_BYTES;

  async function handleImagePicked(file: File | undefined) {
    if (!file) return;
    setProcessingImage(true);
    try {
      setImage(await prepareGoalImage(file));
    } catch {
      toast.error("Couldn’t read that image");
    } finally {
      setProcessingImage(false);
    }
  }

  // Editing the price keeps the old one in the goal's history (see
  // updateGoal), so say so, and list the prices it has had before.
  const typedAmount = Number(amount);
  const priceChanged =
    mode === "edit" &&
    initial !== undefined &&
    Number.isFinite(typedAmount) &&
    typedAmount > 0 &&
    typedAmount !== initial.targetAmount;
  const earlierPrices = initial?.priceHistory?.length
    ? goalPriceTimeline(initial).slice(0, -1).reverse()
    : [];

  const dateLabel = targetDate
    ? new Date(`${targetDate}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(targetDate.slice(0, 4) !== today.slice(0, 4) && { year: "2-digit" }),
      })
    : null;

  function handleSubmit() {
    const trimmed = label.trim();
    if (!trimmed) {
      toast.error("Enter a goal name");
      return;
    }

    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0) {
      toast.error("Enter a target amount");
      return;
    }

    const normalizedLinks: string[] = [];
    for (const raw of links) {
      if (!raw.trim()) continue;
      const link = normalizeGoalLink(raw);
      if (!link) {
        toast.error(`“${raw.trim()}” isn’t a valid link`);
        setPanel("links");
        return;
      }
      if (!normalizedLinks.includes(link)) normalizedLinks.push(link);
    }

    onSubmit({
      label: trimmed,
      targetAmount: value,
      iconKey,
      targetDate: targetDate ? fromLocalDateInput(targetDate) : undefined,
      links: normalizedLinks,
      image,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent glass>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          {/* The header previews the goal: its photo (or icon) and name. */}
          <FormHeader
            icon={
              imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob URL
                <img src={imageUrl} alt="" className="size-full object-cover" />
              ) : (
                React.createElement(getCategoryIconByKey(iconKey))
              )
            }
            tileClassName={imageUrl ? "overflow-hidden bg-white/8 ring-white/10" : undefined}
            title={label.trim() || (mode === "create" ? "New goal" : "Edit goal")}
            hint="Something you’re saving up for"
          />

          <FormAmount
            caption={
              <>
                Target price
                {(priceChanged || earlierPrices.length > 0) && (
                  <span className="mt-0.5 block text-[11px] leading-snug tabular-nums text-white/40">
                    {priceChanged && initial && (
                      <span className="text-white/60">Was {formatCurrency(initial.targetAmount)} · kept in history</span>
                    )}
                    {priceChanged && earlierPrices.length > 0 && <br />}
                    {earlierPrices.length > 0 && (
                      <>
                        Earlier:{" "}
                        {earlierPrices
                          .slice(0, MAX_PRICES_SHOWN)
                          .map((entry) => `${formatCurrency(entry.amount)} (${formatShortDay(entry.since)})`)
                          .join(" · ")}
                        {earlierPrices.length > MAX_PRICES_SHOWN && ` · +${earlierPrices.length - MAX_PRICES_SHOWN} more`}
                      </>
                    )}
                  </span>
                )}
              </>
            }
          >
            <AmountInput
              variant="ember"
              value={amount}
              onChange={setAmount}
              onSubmit={handleSubmit}
              label="Target price"
              className="text-[3rem]/none font-light tracking-[-0.035em]"
            />
          </FormAmount>

          <FormGroup>
            <FormRow label="Name" htmlFor="goal-name">
              <FormRowInput
                id="goal-name"
                value={label}
                maxLength={MAX_LABEL_LENGTH}
                placeholder="e.g. PS5"
                autoFocus={mode === "create"}
                onChange={(event) => setLabel(event.target.value)}
              />
            </FormRow>
            <FormRow
              label="Photo"
              placeholder={!imageUrl}
              // A photo gets its own Change / remove buttons; without one the row is the button.
              onClick={processingImage || imageUrl ? undefined : () => fileInputRef.current?.click()}
              below={
                storage && Boolean(storage.estimate || storage.photos?.count) ? (
                  <p className={cn("text-[11px] leading-snug tabular-nums", lowStorage ? "text-amber-300" : "text-white/40")}>
                    {lowStorage ? "Storage is almost full — consider skipping the photo. " : null}
                    {storage.estimate && `${formatBytes(storage.estimate.free)} free`}
                    {storage.estimate && storage.photos?.count ? " · " : null}
                    {storage.photos?.count
                      ? `${storage.photos.count} ${storage.photos.count === 1 ? "photo" : "photos"} (${formatBytes(storage.photos.bytes)})`
                      : null}
                    {image && ` · this one ${formatBytes(image.size)}`}
                  </p>
                ) : undefined
              }
            >
              {processingImage ? (
                "Processing…"
              ) : imageUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="press text-sm text-[#f9b48c]"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setImage(null)}
                    className="press press-icon ml-1 flex size-6 items-center justify-center rounded-full bg-white/10 text-white/70"
                  >
                    <X className="size-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <ImagePlus className="size-4" />
                  Add photo
                </>
              )}
            </FormRow>
            <FormRow
              label="Icon"
              onClick={() => setPanel((prev) => (prev === "icon" ? "keypad" : "icon"))}
              below={
                pickingIcon && (
                  <IconPicker
                    value={iconKey}
                    onChange={(next) => {
                      setIconKey(next);
                      setPanel("keypad");
                    }}
                  />
                )
              }
            >
              {React.createElement(getCategoryIconByKey(iconKey), { className: "size-4 text-[#ffd0b8]" })}
            </FormRow>
          </FormGroup>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void handleImagePicked(event.target.files?.[0]);
              event.target.value = "";
            }}
          />

          <FormGroup>
            {/* The real date input sits invisibly over the value so a tap on
                a phone reaches it; the clear button sits above it. */}
            <FormRow label="Target date" placeholder={!dateLabel}>
              <span className="relative flex items-center gap-1.5">
                <CalendarDays className="size-4 text-white/40" />
                {dateLabel ?? "None"}
                <input
                  ref={dateInputRef}
                  type="date"
                  value={targetDate}
                  min={today}
                  aria-label="Target date (optional)"
                  onClick={(event) => {
                    event.preventDefault();
                    openDatePicker();
                  }}
                  onChange={(event) => setTargetDate(event.target.value)}
                  className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [color-scheme:dark]"
                />
                {dateLabel && (
                  <button
                    type="button"
                    onClick={() => setTargetDate("")}
                    aria-label="Remove target date"
                    className="press press-icon relative z-10 flex size-6 items-center justify-center rounded-full bg-white/10 text-white/70"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </span>
            </FormRow>
            <FormRow
              label="Links"
              placeholder={filledLinks === 0}
              onClick={() => {
                if (!editingLinks && links.length === 0) setLinks([""]);
                setPanel((prev) => (prev === "links" ? "keypad" : "links"));
              }}
              below={
                editingLinks && (
                  <div className="flex flex-col gap-2">
                    {links.map((link, index) => {
                      const valid = normalizeGoalLink(link);
                      return (
                        <div key={index} className="flex items-center gap-1.5">
                          <input
                            value={link}
                            type="url"
                            inputMode="url"
                            autoCapitalize="off"
                            autoCorrect="off"
                            spellCheck={false}
                            placeholder="Paste a product link"
                            aria-label={`Link ${index + 1}`}
                            onChange={(event) => {
                              const next = event.target.value;
                              setLinks((prev) => prev.map((item, i) => (i === index ? next : item)));
                            }}
                            className="h-10 min-w-0 flex-1 rounded-[0.8rem] bg-black/25 px-3 text-sm text-white outline-none ring-1 ring-white/8 ring-inset placeholder:text-white/35 focus:ring-[#f0956a]/45"
                          />
                          {valid && (
                            <span className="hidden max-w-24 shrink-0 truncate text-xs text-white/40 sm:block">
                              {goalLinkLabel(valid)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setLinks((prev) => prev.filter((_, i) => i !== index))}
                            aria-label={`Remove link ${index + 1}`}
                            className="press press-icon flex size-8 shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/8 hover:text-white"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                      );
                    })}
                    {links.length < MAX_LINKS && (
                      <button
                        type="button"
                        onClick={() => setLinks((prev) => [...prev, ""])}
                        className="press flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] text-[#f9b48c]"
                      >
                        <Plus className="size-4" />
                        Add another link
                      </button>
                    )}
                  </div>
                )
              }
            >
              <Link2 className="size-4 text-white/40" />
              {filledLinks > 0 ? `${filledLinks} ${filledLinks === 1 ? "link" : "links"}` : "Add a link"}
            </FormRow>
          </FormGroup>

          <FormSubmit>{mode === "create" ? "Add goal" : "Save changes"}</FormSubmit>
        </form>
      </DialogContent>
    </Dialog>
  );
}
