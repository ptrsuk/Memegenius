import type { RoomState } from "@memegenius/shared";

type LeaderboardEntry = {
  playerId: string;
  score: number;
};

type GameSummaryViewProps = {
  room: RoomState;
  leaderboard: LeaderboardEntry[];
  onReturn: () => void;
};

const podiumLayout = [
  { rank: 2, height: "h-36", label: "2nd", accent: "from-slate-400 via-slate-500 to-slate-600" },
  { rank: 1, height: "h-48", label: "1st", accent: "from-amber-500/60 via-amber-400/40 to-amber-300/20" },
  { rank: 3, height: "h-32", label: "3rd", accent: "from-amber-700 via-amber-800 to-amber-900" },
];

const getPlayerDisplay = (room: RoomState, playerId: string | undefined) => {
  if (!playerId) {
    return { name: "Player", avatar: undefined };
  }

  const player = room.players.find((entry) => entry.id === playerId);
  return {
    name: player?.name ?? "Player",
    avatar: player?.avatar ?? undefined,
  };
};

const Avatar = ({ avatar, name, showCrown = false }: { avatar?: string; name: string; showCrown?: boolean }) => {
  const fallback = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="relative">
      {avatar ? (
        <img src={avatar} alt={`${name} avatar`} className="h-16 w-16 rounded-full border-4 border-slate-900 object-cover" />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-slate-900 bg-slate-800 text-2xl font-semibold text-slate-100">
          {fallback}
        </div>
      )}
      {showCrown && (
        <div className="absolute top-[6px] left-1/2 -translate-x-1/2 -translate-y-full z-10">
          <span className="text-4xl" role="img" aria-label="crown">
            👑
          </span>
        </div>
      )}
    </div>
  );
};

export const GameSummaryView = ({ room, leaderboard, onReturn }: GameSummaryViewProps) => {
  const podiumWinners = podiumLayout.map((slot) => ({
    slot,
    entry: leaderboard[slot.rank - 1],
  }));

  const remaining = leaderboard.slice(3);

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-8 rounded-3xl border border-slate-800/60 bg-slate-950/70 p-8 shadow-2xl shadow-black/50">
      <div className="text-center space-y-3">
        <p className="text-sm uppercase tracking-[0.4em] text-slate-500">Game Complete</p>
        <h1 className="text-4xl font-black text-white">You are the true Memegenius</h1>
        <p className="text-base text-slate-400">Here are the final placements for this lobby.</p>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="flex w-full max-w-3xl items-end justify-center gap-6">
          {podiumWinners.map(({ slot, entry }) => {
            const display = entry ? getPlayerDisplay(room, entry.playerId) : null;
            return (
              <div key={slot.rank} className="flex flex-1 flex-col items-center gap-4">
                {entry && display ? (
                  <>
                    <Avatar avatar={display.avatar} name={display.name} showCrown={slot.rank === 1} />
                    <div className="text-center">
                      <p className="text-lg font-semibold text-white">{display.name}</p>
                      <p className="text-sm text-slate-400">{entry.score.toLocaleString()} pts</p>
                    </div>
                  </>
                ) : (
                  <div className="h-20" />
                )}

                <div
                  className={`relative w-full max-w-[160px] rounded-t-3xl border border-slate-800 bg-gradient-to-t ${slot.accent} ${slot.height}`}
                >
                  <div className="absolute top-[70%] left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-full border border-slate-800 bg-slate-950 px-3 py-1 text-xs uppercase tracking-widest text-slate-400">
                    {slot.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {remaining.length > 0 && (
          <div className="w-full rounded-2xl border border-slate-800/70 bg-slate-950/50 p-4">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Honorable mentions</p>
            <div className="space-y-2">
              {remaining.map((entry, index) => {
                const rank = index + 4;
                const { name, avatar } = getPlayerDisplay(room, entry.playerId);
                const fallbackInitial = name.trim().charAt(0).toUpperCase() || "?";
                return (
                  <div
                    key={entry.playerId}
                    className="flex items-center justify-between rounded-xl border border-slate-800/60 bg-slate-900/50 px-4 py-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-slate-500">#{rank}</span>
                      {avatar ? (
                        <img src={avatar} alt={`${name} avatar`} className="h-10 w-10 rounded-full border border-slate-800 object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-800 bg-slate-800 text-base font-semibold text-slate-200">
                          {fallbackInitial}
                        </div>
                      )}
                      <div>
                        <p className="text-base font-medium text-white">{name}</p>
                        <p className="text-xs text-slate-400">{entry.score.toLocaleString()} pts</p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-white">{entry.score.toLocaleString()}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={onReturn}
          className="rounded-2xl bg-sky-500 px-6 py-3 text-base font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Back to dashboard
        </button>
        <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Thanks for playing Memegenius</p>
      </div>
    </section>
  );
};


