"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { api } from "@/trpc/react";
import { getRuntime } from "@/client/runtime";
import { saveSeat } from "@/app/_components/rooms/seat";

function cardCountLabel(count: number) {
  return count === 1 ? "1 card" : `${count} cards`;
}

function HostForm() {
  const router = useRouter();
  const [requestedDeck, setRequestedDeck] = useState<string | null>(null);
  const [urlRead, setUrlRead] = useState(false);
  const userPicked = useRef(false);
  // null is the built-in Tappen deck. undefined means the requested deck is still unresolved.
  const [deckId, setDeckId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const { data: decks, isLoading, isError, refetch } = api.room.listDecks.useQuery();

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("deck");
    setRequestedDeck(requested);
    setUrlRead(true);
    if (!requested) setDeckId((current) => (userPicked.current ? current : null));
  }, []);

  useEffect(() => {
    if (!urlRead || !requestedDeck || !decks || userPicked.current) return;
    if (!decks.some((deck) => deck.id === requestedDeck)) return;
    setDeckId(requestedDeck);
  }, [urlRead, requestedDeck, decks]);

  function chooseDeck(id: string | null) {
    userPicked.current = true;
    setDeckId(id);
  }
  const create = api.room.create.useMutation({
    onSuccess: (result) => {
      saveSeat({
        roomId: result.roomId,
        token: result.token,
        playerId: result.playerId,
        role: "STAGE",
        displayName: "Stage",
      });
      router.push(`/room/${result.roomId}`);
    },
    onError: (err) => setError(err.message),
  });

  const options = [
    {
      id: null,
      name: "Tappen",
      description: "The classic pool: official Tappen cards",
      image: "/logo.svg",
      nsfw: false,
    },
    ...(decks ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      description: cardCountLabel(d.cardCount),
      image: d.image,
      nsfw: d.nsfw,
    })),
  ];

  return (
    <div className="flex w-full max-w-md flex-col gap-6">
      <h2 className="text-sm uppercase tracking-widest text-tappen-blue-300">pick a deck</h2>
      {isLoading && (
        <div className="flex justify-center py-8">
          <div className="size-8 animate-spin rounded-full border-4 border-tappen-blue-300 border-t-tappen-sunset-400" />
        </div>
      )}
      <div className="flex flex-col gap-3">
        {options.map((opt) => (
          <button
            key={opt.id ?? "tappen"}
            type="button"
            onClick={() => chooseDeck(opt.id)}
            className={`flex items-center gap-4 rounded-2xl bg-tappen-blue-800 p-4 text-left transition ${
              deckId === opt.id ? "ring-2 ring-tappen-sunset-400" : "hover:bg-tappen-blue-700"
            }`}
          >
            {opt.image ? (
              <Image
                src={opt.image}
                alt=""
                width={48}
                height={48}
                className="rounded-xl bg-tappen-blue-700 object-cover"
              />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-xl bg-tappen-purple-500 font-lilita-one text-xl text-tappen-purple-50">
                {opt.name.charAt(0)}
              </span>
            )}
            <div>
              <div className="font-bold text-tappen-blue-50">{opt.name}</div>
              <div className="flex items-center gap-2 text-sm text-tappen-blue-400">
                <span>{opt.description}</span>
                {opt.nsfw ? (
                  <span className="rounded-full bg-tappen-purple-400 px-2 py-0.5 text-xs font-bold text-tappen-blue-900">
                    Adult
                  </span>
                ) : null}
              </div>
            </div>
          </button>
        ))}
      </div>
      {isError ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm font-bold text-tappen-sunset-400">Could not load your decks. Try again.</p>
          <button type="button" onClick={() => void refetch()} className="text-sm font-semibold text-tappen-sunset-300">
            Try again
          </button>
        </div>
      ) : null}
      {error && <p className="text-sm font-bold text-tappen-sunset-400">{error}</p>}
      <button
        type="button"
        disabled={create.isPending || deckId === undefined}
        onClick={() => {
          if (deckId === undefined) return;
          create.mutate({ deckId });
        }}
        className="font-lilita-one rounded-full bg-tappen-sunset-500 py-4 text-xl text-tappen-blue-900 transition hover:bg-tappen-sunset-400 disabled:opacity-40"
      >
        {create.isPending ? "Starting…" : "Start a night"}
      </button>
      {getRuntime().platform === "ios" ? (
        <Link href="/decks" className="text-center text-sm font-semibold text-tappen-sunset-300">
          Make your own deck
        </Link>
      ) : null}
      <Link href="/" className="text-center text-sm text-tappen-blue-400 hover:text-tappen-blue-200">
        back home
      </Link>
    </div>
  );
}

export default function HostPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-gradient-to-b from-tappen-blue-500 to-tappen-blue-700 p-8 text-center text-tappen-blue-100">
      <h1 className="font-lilita-one text-4xl text-tappen-blue-50">Host a night</h1>
      <HostForm />
    </main>
  );
}
