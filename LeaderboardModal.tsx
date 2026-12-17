// tslint:disable
/* eslint-disable */
import {Activity, Clock, Sparkles, Star, Trophy, X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {SECTORS, THEME} from './constants';
import {GameRunRecord, RunMode, SaveProgress} from './gameEngine';
import {gameAudio, MenuOverlay} from './utils/helper';

interface LeaderboardModalProps {
  history: GameRunRecord[];
  saveData: SaveProgress;
  onClose: () => void;
}

type ModalTab = 'leaderboard' | 'history';
type ModeFilter = 'all' | RunMode;

function formatRunDateTime(ts: number): string {
  try {
    const d = new Date(ts);
    const datePart = d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const timePart = d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${datePart} · ${timePart}`;
  } catch {
    return '';
  }
}

function formatRelativeAge(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days}d ago`;
  return formatRunDateTime(ts);
}

function getModeBadge(record: GameRunRecord): {
  label: string;
  classes: string;
} {
  if (record.mode === 'chromatic_infinite') {
    return {
      label: `Chromatic ∞ · LVL ${Math.max(1, record.infiniteLevel)}`,
      classes:
        'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    };
  }
  if (record.mode === 'sector_infinite') {
    return {
      label: `S${record.sector} ∞ · LVL ${Math.max(1, record.infiniteLevel)}`,
      classes:
        'bg-purple-500/25 text-purple-200 border-purple-400/55',
    };
  }
  return {
    label: `S${record.sector} Campaign · ${record.progressPct}%`,
    classes: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  };
}

function getOutcomeBadge(outcome: GameRunRecord['outcome']): string {
  switch (outcome) {
    case 'VICTORY':
      return 'bg-amber-400/25 text-amber-200 border-amber-300/60';
    case 'CLEARED':
      return 'bg-emerald-500/25 text-emerald-200 border-emerald-400/55';
    case 'GAME OVER':
      return 'bg-rose-500/20 text-rose-200 border-rose-400/50';
    case 'ENDED':
      return 'bg-slate-600/35 text-slate-200 border-slate-500/55';
  }
}

export default function LeaderboardModal({
  history,
  saveData,
  onClose,
}: LeaderboardModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('leaderboard');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [sectorFilter, setSectorFilter] = useState<number | 'all'>('all');

  const newestFirstHistory = useMemo(
    () =>
      [...history].sort(
        (a, b) => b.timestamp - a.timestamp || b.runNumber - a.runNumber,
      ),
    [history],
  );

  const latestRun = newestFirstHistory[0] ?? null;

  const careerStats = useMemo(() => {
    const totalGames = history.length;
    let highScore = Math.max(
      saveData.bestCampaignScore,
      saveData.bestEndlessScore,
      ...Object.values(saveData.sectorInfiniteBestScores ?? {}),
    );
    let bestStreak = saveData.bestStreak;
    let peakInfLevel = Math.max(
      saveData.bestChromaticLevel ?? 0,
      ...Object.values(saveData.sectorInfiniteBestLevels ?? {}),
    );

    for (const r of history) {
      if (r.score > highScore) highScore = r.score;
      if (r.maxStreak > bestStreak) bestStreak = r.maxStreak;
      if (r.infiniteLevel > peakInfLevel) peakInfLevel = r.infiniteLevel;
    }

    return {totalGames, highScore, bestStreak, peakInfLevel};
  }, [history, saveData]);

  const rankedRecords = useMemo(() => {
    const filtered = history.filter((r) => {
      if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
      if (
        (modeFilter === 'sector_infinite' || modeFilter === 'campaign') &&
        sectorFilter !== 'all' &&
        r.sector !== sectorFilter
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.infiniteLevel !== a.infiniteLevel) {
        return b.infiniteLevel - a.infiniteLevel;
      }
      return b.timestamp - a.timestamp;
    });
  }, [history, modeFilter, sectorFilter]);

  return (
    <MenuOverlay tone="neutral" zIndex={55}>
      <div className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col bg-[#0f172a]/95 backdrop-blur-md border-2 border-amber-300/55 rounded-2xl p-4 [@media(max-height:450px)]:p-2.5 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-[0_24px_68px_rgba(0,0,0,0.94)]">
        {/* Modal Header */}
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy size={20} className="text-amber-300 shrink-0" />
            <h2
              className="text-lg sm:text-2xl [@media(max-height:450px)]:text-base font-black text-amber-200 truncate leading-tight"
              style={{fontFamily: THEME.displayFont}}>
              LEADERBOARD &amp; HISTORY
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Leaderboard"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer">
            <X size={18} />
          </button>
        </div>

        {/* Career Summary Strip */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <div className="px-2 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Games Played
            </div>
            <div className="text-sm sm:text-base font-black text-slate-100">
              {careerStats.totalGames.toLocaleString()}
            </div>
          </div>
          <div className="px-2 py-1.5 rounded-xl bg-slate-900/90 border border-amber-400/35 text-center">
            <div className="text-[10px] uppercase tracking-wider text-amber-300/80 font-semibold">
              High Score
            </div>
            <div className="text-sm sm:text-base font-black text-amber-300">
              {careerStats.highScore.toLocaleString()}
            </div>
          </div>
          <div className="px-2 py-1.5 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-center">
            <div className="text-[10px] uppercase tracking-wider text-cyan-300/80 font-semibold">
              Best Streak
            </div>
            <div className="text-sm sm:text-base font-black text-cyan-200">
              {careerStats.bestStreak}
            </div>
          </div>
          <div className="px-2 py-1.5 rounded-xl bg-slate-900/90 border border-purple-400/35 text-center">
            <div className="text-[10px] uppercase tracking-wider text-purple-300/80 font-semibold">
              Peak ∞ Level
            </div>
            <div className="text-sm sm:text-base font-black text-purple-200">
              {careerStats.peakInfLevel > 0
                ? `LVL ${careerStats.peakInfLevel}`
                : '—'}
            </div>
          </div>
        </div>

        {/* Previous / Latest Game Highlight Card */}
        {latestRun && (
          <div className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-amber-950/55 via-slate-900/90 to-emerald-950/50 border border-amber-300/45 [@media(max-height:450px)]:hidden">
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                <Sparkles size={12} className="text-amber-300 shrink-0" />
                <span>Previous Game · Run #{latestRun.runNumber}</span>
              </div>
              <span className="text-[10px] text-slate-300">
                {formatRelativeAge(latestRun.timestamp)}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${getModeBadge(latestRun).classes}`}>
                  {getModeBadge(latestRun).label}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${getOutcomeBadge(latestRun.outcome)}`}>
                  {latestRun.outcome}
                </span>
              </div>
              <div className="text-sm sm:text-base font-black text-amber-300 whitespace-nowrap">
                {latestRun.score.toLocaleString()} pts
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[10px] text-slate-300">
              <span>
                Streak: <strong className="text-cyan-200">{latestRun.maxStreak}</strong>
              </span>
              <span>
                Shatters:{' '}
                <strong className="text-purple-200">
                  {latestRun.shatteredCount}
                </strong>
              </span>
              <span>
                Dist: <strong className="text-emerald-200">{latestRun.distance}m</strong>
              </span>
              <span className="ml-auto text-slate-400">
                {formatRunDateTime(latestRun.timestamp)}
              </span>
            </div>
          </div>
        )}

        {/* Two Clean Tabs */}
        <div className="w-full grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900/95 border border-slate-700/80">
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setActiveTab('leaderboard');
            }}
            className={`min-h-[42px] px-2 py-1.5 rounded-lg font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-gradient-to-r from-amber-400 to-emerald-300 text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-slate-800'
            }`}>
            <Trophy size={14} className="shrink-0" />
            <span>Leaderboard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setActiveTab('history');
            }}
            className={`min-h-[42px] px-2 py-1.5 rounded-lg font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-cyan-400 to-purple-300 text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-slate-800'
            }`}>
            <Clock size={14} className="shrink-0" />
            <span>All History ({history.length})</span>
          </button>
        </div>

        {/* Mode Filter Pills (Leaderboard Tab) */}
        {activeTab === 'leaderboard' && (
          <div className="w-full flex flex-col gap-1.5">
            <div className="w-full flex flex-wrap items-center gap-1">
              {(
                [
                  {key: 'all', label: 'All'},
                  {key: 'campaign', label: 'Campaign'},
                  {key: 'sector_infinite', label: 'Sector ∞'},
                  {key: 'chromatic_infinite', label: 'Chromatic ∞'},
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setModeFilter(f.key);
                    if (f.key === 'all' || f.key === 'chromatic_infinite') {
                      setSectorFilter('all');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                    modeFilter === f.key
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}>
                  {f.label}
                </button>
              ))}
            </div>

            {(modeFilter === 'sector_infinite' || modeFilter === 'campaign') && (
              <div className="w-full flex items-center gap-1 overflow-x-auto touch-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSectorFilter('all');
                  }}
                  className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                    sectorFilter === 'all'
                      ? 'bg-purple-500/30 border-purple-300 text-purple-100'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-800'
                  }`}>
                  All (1–25)
                </button>
                {SECTORS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setSectorFilter(s.id);
                    }}
                    className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                      sectorFilter === s.id
                        ? 'bg-purple-500/30 border-purple-300 text-purple-100'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-800'
                    }`}>
                    S{String(s.id).padStart(2, '0')}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Scrollable Records List */}
        <div className="w-full max-h-[240px] [@media(max-height:450px)]:max-h-[125px] overflow-y-auto pr-0.5 space-y-1.5">
          {activeTab === 'leaderboard' ? (
            rankedRecords.length === 0 ? (
              <div className="w-full py-6 px-3 rounded-xl bg-slate-900/70 border border-slate-800 text-center text-xs text-slate-400">
                No recorded runs match this filter yet. Launch a Campaign,
                Sector ∞, or Chromatic ∞ run to set your first record!
              </div>
            ) : (
              rankedRecords.map((rec, idx) => {
                const rank = idx + 1;
                const badge = getModeBadge(rec);
                const rankStyle =
                  rank === 1
                    ? 'bg-amber-400 text-slate-950 border-amber-200'
                    : rank === 2
                      ? 'bg-slate-300 text-slate-950 border-white'
                      : rank === 3
                        ? 'bg-amber-700 text-amber-100 border-amber-400/70'
                        : 'bg-slate-800 text-slate-300 border-slate-600';
                return (
                  <div
                    key={rec.id}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg border text-[11px] font-black flex items-center justify-center shrink-0 ${rankStyle}`}>
                      #{rank}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${badge.classes}`}>
                          {badge.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold whitespace-nowrap ${getOutcomeBadge(rec.outcome)}`}>
                          {rec.outcome}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[10px] text-slate-400">
                        <span>
                          Streak:{' '}
                          <strong className="text-slate-200">
                            {rec.maxStreak}
                          </strong>
                        </span>
                        <span>
                          Shatters:{' '}
                          <strong className="text-slate-200">
                            {rec.shatteredCount}
                          </strong>
                        </span>
                        <span>{rec.distance}m</span>
                        <span className="truncate">
                          {formatRunDateTime(rec.timestamp)}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs sm:text-sm font-black text-amber-300">
                        {rec.score.toLocaleString()}
                      </div>
                      <div className="text-[9px] text-slate-400">
                        Run #{rec.runNumber}
                      </div>
                    </div>
                  </div>
                );
              })
            )
          ) : newestFirstHistory.length === 0 ? (
            <div className="w-full py-6 px-3 rounded-xl bg-slate-900/70 border border-slate-800 text-center text-xs text-slate-400">
              Your complete game history is empty. Every single run you play
              will be permanently logged here!
            </div>
          ) : (
            newestFirstHistory.map((rec) => {
              const badge = getModeBadge(rec);
              return (
                <div
                  key={rec.id}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-600/80 flex flex-col items-center justify-center shrink-0">
                    {rec.mode === 'chromatic_infinite' ? (
                      <Activity size={12} className="text-emerald-300" />
                    ) : rec.mode === 'sector_infinite' ? (
                      <Sparkles size={12} className="text-purple-300" />
                    ) : (
                      <Star size={12} className="text-amber-300" />
                    )}
                    <span className="text-[9px] font-bold text-slate-300 leading-none mt-0.5">
                      #{rec.runNumber}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${badge.classes}`}>
                        {badge.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-bold whitespace-nowrap ${getOutcomeBadge(rec.outcome)}`}>
                        {rec.outcome}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[10px] text-slate-400">
                      <span>
                        Streak:{' '}
                        <strong className="text-slate-200">
                          {rec.maxStreak}
                        </strong>
                      </span>
                      <span>
                        Shatters:{' '}
                        <strong className="text-slate-200">
                          {rec.shatteredCount}
                        </strong>
                      </span>
                      <span>{rec.distance}m</span>
                      <span className="text-slate-300">
                        {formatRunDateTime(rec.timestamp)} (
                        {formatRelativeAge(rec.timestamp)})
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs sm:text-sm font-black text-amber-300">
                      {rec.score.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-slate-400">pts</div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Close Action */}
        <button
          type="button"
          autoFocus
          onClick={() => {
            gameAudio.playCrispClick();
            onClose();
          }}
          className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-300 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer">
          Close Records
        </button>
      </div>
    </MenuOverlay>
  );
}
