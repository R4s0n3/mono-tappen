import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { cardLimit, CARD_TEXT_MAX, deckCopy, DECK_NAME_MAX } from "@/shared/decks";
import { iosPremiumPath } from "@/shared/premium-teaser";
import { previewOwnSkin } from "@/shared/skin-builder";
import type { PlaySkin } from "@/shared/own-skin";

import { useAccount } from "../account-session";
import { api } from "../platform/api";

const shell =
  "flex min-h-dvh flex-col items-center gap-4 bg-gradient-to-b from-tappen-blue-500 to-tappen-blue-700 px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[max(1rem,var(--safe-top-clear))] text-tappen-blue-100";

const primaryButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tappen-sunset-500 px-6 text-base font-bold text-tappen-blue-900 disabled:opacity-40";

const quietButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-tappen-blue-800 px-4 font-sans text-sm font-semibold text-tappen-blue-100";

const choiceOn =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-tappen-sunset-500 px-4 font-sans text-sm font-bold text-tappen-blue-900";

const choiceOff = quietButton;

type Source = "mine" | "starred" | "tappen";

type DeckCardRow = {
  cardId: string;
  content: string;
  nsfw: boolean;
  authorName: string;
  playable: boolean;
  editable: boolean;
};

function countLabel(count: number, limit: number) {
  return `${count} of ${limit} cards`;
}

function PreviewCard({ playSkin, content }: { playSkin: PlaySkin | null; content: string }) {
  const background = playSkin?.background.colors.primary ?? "#1d1f2f";
  const secondary = playSkin?.background.colors.secondary ?? "#555a8b";
  const ink = playSkin?.font.color === "light" ? "#eaeaef" : "#0d0e17";
  return (
    <div
      className="flex aspect-[5/7] w-full max-w-xs flex-col justify-between rounded-2xl p-5 shadow-lg"
      style={{ background: `linear-gradient(160deg, ${background}, ${secondary})`, color: ink }}
    >
      <p className="font-serif text-2xl leading-snug">{content}</p>
      <p className="font-sans text-sm font-bold">Your deck</p>
    </div>
  );
}

