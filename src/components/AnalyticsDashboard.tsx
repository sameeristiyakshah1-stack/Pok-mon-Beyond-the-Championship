import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Filter } from 'lucide-react';
import { REGION_ZONES } from '../data/aureliaWorld';
import type { GameSaveState, MentorStyle, TelemetryEventRecord } from '../types/rpg';

interface AnalyticsDashboardProps {
  saveState: GameSaveState;
  events: TelemetryEventRecord[];
  onLogReportExport: (fileName: string, content: string, category: 'export_report') => void;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  saveState,
  events,
  onLogReportExport,
}) => {
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [eventFilter, setEventFilter] = useState<string>('ALL');

  const mappedStyle: MentorStyle =
    saveState.philosophy === 'tactics'
      ? 'tactical'
      : saveState.philosophy === 'harmony'
        ? 'bond'
        : 'instinct';

  const combinedEvents = useMemo(() => {
    if (events.length > 0) return events;
    const localRows: TelemetryEventRecord[] = [
      {
        eventId: 'local_start',
        ownerId: 'local',
        eventType: 'zone_visit',
        zoneId: saveState.currentZone,
        pokemonType: 'Pyro',
        mentorStyle: mappedStyle,
        xpGained: 45,
        durationSec: Math.max(60, saveState.playTimeSec),
        createdAt: saveState.lastSavedAt,
      },
    ];
    for (let i = 0; i < saveState.battlesWon; i++) {
      localRows.push({
        eventId: `local_win_${i}`,
        ownerId: 'local',
        eventType: 'battle_win',
        zoneId: saveState.currentZone,
        pokemonType: 'Volt',
        mentorStyle: mappedStyle,
        xpGained: 75,
        durationSec: 40,
        createdAt: saveState.lastSavedAt,
      });
    }
    for (let i = 0; i < saveState.caughtSpecies.length; i++) {
      localRows.push({
        eventId: `local_catch_${i}`,
        ownerId: 'local',
        eventType: 'catch',
        zoneId: saveState.currentZone,
        pokemonType: 'Flora',
        mentorStyle: mappedStyle,
        xpGained: 55,
        durationSec: 25,
        createdAt: saveState.lastSavedAt,
      });
    }
    return localRows;
  }, [events, saveState, mappedStyle]);

  const filtered = useMemo(() => {
    return combinedEvents.filter((ev) => {
      const zOk = zoneFilter === 'ALL' || ev.zoneId === zoneFilter;
      const eOk = eventFilter === 'ALL' || ev.eventType === eventFilter;
      return zOk && eOk;
    });
  }, [combinedEvents, zoneFilter, eventFilter]);

  const totalXp = filtered.reduce((acc, e) => acc + e.xpGained, 0);
  const totalBattles = saveState.battlesWon + saveState.battlesLost;
  const winRate = totalBattles > 0 ? Math.round((saveState.battlesWon / totalBattles) * 100) : 100;

  const zoneStats = useMemo(() => {
    const map = new Map<string, { label: string; xp: number }>();
    Object.values(REGION_ZONES)
      .filter((z) => !z.isInterior)
      .forEach((z) => {
        map.set(z.id, { label: z.name.split(' ')[0], xp: 0 });
      });
    filtered.forEach((ev) => {
      const entry = map.get(ev.zoneId) ?? { label: ev.zoneId, xp: 0 };
      entry.xp += ev.xpGained;
      map.set(ev.zoneId, entry);
    });
    return Array.from(map.values());
  }, [filtered]);

  const maxZoneXp = Math.max(100, ...zoneStats.map((z) => z.xp));
  const styleTotal = Math.max(
    1,
    saveState.philosophyScores.instinct + saveState.philosophyScores.tactics + saveState.philosophyScores.harmony
  );

  const exportCsvReport = () => {
    const headers = ['eventId', 'eventType', 'zoneId', 'element', 'mentorStyle', 'xpGained', 'durationSec', 'createdAt'];
    const rows = filtered.map((e) =>
      [e.eventId, e.eventType, e.zoneId, e.pokemonType, e.mentorStyle, e.xpGained, e.durationSec, e.createdAt || ''].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const fileName = `aurelia_rpg_analytics_${new Date().toISOString().slice(0, 10)}.csv`;
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    onLogReportExport(fileName, csv, 'export_report');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Aurelia Progression & Combat Telemetry
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Zone XP breakdown, Grand Master Kael mentorship alignment, and CSV report export.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsvReport}
          className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-2 hover:opacity-90"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV Report
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <Filter className="w-3.5 h-3.5" />
          <span>Filters:</span>
        </div>
        <select
          aria-label="Filter by Aurelia Zone"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Aurelia Zones</option>
          {Object.values(REGION_ZONES).map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Activity"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Activity Types</option>
          <option value="battle_win">Battles Won</option>
          <option value="catch">Wild Captures</option>
          <option value="mentor_choice">Mentor Choices</option>
          <option value="gym_badge">Stadium Badges</option>
          <option value="zone_visit">Zone Visits</option>
        </select>

        <span className="ml-auto text-xs font-mono text-slate-500">{filtered.length} logs</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Battles Won</p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">{saveState.battlesWon}</p>
          <p className="text-[11px] font-mono text-emerald-500 mt-1">{winRate}% Win Rate</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Filtered XP</p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">{totalXp.toLocaleString()}</p>
          <p className="text-[11px] font-mono text-slate-500 mt-1">Across {filtered.length} events</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Stadium Badges</p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">{saveState.badges.length} / 4</p>
          <p className="text-[11px] font-mono text-amber-500 mt-1">Capture Cap Lv.{saveState.maxCaptureLevel}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Creaturepedia</p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {saveState.caughtSpecies.length} / 45
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-1">{saveState.seenSpecies.length} sighted</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BarChart3 className="w-4 h-4 text-red-500" />
            <span>XP Activity by Aurelia Zone</span>
          </div>
          <svg viewBox="0 0 540 200" className="w-full h-44 overflow-visible" role="img" aria-label="XP by Aurelia Zone">
            {zoneStats.map((z, i) => {
              const barW = 54;
              const gap = 28;
              const x = 24 + i * (barW + gap);
              const barH = Math.max(8, Math.round((z.xp / maxZoneXp) * 130));
              const y = 155 - barH;
              return (
                <g key={z.label}>
                  <rect x={x} y={y} width={barW} height={barH} rx={8} className="fill-red-600 dark:fill-red-500" />
                  <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="fill-slate-700 dark:fill-slate-300 text-[11px] font-mono">
                    {z.xp}
                  </text>
                  <text x={x + barW / 2} y={178} textAnchor="middle" className="fill-slate-500 text-[11px]">
                    {z.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">Training Philosophy Alignment</h4>
          {(
            [
              { key: 'instinct' as const, label: 'Instinct & Tempo', color: 'bg-amber-500' },
              { key: 'tactics' as const, label: 'Tactical Precision', color: 'bg-sky-600' },
              { key: 'harmony' as const, label: 'Partner Harmony', color: 'bg-emerald-600' },
            ]
          ).map((row) => {
            const val = saveState.philosophyScores[row.key] || 0;
            const pct = Math.round((val / styleTotal) * 100);
            return (
              <div key={row.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{row.label}</span>
                  <span className="font-mono text-slate-500">{pct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
