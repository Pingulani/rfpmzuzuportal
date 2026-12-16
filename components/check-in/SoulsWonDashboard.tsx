'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../../utils/supabase';
import SoulsWonModal from './SoulsWonModal';
import {
  HeartHandshake,
  Plus,
  Search,
  Award,
  MapPin,
  Clock,
  CheckCircle2,
  UserCheck,
  RefreshCw,
  X,
  Phone,
  MessageCircle,
  Edit3,
  Trash2,
} from 'lucide-react';

export interface SoulWonRecord {
  id: string;
  soul_name: string;
  gender: string;
  date_won: string;
  conversion_status: string;
  location_event: string;
  event_name: string;
  contact_info: string;
  age_group: string;
  followup_status: string;
  evangelist_name: string;
  evangelist_zone: string;
  service_event: string;
  service_id?: string | null;
  notes?: string | null;
  created_at?: string;
}

interface SoulsWonDashboardProps {
  onOpenAddModal: () => void;
  refreshKey?: number;
}

const FOLLOWUP_STAGES = [
  'Not Followed Up',
  'Being Followed Up',
  'Followed Up',
] as const;

function formatWhatsAppNumber(rawPhone: string): string | null {
  if (!rawPhone || rawPhone.trim().toUpperCase() === 'NP') return null;
  const firstSegment = rawPhone.split('/')[0].trim();
  const digits = firstSegment.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.startsWith('0') && digits.length === 10) {
    return `265${digits.slice(1)}`;
  }
  if (digits.startsWith('265')) {
    return digits;
  }
  return digits;
}