export function DeckEditorScreen() {
  const { deckId } = useParams();
  const isNew = !deckId;
  const navigate = useNavigate();
  const account = useAccount();
  const utils = api.useUtils();

  const entitlement = api.account.entitlement.useQuery(undefined, { enabled: account.signedIn });
  const deck = api.deck.get.useQuery({ id: deckId ?? "" }, { enabled: account.signedIn && !isNew });
  const entitlementKnown = entitlement.isSuccess;
  const premium = entitlement.data?.premium === true;
  const limit = cardLimit(premium);
  const looks = api.ownSkin.list.useQuery(undefined, { enabled: account.signedIn && premium });

  const [name, setName] = useState("");
  const [cardIds, setCardIds] = useState<string[]>([]);
  const [rows, setRows] = useState<DeckCardRow[]>([]);
  const [ownSkinId, setOwnSkinId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [adult, setAdult] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [source, setSource] = useState<Source>("mine");
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCardId, setConfirmCardId] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(isNew);
  const createdId = useRef<string | null>(null);
  const loadedId = useRef<string | null>(null);

  function draftKey(nextName: string, nextSkin: string | null, nextIds: string[]) {
    return `${nextName.trim()}\n${nextSkin ?? ""}\n${nextIds.join("\n")}`;
  }

  useEffect(() => {
    if (!deckId) return;
    if (createdId.current === deckId) {
      createdId.current = null;
      loadedId.current = deckId;
      return;
    }
    if (loadedId.current === deckId) return;
    if (!deck.data || deck.data.id !== deckId) {
      setHydrated(false);
      return;
    }
    loadedId.current = deckId;
    const nextIds = deck.data.cards.map((card) => card.cardId);
    setName(deck.data.name);
    setCardIds(nextIds);
    setRows(
      deck.data.cards.map((card) => ({
        cardId: card.cardId,
        content: card.content,
        nsfw: card.nsfw,
        authorName: card.authorName,
        playable: card.playable,
        editable: card.editable,
      })),
    );
    setOwnSkinId(deck.data.ownSkinId);
    setSavedKey(draftKey(deck.data.name, deck.data.ownSkinId, nextIds));
    setQuestion("");
    setAdult(false);
    setEditingCardId(null);
    setError("");
    setHydrated(true);
  }, [deck.data, deckId]);

  const pool = api.card.forDeck.useQuery(
    { source, query: source === "tappen" ? search : undefined },
    { enabled: account.signedIn && pickerOpen },
  );

  const createDeck = api.deck.create.useMutation();
  const updateDeck = api.deck.update.useMutation();
  const removeDeck = api.deck.remove.useMutation();
  const createCard = api.card.create.useMutation();
  const updateCard = api.card.update.useMutation();
  const removeCard = api.card.remove.useMutation();

  const selectedLook = looks.data?.skins.find((skin) => skin.id === ownSkinId) ?? null;
  const painted = selectedLook ? previewOwnSkin(selectedLook.config) : null;
  const savedPlaySkin = !isNew && deck.data?.ownSkinId === ownSkinId ? deck.data.playSkin : null;
  const playSkin: PlaySkin | null = ownSkinId ? (painted && painted.ok ? painted.playSkin : savedPlaySkin) : null;
  const previewText = question.trim() || rows[0]?.content || "Ask something real.";
  const saving = createDeck.isPending || updateDeck.isPending;
  const overCardLimit = entitlementKnown && cardIds.length > limit;
  const showAdult = rows.some((row) => cardIds.includes(row.cardId) && row.nsfw && row.playable);

  const rowById = useMemo(() => new Map(rows.map((row) => [row.cardId, row])), [rows]);

  function remember(row: DeckCardRow) {
    setRows((current) => {
      const next = current.filter((item) => item.cardId !== row.cardId);
      next.push(row);
      return next;
    });
  }

  function toggleCard(row: DeckCardRow) {
    if (!entitlementKnown) {
      setError("Could not check Premium. Try again.");
      return;
    }
    if (cardIds.includes(row.cardId)) {
      setError("");
      setCardIds((current) => current.filter((id) => id !== row.cardId));
      return;
    }
    if (cardIds.length >= limit) {
      setError(premium ? deckCopy.full : deckCopy.premiumCards);
      return;
    }
    setError("");
    remember(row);
    setCardIds((current) => (current.includes(row.cardId) ? current : [...current, row.cardId]));
  }

  async function saveQuestion() {
    const text = question.trim();
    if (!text) {
      setError(deckCopy.question);
      return;
    }
    if (!entitlementKnown) {
      setError("Could not check Premium. Try again.");
      return;
    }
    if (!editingCardId && cardIds.length >= limit) {
      setError(premium ? deckCopy.full : deckCopy.premiumCards);
      return;
    }
    setError("");
    try {
      const saved = editingCardId
        ? await updateCard.mutateAsync({ id: editingCardId, content: text, nsfw: adult })
        : await createCard.mutateAsync({ content: text, nsfw: adult });
      const row: DeckCardRow = {
        cardId: saved.cardId,
        content: saved.content,
        nsfw: saved.nsfw,
        authorName: "You",
        playable: true,
        editable: true,
      };
      remember(row);
      setCardIds((current) => (current.includes(saved.cardId) ? current : [...current, saved.cardId]));
      setQuestion("");
      setAdult(false);
      setEditingCardId(null);
      await utils.card.forDeck.invalidate();
      await utils.card.getByPublicId.invalidate(saved.cardId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this card.");
    }
  }

  async function saveDeck() {
    if (!entitlementKnown) {
      setError("Could not check Premium. Try again.");
      return;
    }
    if (overCardLimit) {
      setError(premium ? deckCopy.full : deckCopy.premiumCards);
      return;
    }
    setError("");
    const payload = {
      name,
      cardIds,
      ownSkinId,
    };
    try {
      if (isNew) {
        const created = await createDeck.mutateAsync(payload);
        await utils.deck.list.invalidate();
        await utils.room.listDecks.invalidate();
        createdId.current = created.id;
        loadedId.current = created.id;
        setHydrated(true);
        setSavedKey(draftKey(name, ownSkinId, cardIds));
        navigate(`/decks/${created.id}`, { replace: true });
        return;
      }
      await updateDeck.mutateAsync({ id: deckId, ...payload });
      setSavedKey(draftKey(name, ownSkinId, cardIds));
      await utils.deck.list.invalidate();
      await utils.deck.get.invalidate({ id: deckId });
      await utils.room.listDecks.invalidate();
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this deck.");
    }
  }

  async function deleteDeck() {
    if (!deckId) return;
    try {
      await removeDeck.mutateAsync({ id: deckId });
      await utils.deck.list.invalidate();
      navigate("/decks", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : deckCopy.missing);
    }
  }

  async function deleteCard(cardId: string) {
    try {
      await removeCard.mutateAsync({ id: cardId });
      setCardIds((current) => current.filter((id) => id !== cardId));
      setRows((current) => current.filter((row) => row.cardId !== cardId));
      setConfirmCardId(null);
      if (editingCardId === cardId) {
        setEditingCardId(null);
        setQuestion("");
        setAdult(false);
      }
      await utils.card.forDeck.invalidate();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : deckCopy.cardMissing);
    }
  }

  const savedId = isNew ? null : deckId;
  const clean = savedKey !== null && savedKey === draftKey(name, ownSkinId, cardIds);
  const canHost = Boolean(savedId) && clean && rows.some((row) => cardIds.includes(row.cardId) && row.playable);
  const deckMissing = account.signedIn && !isNew && deck.isSuccess && deck.data == null;
  const waiting =
    !account.ready ||
    (account.signedIn && entitlement.isLoading) ||
    (account.signedIn && !isNew && !hydrated && !deckMissing && !deck.isError);

  return (
    <main className={shell}>
      <h1 className="font-lilita-one text-4xl text-tappen-blue-50">{isNew ? "New deck" : "Your deck"}</h1>
      {waiting ? (
        <div className="size-10 animate-spin rounded-full border-4 border-tappen-blue-300 border-t-tappen-sunset-400" />
      ) : null}
      {account.ready && !account.signedIn ? (
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
          <p className="font-sans text-lg">Sign in to make your own decks.</p>
          <Link to="/account" className={primaryButton}>
            Sign in
          </Link>
        </div>
      ) : null}
      {deckMissing ? <p className="text-center font-sans">{deckCopy.missing}</p> : null}
      {deck.isError ? (
        <p className="max-w-xs text-center font-sans">Could not load this deck. Check the connection and try again.</p>
      ) : null}
      {account.signedIn && !entitlement.isLoading && hydrated && (isNew || deck.data) ? (
        <div className="flex w-full max-w-md flex-col gap-4">
          <label className="flex flex-col gap-2 font-sans text-sm font-semibold text-tappen-blue-200">
            Deck name
            <input
              value={name}
              maxLength={DECK_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              placeholder="Friday table"
              className="min-h-12 rounded-2xl bg-tappen-blue-800 px-4 font-sans text-lg font-semibold text-tappen-blue-50 outline-none ring-tappen-sunset-400 focus:ring-2"
            />
          </label>

          <section className="flex flex-col items-center gap-3">
            <PreviewCard playSkin={playSkin} content={previewText} />
            {showAdult ? (
              <span className="rounded-full bg-tappen-purple-400 px-2 py-1 font-sans text-xs font-bold text-tappen-blue-900">
                Adult
              </span>
            ) : null}
            <p className="font-sans text-sm text-tappen-blue-200">
              {entitlementKnown ? countLabel(cardIds.length, limit) : cardIds.length === 1 ? "1 card" : `${cardIds.length} cards`}
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-tappen-blue-200">Pick a look</h2>
            <p className="font-sans text-sm text-tappen-blue-200">Hosting uses this look first.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setOwnSkinId(null)} className={ownSkinId ? choiceOff : choiceOn}>
                No extra look
              </button>
              {premium
                ? looks.data?.skins.map((skin) => (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => setOwnSkinId(skin.id)}
                      className={ownSkinId === skin.id ? choiceOn : choiceOff}
                    >
                      {skin.name}
                    </button>
                  ))
                : null}
            </div>
            {!premium && ownSkinId && deck.data?.ownSkinName ? (
              <p className="font-sans text-sm">This deck uses {deck.data.ownSkinName}.</p>
            ) : null}
            {premium && looks.data && looks.data.skins.length === 0 ? (
              <p className="font-sans text-sm">You have no looks yet.</p>
            ) : null}
            {premium ? (
              <Link to="/skins" className="font-sans text-sm font-semibold text-tappen-sunset-300">
                Design a look
              </Link>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="font-sans text-sm">{deckCopy.lookPremium}</p>
                <Link to={iosPremiumPath} className="font-sans text-sm font-semibold text-tappen-sunset-300">
                  Get Premium
                </Link>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-tappen-blue-200">Cards</h2>
            {cardIds.length === 0 ? <p className="font-sans text-sm">Add a card to start this deck.</p> : null}
            {cardIds.map((id) => {
              const row = rowById.get(id);
              if (!row) return null;
              return (
                <div key={id} className="rounded-2xl bg-tappen-blue-800 p-3">
                  <p className="font-sans text-base text-tappen-blue-50">{row.content || "Not in play"}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {row.nsfw ? (
                      <span className="rounded-full bg-tappen-purple-400 px-2 py-1 font-sans text-xs font-bold text-tappen-blue-900">
                        Adult
                      </span>
                    ) : null}
                    {!row.playable ? <span className="font-sans text-xs text-tappen-blue-300">Not in play</span> : null}
                    <button type="button" className="font-sans text-sm font-semibold text-tappen-blue-200" onClick={() => toggleCard(row)}>
                      Remove
                    </button>
                    {row.editable ? (
                      <button
                        type="button"
                        className="font-sans text-sm font-semibold text-tappen-blue-200"
                        onClick={() => {
                          setEditingCardId(row.cardId);
                          setQuestion(row.content);
                          setAdult(row.nsfw);
                          setError("");
                        }}
                      >
                        Edit
                      </button>
                    ) : null}
                    {row.editable ? (
                      <button
                        type="button"
                        className="font-sans text-sm font-semibold text-tappen-sunset-300"
                        onClick={() => setConfirmCardId(row.cardId)}
                      >
                        Delete card
                      </button>
                    ) : null}
                  </div>
                  {confirmCardId === row.cardId ? (
                    <div className="mt-2 flex gap-2">
                      <button type="button" className={quietButton} onClick={() => void deleteCard(row.cardId)}>
                        Delete card
                      </button>
                      <button type="button" className={quietButton} onClick={() => setConfirmCardId(null)}>
                        Keep it
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl bg-tappen-blue-800 p-4">
            <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-tappen-blue-200">Write a card</h2>
            <textarea
              value={question}
              maxLength={CARD_TEXT_MAX}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask something real."
              className="min-h-28 w-full resize-none bg-transparent font-serif text-2xl text-tappen-blue-50 outline-none"
            />
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setAdult((value) => !value)}
                className={adult ? "rounded-full bg-tappen-purple-400 px-3 py-2 font-sans text-sm font-bold text-tappen-blue-900" : quietButton}
              >
                Adult card
              </button>
              <span className="font-sans text-sm text-tappen-blue-300">
                {question.length} / {CARD_TEXT_MAX}
              </span>
            </div>
            <button type="button" className={primaryButton} disabled={createCard.isPending || updateCard.isPending} onClick={() => void saveQuestion()}>
              {editingCardId ? "Save card" : "Add this card"}
            </button>
          </section>

          <section className="flex flex-col gap-3">
            <button type="button" className={quietButton} onClick={() => setPickerOpen((open) => !open)}>
              {pickerOpen ? "Hide cards" : "Add a card"}
            </button>
            {pickerOpen ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["mine", "Mine"],
                      ["starred", "Starred"],
                      ["tappen", "Tappen"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" className={`${source === id ? choiceOn : choiceOff} w-full`} onClick={() => setSource(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                {source === "tappen" ? (
                  <input
                    value={search}
                    maxLength={40}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search Tappen cards"
                    className="min-h-11 rounded-2xl bg-tappen-blue-800 px-4 font-sans text-base text-tappen-blue-50 outline-none"
                  />
                ) : null}
                {pool.isPending ? <div className="mx-auto size-8 animate-spin rounded-full border-4 border-tappen-blue-300 border-t-tappen-sunset-400" /> : null}
                {pool.data?.cards.map((card) => {
                  const selected = cardIds.includes(card.cardId);
                  const row: DeckCardRow = {
                    cardId: card.cardId,
                    content: card.content,
                    nsfw: card.nsfw,
                    authorName: card.authorName,
                    playable: true,
                    editable: card.editable,
                  };
                  return (
                    <button
                      key={card.cardId}
                      type="button"
                      onClick={() => toggleCard(row)}
                      className={`rounded-2xl p-3 text-left ${selected ? "bg-tappen-blue-900 ring-2 ring-tappen-sunset-400" : "bg-tappen-blue-800"}`}
                    >
                      <span className="block font-sans text-sm text-tappen-blue-50">{card.content}</span>
                      <span className="mt-1 flex items-center gap-2 font-sans text-xs text-tappen-blue-300">
                        {card.authorName}
                        {card.nsfw ? <span className="rounded-full bg-tappen-purple-400 px-2 py-0.5 font-bold text-tappen-blue-900">Adult</span> : null}
                        {selected ? <span>In deck</span> : null}
                      </span>
                    </button>
                  );
                })}
              </>
            ) : null}
          </section>

          {entitlement.isError ? (
            <div className="flex flex-col items-center gap-2">
              <p className="font-sans text-sm">Could not check Premium. Try again.</p>
              <button type="button" className={quietButton} onClick={() => void entitlement.refetch()}>
                Try again
              </button>
            </div>
          ) : null}
          {overCardLimit ? <p className="font-sans text-sm text-tappen-sunset-300">{premium ? deckCopy.full : deckCopy.premiumCards}</p> : null}
          {entitlementKnown && !premium && overCardLimit ? (
            <Link to={iosPremiumPath} className="font-sans text-sm font-semibold text-tappen-sunset-300">
              Get Premium
            </Link>
          ) : null}
          {error ? <p className="font-sans text-sm text-tappen-sunset-300">{error}</p> : null}

          <button type="button" className={primaryButton} disabled={saving || !entitlementKnown} onClick={() => void saveDeck()}>
            {saving ? "Saving" : "Save deck"}
          </button>
          {savedId && canHost ? (
            <Link to={`/host?deck=${savedId}`} className={primaryButton}>
              Host a night
            </Link>
          ) : null}
          {savedId && !canHost ? (
            <p className="text-center font-sans text-sm">
              {clean ? "Add a card before you play." : "Save the deck before you play."}
            </p>
          ) : null}
          {savedId && canHost ? (
            <Link to={`/?did=${savedId}`} className={`${quietButton} w-full`}>
              Play solo
            </Link>
          ) : null}
          {savedId && !confirmDelete ? (
            <button type="button" className="font-sans text-sm font-semibold text-tappen-sunset-300" onClick={() => setConfirmDelete(true)}>
              Delete deck
            </button>
          ) : null}
          {confirmDelete ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-tappen-blue-800 p-4">
              <p className="font-sans text-sm">Delete this deck?</p>
              <button type="button" className={primaryButton} onClick={() => void deleteDeck()}>
                Delete deck
              </button>
              <button type="button" className={quietButton} onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <Link to="/decks" className="font-sans text-sm font-semibold text-tappen-blue-200">
        Back
      </Link>
    </main>
  );
}
