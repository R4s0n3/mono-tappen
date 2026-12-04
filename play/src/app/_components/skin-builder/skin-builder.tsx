"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Link from "next/link";

import { PremiumTeaser, usePremiumTeaserSession } from "@/app/_components/premium-teaser";
import { CardBack } from "@/app/_components/tappen-card/card-back";
import {
  CardSkinFrame,
  useResolvedCardSkin,
} from "@/app/_components/tappen-card/_elements/card-skin";
import { getRuntime } from "@/client/runtime";
import { api } from "@/trpc/react";
import { OKLCH_CHROMA_MAX, hexToOklch, oklchSliderTrack, oklchToHex } from "@/shared/oklch";
import { ownSkinCatalog, ownSkinCopy, type OwnSkinConfig, type PlaySkin } from "@/shared/own-skin";
import { iosPremiumPath, premiumTeaserMessage, premiumTeaserVisible, skinBuilderTeaserSpot } from "@/shared/premium-teaser";
import {
  accountAccess,
  applyDraftChoice,
  applyDraftColor,
  builderSurfacePrompt,
  canCreateOwnSkin,
  canMutateSkins,
  cardBackInputForOwnSkin,
  choiceLabel,
  defaultOwnSkinDraft,
  completeSkinHex,
  draftColor,
  draftFromConfig,
  draftFromPlaySkin,
  draftMatchesPlaySkin,
  expandSkinHex,
  patternChoices,
  previewOwnSkin,
  readSkinName,
  saveAction,
  skinBuilderCopy,
  skinSlotLabel,
  suggestDraftName,
} from "@/shared/skin-builder";

const chipBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tappen-sunset-400 disabled:cursor-not-allowed disabled:opacity-40";
const primaryButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tappen-sunset-500 px-6 text-base font-bold text-tappen-blue-900 transition hover:bg-tappen-sunset-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tappen-sunset-200 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-tappen-blue-800 px-5 text-sm font-semibold text-tappen-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tappen-sunset-400 disabled:cursor-not-allowed disabled:opacity-40";
const textButton =
  "inline-flex min-h-11 items-center justify-center px-2 text-sm font-semibold text-tappen-blue-200";
const legendClass = "text-xs font-semibold uppercase tracking-wide text-tappen-blue-200";

function chipClass(selected: boolean) {
  return `${chipBase} ${selected ? "bg-tappen-sunset-500 text-tappen-blue-900" : "bg-tappen-blue-800 text-tappen-blue-100"}`;
}

function errorCode(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("data" in error)) return null;
  const data = error.data;
  if (!data || typeof data !== "object" || !("code" in data)) return null;
  return typeof data.code === "string" ? data.code : null;
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string" && error.message) {
    return error.message;
  }
  return skinBuilderCopy.errorGeneric;
}