export default function SoulsWonDashboard({
  onOpenAddModal,
  refreshKey = 0,
}: SoulsWonDashboardProps) {
  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [souls, setSouls] = useState<SoulWonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editingSoul, setEditingSoul] = useState<SoulWonRecord | null>(null);
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'THIS_MONTH' | 'THIS_WEEK'>('ALL');
  const [followupFilter, setFollowupFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [evangelistFilter, setEvangelistFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchSouls = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('souls_won')
      .select('*')
      .order('date_won', { ascending: false });

    if (!error && data) {
      const normalized: SoulWonRecord[] = data.map((row: Record<string, unknown>) => {
        const legacyFullName = `${String(row.first_name || '')} ${String(row.last_name || '')}`.trim();
        return {
          id: String(row.id),
          soul_name: String(row.soul_name || legacyFullName || 'Unnamed Soul').trim(),
          gender: String(row.gender || 'Male'),
          date_won: String(row.date_won || '').split('T')[0],
          conversion_status: String(row.conversion_status || 'New Convert'),
          location_event: String(row.location_event || row.residence || ''),
          event_name: String(row.event_name || row.service_event || ''),
          contact_info: String(row.contact_info || row.phone || 'NP'),
          age_group: String(row.age_group || ''),
          followup_status: String(row.followup_status || 'Not Followed Up'),
          evangelist_name: String(row.evangelist_name || row.invited_by || 'Unknown Evangelist').trim(),
          evangelist_zone: String(row.evangelist_zone || row.zone || 'Unknown Zone').trim(),
          service_event: String(row.service_event || 'Sunday Service'),
          service_id: row.service_id ? String(row.service_id) : null,
          notes: row.notes ? String(row.notes) : null,
          created_at: row.created_at ? String(row.created_at) : undefined,
        };
      });
      setSouls(normalized);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchSouls();
  }, [fetchSouls, refreshKey]);

  useEffect(() => {
    const channel = supabase
      .channel('souls-won-dashboard-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'souls_won' },
        () => {
          fetchSouls();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchSouls]);

  const handleInlineFollowupChange = async (soulId: string, nextStatus: string) => {
    const previous = souls;
    setUpdatingId(soulId);
    setSouls((prev) =>
      prev.map((item) =>
        item.id === soulId ? { ...item, followup_status: nextStatus } : item
      )
    );

    const { error } = await supabase
      .from('souls_won')
      .update({ followup_status: nextStatus })
      .eq('id', soulId);

    setUpdatingId(null);
    if (error) {
      setSouls(previous);
      alert(`Could not update follow-up status: ${error.message}`);
    }
  };

  const handleDeleteSoul = async (soul: SoulWonRecord) => {
    if (
      !window.confirm(
        `Delete soul winning record for "${soul.soul_name}"? This cannot be undone.`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from('souls_won')
      .delete()
      .eq('id', soul.id);

    if (error) {
      alert(`Failed to delete record: ${error.message}`);
      return;
    }

    setSouls((prev) => prev.filter((item) => item.id !== soul.id));
  };

  const periodSouls = useMemo(() => {
    if (periodFilter === 'ALL') return souls;
    if (periodFilter === 'THIS_MONTH') {
      return souls.filter((s) => (s.date_won || '').startsWith(currentMonthPrefix));
    }
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const cutoff = sevenDaysAgo.toISOString().split('T')[0];
    return souls.filter((s) => (s.date_won || '') >= cutoff);
  }, [souls, periodFilter, currentMonthPrefix]);

  const kpis = useMemo(() => {
    const total = periodSouls.length;
    const newConverts = periodSouls.filter(
      (s) => s.conversion_status.toLowerCase() === 'new convert' || s.conversion_status.toLowerCase() === 'nc'
    ).length;
    const encouraged = periodSouls.filter(
      (s) => s.conversion_status.toLowerCase() === 'encouraged'
    ).length;
    const notFollowedUp = periodSouls.filter(
      (s) => s.followup_status === 'Not Followed Up'
    ).length;
    const beingFollowedUp = periodSouls.filter(
      (s) => s.followup_status === 'Being Followed Up' || s.followup_status === 'Follow-Up In Progress'
    ).length;
    const followedUp = periodSouls.filter(
      (s) => s.followup_status === 'Followed Up' || s.followup_status === 'Integrated into Church'
    ).length;
    const completionPct = total > 0 ? Math.round((followedUp / total) * 100) : 0;

    return {
      total,
      newConverts,
      encouraged,
      notFollowedUp,
      beingFollowedUp,
      followedUp,
      completionPct,
    };
  }, [periodSouls]);

  const topEvangelists = useMemo(() => {
    const map = new Map<string, { name: string; zone: string; count: number; followedUp: number }>();

    periodSouls.forEach((s) => {
      const key = s.evangelist_name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: s.evangelist_name,
          zone: s.evangelist_zone,
          count: 0,
          followedUp: 0,
        });
      }
      const entry = map.get(key)!;
      entry.count += 1;
      if (s.followup_status === 'Followed Up' || s.followup_status === 'Integrated into Church') {
        entry.followedUp += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [periodSouls]);

  const zoneBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    periodSouls.forEach((s) => {
      const zone = s.evangelist_zone || 'Unknown Zone';
      map.set(zone, (map.get(zone) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([zone, count]) => ({ zone, count }))
      .sort((a, b) => b.count - a.count);
  }, [periodSouls]);

  const filteredSouls = useMemo(() => {
    return periodSouls.filter((s) => {
      if (followupFilter !== 'ALL' && s.followup_status !== followupFilter) return false;
      if (zoneFilter !== 'ALL' && s.evangelist_zone !== zoneFilter) return false;
      if (
        evangelistFilter !== 'ALL' &&
        s.evangelist_name.toLowerCase() !== evangelistFilter.toLowerCase()
      ) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.soul_name.toLowerCase().includes(q) ||
        s.evangelist_name.toLowerCase().includes(q) ||
        s.evangelist_zone.toLowerCase().includes(q) ||
        s.location_event.toLowerCase().includes(q) ||
        s.event_name.toLowerCase().includes(q) ||
        s.contact_info.toLowerCase().includes(q)
      );
    });
  }, [periodSouls, followupFilter, zoneFilter, evangelistFilter, searchQuery]);

  const maxZoneCount = zoneBreakdown.length > 0 ? zoneBreakdown[0].count : 1;

  return (
    <div className="w-full max-w-6xl space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#3D0908]/15 p-4 md:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#3D0908] text-white flex items-center justify-center shrink-0 shadow-sm">
            <HeartHandshake className="w-5 h-5 text-rfp-gold" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#3D0908]/70 block">
              Evangelism &amp; Follow-Up Tracker
            </span>
            <h2 className="text-lg md:text-xl font-black text-slate-900">
              Soul Winning Dashboard
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setPeriodFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'ALL'
                  ? 'bg-white text-[#3D0908] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => setPeriodFilter('THIS_MONTH')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'THIS_MONTH'
                  ? 'bg-white text-[#3D0908] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setPeriodFilter('THIS_WEEK')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'THIS_WEEK'
                  ? 'bg-white text-[#3D0908] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Last 7 Days
            </button>
          </div>

          <button
            type="button"
            onClick={fetchSouls}
            title="Refresh records"
            className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="px-4 py-2.5 rounded-xl bg-[#3D0908] hover:bg-black text-white text-xs font-black uppercase tracking-wider shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4 text-rfp-gold" />
            Log a Soul
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white rounded-xl border border-[#3D0908]/15 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-slate-400">
              Total Souls Won
            </p>
            <p className="text-2xl md:text-3xl font-black text-slate-800 mt-1">{kpis.total}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">
              {kpis.newConverts} New Converts • {kpis.encouraged} Encouraged
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#3D0908]/5 text-[#3D0908] flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) =>
              prev === 'Not Followed Up' ? 'ALL' : 'Not Followed Up'
            )
          }
          className={`text-left bg-white rounded-xl border p-4 shadow-sm flex items-center justify-between transition-all ${
            followupFilter === 'Not Followed Up'
              ? 'border-rose-500 ring-2 ring-rose-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-slate-400">
              Not Followed Up
            </p>
            <p className="text-2xl md:text-3xl font-black text-rose-600 mt-1">{kpis.notFollowedUp}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">Click to filter pending</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) =>
              prev === 'Being Followed Up' ? 'ALL' : 'Being Followed Up'
            )
          }
          className={`text-left bg-white rounded-xl border p-4 shadow-sm flex items-center justify-between transition-all ${
            followupFilter === 'Being Followed Up'
              ? 'border-amber-500 ring-2 ring-amber-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-slate-400">
              Being Followed Up
            </p>
            <p className="text-2xl md:text-3xl font-black text-amber-600 mt-1">{kpis.beingFollowedUp}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">Active visitation &amp; calls</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) => (prev === 'Followed Up' ? 'ALL' : 'Followed Up'))
          }
          className={`text-left bg-white rounded-xl border p-4 shadow-sm flex items-center justify-between transition-all ${
            followupFilter === 'Followed Up'
              ? 'border-emerald-500 ring-2 ring-emerald-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div>
            <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-slate-400">
              Followed Up
            </p>
            <p className="text-2xl md:text-3xl font-black text-emerald-700 mt-1">
              {kpis.followedUp}{' '}
              <span className="text-sm font-bold text-slate-400">
                ({kpis.completionPct}%)
              </span>
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">Completed follow-up</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* 2-Column Leaderboard: Top Soul Winners & Zone Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Top Soul Winners */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#3D0908]" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Top Soul Winners ({topEvangelists.length})
              </h3>
            </div>
            {evangelistFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setEvangelistFilter('ALL')}
                className="text-[11px] font-bold text-[#3D0908] hover:underline"
              >
                Show All
              </button>
            )}
          </div>

          <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
            {topEvangelists.length === 0 ? (
              <p className="text-xs text-slate-400 font-semibold text-center py-8">
                No soul winners recorded yet.
              </p>
            ) : (
              topEvangelists.map((ev, idx) => {
                const isSelected =
                  evangelistFilter.toLowerCase() === ev.name.toLowerCase();
                return (
                  <button
                    key={ev.name}
                    type="button"
                    onClick={() =>
                      setEvangelistFilter((prev) =>
                        prev.toLowerCase() === ev.name.toLowerCase() ? 'ALL' : ev.name
                      )
                    }
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'bg-[#3D0908]/5 border-[#3D0908]'
                        : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-rfp-gold text-[#3D0908]'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-900'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <p className="text-xs font-black text-slate-900 truncate">{ev.name}</p>
                        <p className="text-[11px] font-semibold text-slate-500">{ev.zone}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 ml-3">
                      <span className="text-sm font-black text-[#3D0908] block">
                        {ev.count} {ev.count === 1 ? 'Soul' : 'Souls'}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {ev.followedUp}/{ev.count} followed up
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Souls by Zone & Campus */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#3D0908]" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Souls by Zone &amp; Campus ({zoneBreakdown.length})
              </h3>
            </div>
            {zoneFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setZoneFilter('ALL')}
                className="text-[11px] font-bold text-[#3D0908] hover:underline"
              >
                Show All
              </button>
            )}
          </div>

          <div className="p-4 space-y-2.5 max-h-72 overflow-y-auto">
            {zoneBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 font-semibold text-center py-8">
                No zone data recorded yet.
              </p>
            ) : (
              zoneBreakdown.map((item) => {
                const widthPct = Math.max(8, Math.round((item.count / maxZoneCount) * 100));
                const isSelected = zoneFilter === item.zone;
                return (
                  <button
                    key={item.zone}
                    type="button"
                    onClick={() =>
                      setZoneFilter((prev) => (prev === item.zone ? 'ALL' : item.zone))
                    }
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-[#3D0908]/5 border-[#3D0908]'
                        : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs mb-1.5">
                      <span className="font-black text-slate-900">{item.zone}</span>
                      <span className="font-black text-[#3D0908]">
                        {item.count} {item.count === 1 ? 'Soul' : 'Souls'}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#3D0908] rounded-full transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Logged Souls Records Table with Inline Follow-Up & Actions */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xl overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-black uppercase tracking-wider text-gray-800">
              Logged Souls Records ({filteredSouls.length})
            </h3>

            {(followupFilter !== 'ALL' ||
              zoneFilter !== 'ALL' ||
              evangelistFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setFollowupFilter('ALL');
                  setZoneFilter('ALL');
                  setEvangelistFilter('ALL');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700"
              >
                <X className="w-3 h-3" />
                Clear Filters
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-auto">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search soul, evangelist, area..."
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs font-medium text-gray-900 w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[60vh]">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#3D0908] text-white uppercase font-black tracking-wider text-[11px] sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4">Date Won</th>
                <th className="py-3 px-4">Soul Details</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Location &amp; Event</th>
                <th className="py-3 px-4">Evangelist &amp; Zone</th>
                <th className="py-3 px-4">Follow-Up Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-medium text-gray-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-gray-400 font-bold uppercase tracking-widest animate-pulse"
                  >
                    Loading soul winning records...
                  </td>
                </tr>
              ) : filteredSouls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400 font-semibold">
                    No soul winning records found. Click &ldquo;Log a Soul&rdquo; to add one.
                  </td>
                </tr>
              ) : (
                filteredSouls.map((s) => {
                  const waPhone = formatWhatsAppNumber(s.contact_info);
                  const welcomeText = encodeURIComponent(
                    `Shalom ${s.soul_name}, greetings from Raised For A Purpose Ministries (Mzuzu Branch)! We are checking in on you and praying for you.`
                  );

                  return (
                    <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-gray-700 whitespace-nowrap">
                        {s.date_won || '—'}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-gray-900">{s.soul_name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {s.gender}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              s.conversion_status.toLowerCase() === 'encouraged'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {s.conversion_status}
                          </span>
                        </div>
                        {s.age_group && (
                          <p className="text-[11px] text-gray-500 mt-0.5">{s.age_group}</p>
                        )}
                        {s.notes && (
                          <p className="text-[11px] text-gray-500 italic mt-0.5">{s.notes}</p>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-gray-700">{s.contact_info || 'NP'}</div>
                        {waPhone && (
                          <div className="flex items-center gap-1.5 mt-1">
                            <a
                              href={`tel:${s.contact_info.split('/')[0].trim()}`}
                              title="Call soul"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                            >
                              <Phone className="w-3 h-3" /> Call
                            </a>
                            <a
                              href={`https://wa.me/${waPhone}?text=${welcomeText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send WhatsApp follow-up"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold"
                            >
                              <MessageCircle className="w-3 h-3" /> WhatsApp
                            </a>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-bold text-gray-800">
                          {s.location_event || '—'}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {s.event_name || s.service_event}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-bold text-gray-900">{s.evangelist_name}</p>
                        <p className="text-[11px] font-semibold text-[#3D0908]">
                          {s.evangelist_zone}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <select
                          aria-label={`Follow-up status for ${s.soul_name}`}
                          disabled={updatingId === s.id}
                          value={s.followup_status}
                          onChange={(e) =>
                            handleInlineFollowupChange(s.id, e.target.value)
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#3D0908] ${
                            s.followup_status === 'Not Followed Up'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : s.followup_status === 'Followed Up' ||
                                s.followup_status === 'Integrated into Church'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {FOLLOWUP_STAGES.map((stage) => (
                            <option key={stage} value={stage}>
                              {stage}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingSoul(s)}
                            title="Edit soul record"
                            className="px-2.5 py-1.5 bg-slate-100 text-black font-black rounded-lg hover:bg-slate-200 transition-colors inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSoul(s)}
                            title="Delete soul record"
                            className="px-2.5 py-1.5 bg-black text-white font-black rounded-lg hover:bg-[#3D0908] transition-colors inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Soul Modal */}
      <SoulsWonModal
        isOpen={editingSoul !== null}
        editingSoul={editingSoul}
        onClose={() => setEditingSoul(null)}
        onSuccess={() => {
          setEditingSoul(null);
          fetchSouls();
        }}
      />
    </div>
  );
}