function PromptLink({ href, className, children }: { href: string; className: string; children: string }) {
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function LiveCard({ playSkin, face }: { playSkin: PlaySkin; face: "front" | "back" }) {
  const resolved = useResolvedCardSkin(undefined, undefined, playSkin);
  const back = cardBackInputForOwnSkin(playSkin);
  const turned = face === "back";

  return (
    <div className="skin-builder-card card-flip-scene relative aspect-[5/7] w-full">
      <div className="card-flip-root relative h-full w-full">
        <div
          className="card-flip transition-transform duration-500 motion-reduce:transition-none"
          style={{ transform: turned ? "rotateY(180deg)" : "rotateY(0deg)" }}
        >
          <div className="card-flip-face" aria-hidden={turned}>
            <div className="skin-builder-face">
              <CardSkinFrame resolved={resolved}>
                <div className="flex h-full min-h-0 flex-col justify-between p-[14%]">
                  <p className="text-2xl leading-tight">{skinBuilderCopy.sample}</p>
                  <span className="font-sans text-xs font-semibold uppercase tracking-wide opacity-60">
                    {skinBuilderCopy.previewTag}
                  </span>
                </div>
              </CardSkinFrame>
            </div>
          </div>
          <div className="card-flip-face card-flip-face-back" aria-hidden={!turned}>
            <div className="skin-builder-face">
              {back ? (
                <CardBack
                  primary={back.primary}
                  secondary={back.secondary}
                  highlight={back.highlight}
                  rarity={back.rarity}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HueChromaArea({
  lightness,
  chroma,
  hue,
  thumb,
  onPick,
}: {
  lightness: number;
  chroma: number;
  hue: number;
  thumb: string;
  onPick: (chroma: number, hue: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const width = 360;
    const height = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const columns = 90;
    const rows = 40;
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const nextHue = ((column + 0.5) / columns) * 360;
        const nextChroma = ((rows-row-0.5) / rows) * OKLCH_CHROMA_MAX;
        context.fillStyle = oklchToHex(lightness, nextChroma, nextHue);
        context.fillRect(column * cellWidth, row * cellHeight, cellWidth + 0.6, cellHeight + 0.6);
      }
    }
  }, [lightness]);

  function pick(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX-rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY-rect.top) / rect.height));
    onPick((1-y) * OKLCH_CHROMA_MAX, x * 360);
  }

  const chromaShare = Math.min(1, Math.max(0, chroma / OKLCH_CHROMA_MAX));

  return (
    <div
      className="skin-chroma-area relative w-full overflow-hidden rounded-2xl ring-1 ring-inset ring-tappen-blue-300/40"
      role="group"
      aria-label={`${skinBuilderCopy.hue} ${skinBuilderCopy.chroma}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event);
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        pick(event);
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
      <span
        aria-hidden
        className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-tappen-blue-50 shadow-md"
        style={{ left: `${((hue / 360) * 100).toFixed(2)}%`, top: `${((1-chromaShare) * 100).toFixed(2)}%`, backgroundColor: thumb }}
      />
    </div>
  );
}

function ColorField({ color, onColor }: { color: string; onColor: (hex: string) => void }) {
  const parsed = hexToOklch(color);
  const [hexText, setHexText] = useState(color.toUpperCase());
  const [intent, setIntent] = useState(parsed);
  const hexRef = useRef(color.toLowerCase());
  const intentRef = useRef(parsed);

  useEffect(() => {
    setHexText(color.toUpperCase());
    const nextHex = color.toLowerCase();
    if (nextHex === hexRef.current) return;
    hexRef.current = nextHex;
    const next = hexToOklch(color);
    const held = { l: next.l, c: next.c, h: next.c > 0.004 ? next.h : intentRef.current.h };
    intentRef.current = held;
    setIntent(held);
  }, [color]);

  function paint(next: { l: number; c: number; h: number }) {
    const hex = oklchToHex(next.l, next.c, next.h);
    hexRef.current = hex;
    intentRef.current = next;
    setIntent(next);
    onColor(hex);
  }

  function finishHex(raw: string) {
    const next = expandSkinHex(raw);
    if (next) onColor(next);
    setHexText((next ?? color).toUpperCase());
  }

  const sliders = [
    {
      key: "l",
      label: skinBuilderCopy.lightness,
      min: 0,
      max: 100,
      step: 1,
      value: intent.l * 100,
      display: String(Math.round(intent.l * 100)),
      track: oklchSliderTrack("l", intent.l, intent.c, intent.h),
      apply: (value: number) => paint({ ...intentRef.current, l: value / 100 }),
    },
    {
      key: "c",
      label: skinBuilderCopy.chroma,
      min: 0,
      max: OKLCH_CHROMA_MAX,
      step: 0.001,
      value: intent.c,
      display: intent.c.toFixed(2),
      track: oklchSliderTrack("c", intent.l, intent.c, intent.h),
      apply: (value: number) => paint({ ...intentRef.current, c: value }),
    },
    {
      key: "h",
      label: skinBuilderCopy.hue,
      min: 0,
      max: 360,
      step: 1,
      value: intent.h,
      display: String(Math.round(intent.h)),
      track: oklchSliderTrack("h", intent.l, intent.c, intent.h),
      apply: (value: number) => paint({ ...intentRef.current, h: value }),
    },
  ];

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className={legendClass}>{skinBuilderCopy.color}</legend>
      <HueChromaArea
        lightness={intent.l}
        chroma={intent.c}
        hue={intent.h}
        thumb={color}
        onPick={(chroma, hue) => paint({ l: intentRef.current.l, c: chroma, h: hue })}
      />
      <div className="flex items-center gap-3">
        <label className="relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-full ring-2 ring-tappen-blue-50/70 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tappen-sunset-400">
          <span className="sr-only">{skinBuilderCopy.color}</span>
          <input
            type="color"
            value={color}
            aria-label={skinBuilderCopy.color}
            onChange={(event) => onColor(event.target.value)}
            className="absolute -inset-2 size-[calc(100%+1rem)] cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={legendClass}>{skinBuilderCopy.hex}</span>
          <input
            value={hexText}
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={7}
            aria-label={skinBuilderCopy.hex}
            onChange={(event) => {
              setHexText(event.target.value);
              const next = completeSkinHex(event.target.value);
              if (next) onColor(next);
            }}
            onBlur={(event) => finishHex(event.target.value)}
            className="min-h-11 w-full rounded-2xl bg-tappen-blue-800 px-4 font-mono text-base uppercase text-tappen-blue-50 outline-none ring-1 ring-inset ring-tappen-blue-300/40 focus:ring-tappen-sunset-400"
          />
        </label>
      </div>
      {sliders.map((slider) => (
        <label key={slider.key} className="flex flex-col gap-1">
          <span className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-tappen-blue-200">
            <span>{slider.label}</span>
            <span className="font-mono tabular-nums">{slider.display}</span>
          </span>
          <input
            type="range"
            min={slider.min}
            max={slider.max}
            step={slider.step}
            value={slider.value}
            aria-label={slider.label}
            onChange={(event) => slider.apply(Number(event.target.value))}
            className="skin-color-slider h-11 w-full cursor-pointer"
            style={{ "--skin-track": slider.track, "--skin-thumb": color } as CSSProperties}
          />
        </label>
      ))}
    </fieldset>
  );
}

function ChoiceRow({
  label,
  note,
  group,
  value,
  options,
  onPick,
}: {
  label: string;
  note?: string;
  group: string;
  value: string;
  options: readonly string[];
  onPick: (value: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={legendClass}>
        {label}
        {note ? <span className="ml-2 font-sans normal-case tracking-normal text-tappen-blue-300">{note}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onPick(option)}
            className={`${chipClass(option === value)} ${group === "fonts" ? `font-${option}` : ""}`}
          >
            {choiceLabel(group, option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SkinBuilder({ signedIn }: { signedIn?: boolean }) {
  const surface = getRuntime().platform === "ios" ? "ios" : "play";
  const prompt = builderSurfacePrompt(surface);
  const entitlement = api.account.entitlement.useQuery(undefined, {
    enabled: signedIn === true,
    retry: false,
  });
  const access = accountAccess({
    signedInProp: signedIn,
    pending: signedIn === undefined || (signedIn === true && entitlement.isPending),
    success: entitlement.isSuccess,
    unauthorized: errorCode(entitlement.error) === "UNAUTHORIZED",
    premium: entitlement.data?.premium === true,
  });
  const canEdit = canMutateSkins(access);
  const list = api.ownSkin.list.useQuery(undefined, { enabled: canEdit, retry: false });
  const equipped = api.ownSkin.equipped.useQuery(undefined, {
    enabled: access === "readonly",
    retry: false,
  });
  const utils = api.useUtils();

  const refresh = () => {
    void utils.ownSkin.list.invalidate();
    void utils.ownSkin.equipped.invalidate();
  };
  const createSkin = api.ownSkin.create.useMutation({ onSuccess: refresh });
  const updateSkin = api.ownSkin.update.useMutation({ onSuccess: refresh });
  const removeSkin = api.ownSkin.delete.useMutation({ onSuccess: refresh });
  const equipSkin = api.ownSkin.equip.useMutation({ onSuccess: refresh });
  const unequipSkin = api.ownSkin.unequip.useMutation({ onSuccess: refresh });

  const [draft, setDraft] = useState<OwnSkinConfig>(defaultOwnSkinDraft);
  const [name, setName] = useState(() => suggestDraftName(defaultOwnSkinDraft(), []));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [face, setFace] = useState<"front" | "back">("front");
  const [confirmDrop, setConfirmDrop] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [askedToSave, setAskedToSave] = useState(false);
  const teasers = usePremiumTeaserSession();
  const hydrated = useRef(false);
  const touched = useRef(false);
  const editorSession = useRef(0);

  useEffect(() => {
    if (hydrated.current || touched.current) return;
    if (access === "edit") {
      if (!list.isSuccess) return;
      hydrated.current = true;
      const skins = list.data.skins;
      const current = skins.find((skin) => skin.equipped && skin.config) ?? skins.find((skin) => skin.config);
      if (!current?.config) return;
      const painted = previewOwnSkin(current.config);
      if (!painted.ok) return;
      setEditingId(current.id);
      setName(current.name);
      setDraft(draftFromConfig(painted.config));
      return;
    }
    if (access === "readonly") {
      if (equipped.isLoading) return;
      hydrated.current = true;
      const next = equipped.data?.playSkin ? draftFromPlaySkin(equipped.data.playSkin) : null;
      if (next) setDraft(next);
    }
  }, [access, equipped.data, equipped.isLoading, list.data, list.isSuccess]);

  const preview = useMemo(() => previewOwnSkin(draft), [draft]);
  const fallback = useMemo(() => {
    const next = previewOwnSkin(defaultOwnSkinDraft());
    return next.ok ? next.playSkin : null;
  }, []);
  const liveSkin = preview.ok ? preview.playSkin : fallback;
  const count = list.data?.skins.length ?? 0;
  const action = saveAction({ editing: editingId !== null, count });
  const busy =
    createSkin.isPending ||
    updateSkin.isPending ||
    removeSkin.isPending ||
    equipSkin.isPending ||
    unequipSkin.isPending;
  const equippedId = list.data?.equippedId ?? null;
  const classicOn = list.isSuccess && equippedId === null;
  const drifted =
    access === "readonly" &&
    equipped.data?.playSkin != null &&
    liveSkin != null &&
    !draftMatchesPlaySkin(draft, equipped.data.playSkin);

  function markEditing() {
    editorSession.current += 1;
    touched.current = true;
  }

  function choose(key: string, value: string) {
    markEditing();
    setNotice(null);
    setDraft((current) => applyDraftChoice(current, key, value));
  }

  function paintColor(hex: string) {
    markEditing();
    setNotice(null);
    setDraft((current) => applyDraftColor(current, hex));
  }

  async function persist(): Promise<string | null> {
    if (!canEdit || busy) return null;
    const named = readSkinName(name);
    if (!named.ok) {
      setNotice(named.message);
      return null;
    }
    const painted = previewOwnSkin(draft);
    if (!painted.ok) {
      setNotice(painted.message);
      return null;
    }
    const session = editorSession.current;
    try {
      if (editingId) {
        const saved = await updateSkin.mutateAsync({
          id: editingId,
          name: named.name,
          config: painted.config,
        });
        if (editorSession.current === session) setName(saved.name);
        return saved.id;
      }
      if (action === "blocked") {
        setNotice(ownSkinCopy.limit);
        return null;
      }
      const saved = await createSkin.mutateAsync({ name: named.name, config: painted.config });
      if (editorSession.current === session) {
        setEditingId(saved.id);
        setName(saved.name);
      }
      return saved.id;
    } catch (error) {
      setNotice(errorMessage(error));
      return null;
    }
  }

  function startNew() {
    markEditing();
    setEditingId(null);
    setConfirmDrop(false);
    const next = defaultOwnSkinDraft();
    setDraft(next);
    const taken = (list.data?.skins ?? []).map((skin) => skin.name);
    setName(suggestDraftName(next, taken));
    setNotice(canEdit && !canCreateOwnSkin(count) ? ownSkinCopy.limit : null);
  }

  function selectSkin(skin: { id: string; name: string; config: unknown }) {
    markEditing();
    setConfirmDrop(false);
    const painted = previewOwnSkin(skin.config);
    if (!painted.ok) {
      setEditingId(skin.id);
      setName(skin.name);
      setNotice(skinBuilderCopy.unreadable);
      return;
    }
    setEditingId(skin.id);
    setName(skin.name);
    setDraft(draftFromConfig(painted.config));
    setNotice(null);
  }

  const slotCount = canEdit && list.isSuccess ? count : null;
  const premiumForTeaser = access === "edit" ? true : access === "guest" || access === "readonly" ? false : null;
  const teaserSpot = teasers.ready
    ? skinBuilderTeaserSpot({
        premium: premiumForTeaser,
        dismissed: teasers.dismissed,
        askedToSave,
      })
    : null;
  const saveLocked = premiumForTeaser === false;
  const teaserHref = surface === "ios" ? iosPremiumPath : prompt.premiumHref;

  function onLockedSaveAttempt() {
    if (!saveLocked) return;
    if (premiumTeaserVisible({ premium: false, dismissed: teasers.dismissed, spot: "skin-preview" })) return;
    setAskedToSave(true);
  }

  const teaser = teaserSpot ? (
    <PremiumTeaser
      key={teaserSpot}
      spot={teaserSpot}
      message={premiumTeaserMessage(teaserSpot)}
      actionHref={teaserHref}
      onDismiss={() => teasers.dismiss(teaserSpot)}
    />
  ) : null;

  return (
    <main className="flex min-h-dvh flex-col bg-gradient-to-b from-tappen-blue-500 to-tappen-blue-700 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] font-sans text-tappen-blue-100">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
        <header className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-bang text-4xl text-tappen-blue-50 sm:text-5xl">{skinBuilderCopy.title}</h1>
            <p className="mt-1 max-w-md text-sm leading-6 text-tappen-blue-200">{skinBuilderCopy.lede}</p>
          </div>
          <p className="shrink-0 font-bang text-2xl text-tappen-sunset-300" aria-label={skinBuilderCopy.slotsTitle}>
            {skinSlotLabel(slotCount)}
          </p>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="mx-auto flex w-full max-w-[18rem] flex-col gap-3 lg:sticky lg:top-6">
            {liveSkin ? (
              <button
                type="button"
                className="block w-full text-left"
                aria-pressed={face === "back"}
                aria-label={face === "back" ? skinBuilderCopy.flipFace : skinBuilderCopy.flipBack}
                onClick={() => setFace((current) => (current === "front" ? "back" : "front"))}
              >
                <LiveCard playSkin={liveSkin} face={face} />
              </button>
            ) : null}
            <button
              type="button"
              className={secondaryButton}
              aria-pressed={face === "back"}
              onClick={() => setFace((current) => (current === "front" ? "back" : "front"))}
            >
              {face === "back" ? skinBuilderCopy.flipFace : skinBuilderCopy.flipBack}
            </button>
            {teaserSpot === "skin-preview" ? teaser : null}
          </div>

          <form
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canEdit) {
                onLockedSaveAttempt();
                return;
              }
              void (async () => {
                const id = await persist();
                if (id) setNotice(skinBuilderCopy.savedNotice);
              })();
            }}
          >
            {access === "loading" ? <p className="text-sm text-tappen-blue-200">{skinBuilderCopy.checking}</p> : null}
            {access === "error" ? (
              <div className="flex flex-col items-start gap-2 rounded-2xl bg-tappen-blue-800/80 p-4">
                <p className="text-sm leading-6">{skinBuilderCopy.checkFailed}</p>
                <button type="button" className={secondaryButton} onClick={() => void entitlement.refetch()}>
                  {skinBuilderCopy.retry}
                </button>
              </div>
            ) : null}
            {access === "guest" ? (
              <div className="flex flex-col items-start gap-3 rounded-2xl bg-tappen-blue-800/80 p-4">
                <p className="text-sm leading-6">{skinBuilderCopy.guest}</p>
                <PromptLink href={prompt.signInHref} className={primaryButton}>
                  {prompt.signInAction}
                </PromptLink>
              </div>
            ) : null}
            {access === "readonly" ? (
              <p className="text-sm leading-6 text-tappen-blue-200">
                {equipped.isLoading
                  ? skinBuilderCopy.checking
                  : equipped.data
                    ? drifted
                      ? skinBuilderCopy.lapsedDrift
                      : skinBuilderCopy.lapsedSame
                    : skinBuilderCopy.previewOnly}
              </p>
            ) : null}

            {canEdit ? (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className={legendClass}>{skinBuilderCopy.saved}</h2>
                  <button type="button" className={textButton} onClick={startNew}>
                    {skinBuilderCopy.newLook}
                  </button>
                </div>
                {list.isError ? (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-sm leading-6 text-tappen-blue-200">{skinBuilderCopy.listError}</p>
                    <button type="button" className={secondaryButton} onClick={() => void list.refetch()}>
                      {skinBuilderCopy.retry}
                    </button>
                  </div>
                ) : null}
                {list.isSuccess && list.data.skins.length === 0 ? (
                  <p className="text-sm text-tappen-blue-200">{skinBuilderCopy.empty}</p>
                ) : null}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    aria-pressed={classicOn}
                    disabled={!canEdit || busy || !list.isSuccess || classicOn}
                    onClick={() => {
                      void unequipSkin.mutateAsync().then(
                        () => setNotice(skinBuilderCopy.classicHint),
                        (error: unknown) => setNotice(errorMessage(error)),
                      );
                    }}
                    className={`${chipClass(classicOn)} shrink-0`}
                  >
                    {skinBuilderCopy.classic}
                    {classicOn ? <span className="ml-2 text-xs">{skinBuilderCopy.wearing}</span> : null}
                  </button>
                  {(list.data?.skins ?? []).map((skin) => {
                    const selected = skin.id === editingId;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => selectSkin(skin)}
                        className={`${chipClass(selected)} max-w-[14rem] shrink-0 gap-2`}
                      >
                        <span
                          aria-hidden
                          className="size-3 shrink-0 rounded-full ring-1 ring-tappen-blue-50/40"
                          style={{ backgroundColor: swatchFor(skin.config) }}
                        />
                        <span className="truncate">{skin.name}</span>
                        {skin.equipped ? <span className="text-xs">{skinBuilderCopy.wearing}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <label className="flex flex-col gap-2">
              <span className={legendClass}>{skinBuilderCopy.name}</span>
              <input
                value={name}
                maxLength={24}
                autoComplete="off"
                placeholder={skinBuilderCopy.namePlaceholder}
                onChange={(event) => {
                  markEditing();
                  setName(event.target.value);
                }}
                className="min-h-11 w-full rounded-2xl bg-tappen-blue-800 px-4 text-base text-tappen-blue-50 outline-none ring-1 ring-inset ring-tappen-blue-300/40 focus:ring-tappen-sunset-400"
              />
            </label>

            <ColorField color={draftColor(draft)} onColor={paintColor} />
            <ChoiceRow
              label={skinBuilderCopy.pattern}
              group="patterns"
              value={draft.pattern}
              options={patternChoices(draft)}
              onPick={(value) => choose("pattern", value)}
            />
            <ChoiceRow
              label={skinBuilderCopy.frame}
              note={skinBuilderCopy.frameNote}
              group="tiers"
              value={draft.tier}
              options={ownSkinCatalog.tiers}
              onPick={(value) => choose("tier", value)}
            />
            <ChoiceRow
              label={skinBuilderCopy.font}
              group="fonts"
              value={draft.font}
              options={ownSkinCatalog.fonts}
              onPick={(value) => choose("font", value)}
            />
            <ChoiceRow
              label={skinBuilderCopy.ink}
              note={skinBuilderCopy.inkNote}
              group="fontColors"
              value={draft.fontColor}
              options={ownSkinCatalog.fontColors}
              onPick={(value) => choose("fontColor", value)}
            />

            {notice ? (
              <p role="status" className="text-sm leading-6 text-tappen-sunset-200">
                {notice}
              </p>
            ) : null}
            {canEdit && action === "blocked" && editingId === null ? (
              <p className="text-sm leading-6 text-tappen-blue-200">{ownSkinCopy.limit}</p>
            ) : null}

            {teaserSpot === "locked-save" ? teaser : null}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="submit"
                className={`${primaryButton} ${saveLocked ? "opacity-40" : ""}`}
                disabled={saveLocked ? false : !canEdit || busy || action === "blocked"}
              >
                {editingId ? skinBuilderCopy.update : skinBuilderCopy.save}
              </button>
              <button
                type="button"
                className={`${secondaryButton} ${saveLocked ? "opacity-40" : ""}`}
                disabled={saveLocked ? false : !canEdit || busy || (editingId === null && action === "blocked")}
                onClick={() => {
                  if (saveLocked) {
                    onLockedSaveAttempt();
                    return;
                  }
                  void persist().then(async (id) => {
                    if (!id) return;
                    try {
                      await equipSkin.mutateAsync({ id });
                      setNotice(skinBuilderCopy.wornNotice);
                    } catch (error) {
                      setNotice(errorMessage(error));
                    }
                  });
                }}
              >
                {skinBuilderCopy.wear}
              </button>
              {editingId ? (
                confirmDrop ? (
                  <>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={busy}
                      onClick={() => {
                        const session = editorSession.current;
                        const id = editingId;
                        void removeSkin.mutateAsync({ id }).then(
                          () => {
                            if (editorSession.current !== session) return;
                            setEditingId(null);
                            setConfirmDrop(false);
                            const next = defaultOwnSkinDraft();
                            setDraft(next);
                            const taken = (list.data?.skins ?? [])
                              .filter((skin) => skin.id !== id)
                              .map((skin) => skin.name);
                            setName(suggestDraftName(next, taken));
                            setNotice(skinBuilderCopy.droppedNotice);
                          },
                          (error: unknown) => setNotice(errorMessage(error)),
                        );
                      }}
                    >
                      {skinBuilderCopy.dropAsk}
                    </button>
                    <button type="button" className={textButton} onClick={() => setConfirmDrop(false)}>
                      {skinBuilderCopy.keep}
                    </button>
                  </>
                ) : (
                  <button type="button" className={textButton} disabled={busy} onClick={() => setConfirmDrop(true)}>
                    {skinBuilderCopy.drop}
                  </button>
                )
              ) : null}
            </div>
          </form>
        </div>

        <Link href="/" className={`${textButton} self-start`}>
          {skinBuilderCopy.backHome}
        </Link>
      </div>
    </main>
  );
}

function swatchFor(config: unknown) {
  const painted = previewOwnSkin(config);
  if (!painted.ok) return "#eaeaef";
  return painted.playSkin.background.colors.primary;
}
