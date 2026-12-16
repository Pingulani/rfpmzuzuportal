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
  UserPlus,
  RefreshCw,
  X,
  Phone,
  MessageCircle,
  Edit3,
  Trash2,
  Calendar,
  Download,
  ChevronLeft,
  ChevronRight,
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

type PeriodMode = 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'LAST_7_DAYS' | 'SPECIFIC_MONTH';

const FOLLOWUP_OPTIONS = [
  'Not Followed Up',
  'Being Followed Up',
  'Followed Up',
] as const;

const VALID_MEMBER_ZONES = new Set([
  'Zone 1',
  'Zone 2',
  'Zone 3',
  'Zone 4',
  'MCA',
  'Mzuzu Technical',
  'MIT',
  'MZUNI',
  'UNILIA',
  'MIJ',
  'Other Branches',
  'Special Services',
]);

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!year || monthIdx < 0 || monthIdx > 11) return ym;
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

function getMonthPrefix(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function normalizeFullName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseMalawiPhone(raw: string): { display: string; tel: string; wa: string } | null {
  if (!raw || raw.trim().toUpperCase() === 'NP') return null;
  const firstEntry = raw.split('/')[0].trim();
  const digits = firstEntry.replace(/\D/g, '');
  if (digits.length < 7) return null;

  let intl = digits;
  if (digits.startsWith('0') && digits.length === 10) {
    intl = `265${digits.slice(1)}`;
  } else if (!digits.startsWith('265') && digits.length === 9) {
    intl = `265${digits}`;
  }

  return {
    display: firstEntry,
    tel: `+${intl}`,
    wa: intl,
  };
}

export default function SoulsWonDashboard({
  onOpenAddModal,
  refreshKey = 0,
}: SoulsWonDashboardProps) {
  const [souls, setSouls] = useState<SoulWonRecord[]>([]);
  const [memberNamesSet, setMemberNamesSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [editingSoul, setEditingSoul] = useState<SoulWonRecord | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Timeframe & Month Filters
  const [periodMode, setPeriodMode] = useState<PeriodMode>('ALL');
  const [selectedMonthYm, setSelectedMonthYm] = useState<string>(() => getMonthPrefix(new Date()));

  // Attribute & Search Filters
  const [followupFilter, setFollowupFilter] = useState<string>('ALL');
  const [conversionFilter, setConversionFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [evangelistFilter, setEvangelistFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const fetchExistingMemberNames = useCallback(async () => {
    const names = new Set<string>();
    let page = 0;
    const batchSize = 1000;

    while (true) {
      const { data, error } = await supabase
        .from('members')
        .select('first_name, last_name')
        .range(page * batchSize, (page + 1) * batchSize - 1);

      if (error || !data || data.length === 0) break;

      data.forEach((m: { first_name?: string | null; last_name?: string | null }) => {
        const full = `${m.first_name || ''} ${m.last_name || ''}`.trim();
        if (full) names.add(normalizeFullName(full));
      });

      if (data.length < batchSize) break;
      page++;
    }

    setMemberNamesSet(names);
  }, []);

  const fetchSouls = useCallback(async () => {
    setLoading(true);
    const [{ data, error }] = await Promise.all([
      supabase
        .from('souls_won')
        .select('*')
        .order('date_won', { ascending: false }),
      fetchExistingMemberNames(),
    ]);

    if (!error && data) {
      const normalized: SoulWonRecord[] = data.map((row: Record<string, unknown>) => {
        const legacyFullName = `${String(row.first_name || '')} ${String(row.last_name || '')}`.trim();
        const rawStatus = String(row.followup_status || 'Not Followed Up').trim();
        const normalizedFollowup =
          rawStatus === 'Followed Up' ||
          rawStatus === 'Integrated into Church' ||
          rawStatus === 'Attended Service'
            ? 'Followed Up'
            : rawStatus === 'Being Followed Up' ||
              rawStatus === 'Follow-Up In Progress' ||
              rawStatus === 'Contacted / Called' ||
              rawStatus === 'Visited'
            ? 'Being Followed Up'
            : 'Not Followed Up';

        return {
          id: String(row.id),
          soul_name: String(row.soul_name || legacyFullName || 'Unnamed Soul').trim(),
          gender: String(row.gender || 'M').trim(),
          date_won: String(row.date_won || '').split('T')[0],
          conversion_status: String(row.conversion_status || 'NC').trim(),
          location_event: String(row.location_event || row.residence || '').trim(),
          event_name: String(row.event_name || row.service_event || '').trim(),
          contact_info: String(row.contact_info || row.phone || 'NP').trim(),
          age_group: String(row.age_group || '').trim(),
          followup_status: normalizedFollowup,
          evangelist_name: String(row.evangelist_name || row.invited_by || 'Unknown Evangelist').trim(),
          evangelist_zone: String(row.evangelist_zone || row.zone || 'Unknown Zone').trim(),
          service_event: String(row.service_event || 'Sunday Service').trim(),
          service_id: row.service_id ? String(row.service_id) : null,
          notes: row.notes ? String(row.notes).trim() : null,
          created_at: row.created_at ? String(row.created_at) : undefined,
        };
      });
      setSouls(normalized);
    }
    setLoading(false);
  }, [fetchExistingMemberNames]);

  useEffect(() => {
    fetchSouls();
  }, [fetchSouls, refreshKey]);

  useEffect(() => {
    const channel = supabase
      .channel('souls-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'souls_won' }, () => {
        fetchSouls();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchSouls]);

  // Reset pagination & clear bulk selection when filters change
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  }, [periodMode, selectedMonthYm, followupFilter, conversionFilter, zoneFilter, evangelistFilter, searchQuery, pageSize]);

  // Auto-dismiss status toast after 4 seconds
  useEffect(() => {
    if (!actionBanner) return;
    const timer = window.setTimeout(() => setActionBanner(null), 4000);
    return () => window.clearTimeout(timer);
  }, [actionBanner]);

  // Build sorted list of available months (from historical records + past 12 months)
  const availableMonths = useMemo(() => {
    const counts = new Map<string, number>();

    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      counts.set(getMonthPrefix(d), 0);
    }

    souls.forEach((s) => {
      if (s.date_won && s.date_won.length >= 7) {
        const ym = s.date_won.slice(0, 7);
        counts.set(ym, (counts.get(ym) || 0) + 1);
      }
    });

    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ym, count]) => ({
        ym,
        label: `${formatMonthLabel(ym)} (${count})`,
        count,
      }));
  }, [souls]);

  // Filter records by active timeframe
  const periodSouls = useMemo(() => {
    const now = new Date();
    const thisMonthPrefix = getMonthPrefix(now);
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthPrefix = getMonthPrefix(lastMonthDate);

    if (periodMode === 'ALL') return souls;
    if (periodMode === 'THIS_MONTH') {
      return souls.filter((s) => (s.date_won || '').startsWith(thisMonthPrefix));
    }
    if (periodMode === 'LAST_MONTH') {
      return souls.filter((s) => (s.date_won || '').startsWith(lastMonthPrefix));
    }
    if (periodMode === 'SPECIFIC_MONTH') {
      return souls.filter((s) => (s.date_won || '').startsWith(selectedMonthYm));
    }
    if (periodMode === 'LAST_7_DAYS') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 7);
      const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
        cutoff.getDate()
      ).padStart(2, '0')}`;
      return souls.filter((s) => (s.date_won || '') >= cutoffStr);
    }
    return souls;
  }, [souls, periodMode, selectedMonthYm]);

  // 4 KPI Metrics
  const kpis = useMemo(() => {
    const total = periodSouls.length;
    const newConverts = periodSouls.filter((s) => {
      const st = s.conversion_status.toLowerCase();
      return st === 'new convert' || st === 'nc';
    }).length;
    const encouraged = periodSouls.filter(
      (s) => s.conversion_status.toLowerCase() === 'encouraged'
    ).length;
    const notFollowedUp = periodSouls.filter(
      (s) => s.followup_status === 'Not Followed Up'
    ).length;
    const beingFollowedUp = periodSouls.filter(
      (s) => s.followup_status === 'Being Followed Up'
    ).length;
    const followedUp = periodSouls.filter(
      (s) => s.followup_status === 'Followed Up'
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

  // Evangelist Leaderboard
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
      if (s.followup_status === 'Followed Up') {
        entry.followedUp += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [periodSouls]);

  // Zone & Campus Breakdown with Follow-Up Completion Rates
  const zoneBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; followedUp: number }>();
    periodSouls.forEach((s) => {
      const zone = s.evangelist_zone || 'Unknown Zone';
      if (!map.has(zone)) {
        map.set(zone, { count: 0, followedUp: 0 });
      }
      const entry = map.get(zone)!;
      entry.count += 1;
      if (s.followup_status === 'Followed Up') {
        entry.followedUp += 1;
      }
    });
    return Array.from(map.entries())
      .map(([zone, stats]) => ({
        zone,
        count: stats.count,
        followedUp: stats.followedUp,
        completionPct: stats.count > 0 ? Math.round((stats.followedUp / stats.count) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [periodSouls]);

  // Filtered Roster Rows
  const filteredSouls = useMemo(() => {
    return periodSouls.filter((s) => {
      if (followupFilter !== 'ALL' && s.followup_status !== followupFilter) return false;
      if (conversionFilter !== 'ALL') {
        const st = s.conversion_status.toLowerCase();
        if (conversionFilter === 'NC' && st !== 'nc' && st !== 'new convert') return false;
        if (conversionFilter === 'Encouraged' && st !== 'encouraged') return false;
      }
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
        s.contact_info.toLowerCase().includes(q) ||
        (s.notes || '').toLowerCase().includes(q)
      );
    });
  }, [periodSouls, followupFilter, conversionFilter, zoneFilter, evangelistFilter, searchQuery]);

  // Paginated Slice
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filteredSouls.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedSouls = useMemo(() => {
    if (pageSize === 0) return filteredSouls;
    const start = (safePage - 1) * pageSize;
    return filteredSouls.slice(start, start + pageSize);
  }, [filteredSouls, pageSize, safePage]);

  // Selection helpers
  const allVisibleSelected =
    paginatedSouls.length > 0 && paginatedSouls.every((s) => selectedIds.has(s.id));
  const someVisibleSelected =
    paginatedSouls.some((s) => selectedIds.has(s.id)) && !allVisibleSelected;

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        paginatedSouls.forEach((s) => next.delete(s.id));
      } else {
        paginatedSouls.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredSouls.map((s) => s.id)));
  };

  // Inline Follow-Up Status Update
  const handleFollowupChange = async (id: string, nextStatus: string) => {
    setUpdatingId(id);
    const previous = souls;
    setSouls((prev) =>
      prev.map((item) => (item.id === id ? { ...item, followup_status: nextStatus } : item))
    );

    const { error } = await supabase
      .from('souls_won')
      .update({ followup_status: nextStatus })
      .eq('id', id);

    if (error) {
      setSouls(previous);
      window.alert(`Could not update follow-up status: ${error.message}`);
    }
    setUpdatingId(null);
  };

  // Bulk Follow-Up Status Update
  const handleBulkFollowupUpdate = async (nextStatus: string) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setBulkUpdating(true);
    const previous = souls;
    setSouls((prev) =>
      prev.map((item) => (selectedIds.has(item.id) ? { ...item, followup_status: nextStatus } : item))
    );

    const { error } = await supabase
      .from('souls_won')
      .update({ followup_status: nextStatus })
      .in('id', ids);

    if (error) {
      setSouls(previous);
      window.alert(`Could not bulk update records: ${error.message}`);
    } else {
      setActionBanner(`Updated ${ids.length} ${ids.length === 1 ? 'record' : 'records'} to "${nextStatus}".`);
      setSelectedIds(new Set());
    }
    setBulkUpdating(false);
  };

  // One-Click Promote Convert to Permanent Member (public.members)
  const handlePromoteToMember = async (soul: SoulWonRecord) => {
    const normalized = normalizeFullName(soul.soul_name);
    if (memberNamesSet.has(normalized)) {
      setActionBanner(`"${soul.soul_name}" is already registered in the Members Directory.`);
      return;
    }

    const assignedZone = VALID_MEMBER_ZONES.has(soul.evangelist_zone)
      ? soul.evangelist_zone
      : 'New Members';

    if (
      !window.confirm(
        `Promote "${soul.soul_name}" to the permanent Members Directory under "${assignedZone}"?`
      )
    ) {
      return;
    }

    setPromotingId(soul.id);
    try {
      const nameParts = soul.soul_name.trim().split(/\s+/);
      const firstName = nameParts[0] || 'Unnamed';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
      const cleanPhone =
        soul.contact_info && soul.contact_info.toUpperCase() !== 'NP'
          ? soul.contact_info.split('/')[0].trim()
          : null;

      const { error: insertError } = await supabase.from('members').insert([
        {
          first_name: firstName,
          last_name: lastName,
          phone_number: cleanPhone,
          raw_category: assignedZone,
          raw_team: null,
          member_status: 'Active',
        },
      ]);

      if (insertError) throw insertError;

      // Also mark follow-up status as Followed Up if not already
      if (soul.followup_status !== 'Followed Up') {
        await supabase
          .from('souls_won')
          .update({ followup_status: 'Followed Up' })
          .eq('id', soul.id);

        setSouls((prev) =>
          prev.map((item) =>
            item.id === soul.id ? { ...item, followup_status: 'Followed Up' } : item
          )
        );
      }

      setMemberNamesSet((prev) => new Set(prev).add(normalized));
      setActionBanner(`"${soul.soul_name}" added to Members Directory (${assignedZone})!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to promote to member.';
      window.alert(`Could not promote to member: ${msg}`);
    } finally {
      setPromotingId(null);
    }
  };

  // Delete Soul Record
  const handleDeleteSoul = async (id: string, name: string) => {
    if (!window.confirm(`Delete soul record for "${name}"?`)) return;
    setUpdatingId(id);
    const { error } = await supabase.from('souls_won').delete().eq('id', id);
    if (error) {
      window.alert(`Could not delete record: ${error.message}`);
    } else {
      setSouls((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
    setUpdatingId(null);
  };

  // Export Filtered List to CSV
  const handleExportCsv = () => {
    const headers = [
      'Date Won',
      'Soul Name',
      'Gender',
      'Conversion Status',
      'Contact Info',
      'Location',
      'Event / Service',
      'Evangelist',
      'Zone / Campus',
      'Follow-Up Status',
      'In Members Directory',
      'Notes',
    ];
    const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const rows = filteredSouls.map((s) =>
      [
        s.date_won,
        s.soul_name,
        s.gender,
        s.conversion_status,
        s.contact_info,
        s.location_event,
        s.event_name || s.service_event,
        s.evangelist_name,
        s.evangelist_zone,
        s.followup_status,
        memberNamesSet.has(normalizeFullName(s.soul_name)) ? 'Yes' : 'No',
        s.notes || '',
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Mzuzu_Souls_Won_${
      periodMode === 'SPECIFIC_MONTH' ? selectedMonthYm : periodMode.toLowerCase()
    }.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    followupFilter !== 'ALL' ||
    conversionFilter !== 'ALL' ||
    zoneFilter !== 'ALL' ||
    evangelistFilter !== 'ALL' ||
    searchQuery.trim() !== '';

  const activePeriodLabel =
    periodMode === 'ALL'
      ? 'All Time'
      : periodMode === 'THIS_MONTH'
      ? formatMonthLabel(getMonthPrefix(new Date()))
      : periodMode === 'LAST_MONTH'
      ? formatMonthLabel(getMonthPrefix(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)))
      : periodMode === 'LAST_7_DAYS'
      ? 'Last 7 Days'
      : formatMonthLabel(selectedMonthYm);

  const maxZoneCount = zoneBreakdown.length > 0 ? zoneBreakdown[0].count : 1;

  return (
    <div className="space-y-6">
      {/* Status Toast Banner */}
      {actionBanner && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {actionBanner}
          </span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner & Timeframe Controls */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#1e3a8a] text-white flex items-center justify-center shrink-0 shadow-sm">
            <HeartHandshake className="w-5 h-5 text-rfp-gold" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
              Evangelism &amp; Follow-Up Tracker • {activePeriodLabel}
            </span>
            <h2 className="text-lg md:text-xl font-bold text-gray-900">
              Soul Winning Dashboard
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Timeframe Pills */}
          <div className="inline-flex flex-wrap rounded-xl bg-gray-100 p-1 border border-gray-200">
            <button
              type="button"
              onClick={() => setPeriodMode('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                periodMode === 'ALL'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('THIS_MONTH')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                periodMode === 'THIS_MONTH'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('LAST_MONTH')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                periodMode === 'LAST_MONTH'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('LAST_7_DAYS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                periodMode === 'LAST_7_DAYS'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Last 7 Days
            </button>
          </div>

          {/* Specific Month Picker (Previous Months) */}
          <div className="relative inline-flex items-center">
            <Calendar className="w-3.5 h-3.5 text-gray-500 absolute left-3 pointer-events-none" />
            <select
              aria-label="Filter by specific month"
              value={periodMode === 'SPECIFIC_MONTH' ? selectedMonthYm : ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  setPeriodMode('ALL');
                } else {
                  setSelectedMonthYm(val);
                  setPeriodMode('SPECIFIC_MONTH');
                }
              }}
              className={`pl-8 pr-3 py-2 rounded-xl border text-xs font-semibold outline-none transition-all cursor-pointer ${
                periodMode === 'SPECIFIC_MONTH'
                  ? 'bg-blue-50 border-[#1e3a8a] text-[#1e3a8a] ring-2 ring-blue-100'
                  : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
              }`}
            >
              <option value="">Browse Month…</option>
              {availableMonths.map((m) => (
                <option key={m.ym} value={m.ym}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={fetchSouls}
            title="Refresh records"
            className="p-2.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="px-4 py-2.5 rounded-xl bg-[#1e3a8a] hover:bg-[#172e6e] text-white text-xs font-semibold shadow-sm hover:shadow-md inline-flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4 text-rfp-gold" />
            LOG A SOUL
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards with Mouse Hover & Active Filter Effects */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Souls Won */}
        <button
          type="button"
          onClick={() => setFollowupFilter('ALL')}
          className={`group text-left bg-white rounded-2xl border p-5 shadow-sm flex items-center justify-between transition-all duration-200 ease-out cursor-pointer hover:-translate-y-1 hover:shadow-lg ${
            followupFilter === 'ALL'
              ? 'border-[#1e3a8a]/40 ring-2 ring-blue-100/80'
              : 'border-gray-200 hover:border-[#1e3a8a]/50 hover:bg-blue-50/25'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 group-hover:text-[#1e3a8a] transition-colors">
              Total Souls Won
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{kpis.total}</p>
            <p className="text-[11px] text-gray-500 mt-1">
              {kpis.newConverts} New Converts • {kpis.encouraged} Encouraged
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#1e3a8a] transition-all duration-200 group-hover:scale-110 group-hover:bg-[#1e3a8a] group-hover:text-white group-hover:border-[#1e3a8a]">
            <HeartHandshake className="w-5 h-5" />
          </div>
        </button>

        {/* Card 2: Not Followed Up */}
        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) =>
              prev === 'Not Followed Up' ? 'ALL' : 'Not Followed Up'
            )
          }
          className={`group text-left bg-white rounded-2xl border p-5 shadow-sm flex items-center justify-between transition-all duration-200 ease-out cursor-pointer hover:-translate-y-1 hover:shadow-lg ${
            followupFilter === 'Not Followed Up'
              ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/25'
              : 'border-gray-200 hover:border-rose-400 hover:bg-rose-50/25'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 group-hover:text-rose-700 transition-colors">
              Not Followed Up
            </p>
            <p className="text-3xl font-bold text-rose-600 mt-1">{kpis.notFollowedUp}</p>
            <p className="text-[11px] text-gray-500 mt-1 group-hover:text-rose-700 transition-colors">
              {followupFilter === 'Not Followed Up' ? 'Showing pending (click to clear)' : 'Click to filter pending'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 transition-all duration-200 group-hover:scale-110 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600">
            <Clock className="w-5 h-5" />
          </div>
        </button>

        {/* Card 3: Being Followed Up */}
        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) =>
              prev === 'Being Followed Up' ? 'ALL' : 'Being Followed Up'
            )
          }
          className={`group text-left bg-white rounded-2xl border p-5 shadow-sm flex items-center justify-between transition-all duration-200 ease-out cursor-pointer hover:-translate-y-1 hover:shadow-lg ${
            followupFilter === 'Being Followed Up'
              ? 'border-amber-500 ring-2 ring-amber-200 bg-amber-50/25'
              : 'border-gray-200 hover:border-amber-400 hover:bg-amber-50/25'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 group-hover:text-amber-700 transition-colors">
              Being Followed Up
            </p>
            <p className="text-3xl font-bold text-amber-600 mt-1">{kpis.beingFollowedUp}</p>
            <p className="text-[11px] text-gray-500 mt-1 group-hover:text-amber-700 transition-colors">
              {followupFilter === 'Being Followed Up' ? 'Showing active (click to clear)' : 'Active visitation & calls'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 transition-all duration-200 group-hover:scale-110 group-hover:bg-amber-500 group-hover:text-white group-hover:border-amber-500">
            <UserCheck className="w-5 h-5" />
          </div>
        </button>

        {/* Card 4: Followed Up */}
        <button
          type="button"
          onClick={() =>
            setFollowupFilter((prev) => (prev === 'Followed Up' ? 'ALL' : 'Followed Up'))
          }
          className={`group text-left bg-white rounded-2xl border p-5 shadow-sm flex items-center justify-between transition-all duration-200 ease-out cursor-pointer hover:-translate-y-1 hover:shadow-lg ${
            followupFilter === 'Followed Up'
              ? 'border-emerald-500 ring-2 ring-emerald-200 bg-emerald-50/25'
              : 'border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/25'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 group-hover:text-emerald-800 transition-colors">
              Followed Up
            </p>
            <p className="text-3xl font-bold text-emerald-700 mt-1">
              {kpis.followedUp}{' '}
              <span className="text-sm font-semibold text-gray-400">
                ({kpis.completionPct}%)
              </span>
            </p>
            <p className="text-[11px] text-gray-500 mt-1 group-hover:text-emerald-800 transition-colors">
              {followupFilter === 'Followed Up' ? 'Showing completed (click to clear)' : 'Completed follow-up'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 transition-all duration-200 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* 2-Column Summary: Top Soul Winners & Zone Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Top Soul Winners */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1e3a8a]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                Top Soul Winners ({topEvangelists.length})
              </h3>
            </div>
            {evangelistFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setEvangelistFilter('ALL')}
                className="text-[11px] font-semibold text-[#1e3a8a] hover:underline"
              >
                Show All
              </button>
            )}
          </div>

          <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
            {topEvangelists.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-8">
                No soul winners recorded for {activePeriodLabel}.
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
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 border-[#1e3a8a] ring-1 ring-blue-200'
                        : 'bg-gray-50/70 border-gray-200/80 hover:bg-white hover:border-[#1e3a8a]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-rfp-gold text-rfp-gold-ink'
                            : idx === 1
                            ? 'bg-gray-300 text-gray-900'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <p className="text-xs font-bold text-gray-900 truncate">{ev.name}</p>
                        <p className="text-[11px] text-gray-500">{ev.zone}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 ml-3">
                      <span className="text-sm font-bold text-[#1e3a8a] block">
                        {ev.count} {ev.count === 1 ? 'Soul' : 'Souls'}
                      </span>
                      <span className="text-[10px] text-gray-500">
                        {ev.followedUp}/{ev.count} followed up
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Souls by Zone & Campus with Follow-Up Completion Rates */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#1e3a8a]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                Souls by Zone &amp; Campus ({zoneBreakdown.length})
              </h3>
            </div>
            {zoneFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setZoneFilter('ALL')}
                className="text-[11px] font-semibold text-[#1e3a8a] hover:underline"
              >
                Show All
              </button>
            )}
          </div>

          <div className="p-4 space-y-2.5 max-h-72 overflow-y-auto">
            {zoneBreakdown.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-8">
                No zone data recorded for {activePeriodLabel}.
              </p>
            ) : (
              zoneBreakdown.map((item) => {
                const widthPct = Math.max(8, Math.round((item.count / maxZoneCount) * 100));
                const isSelected = zoneFilter === item.zone;
                const rateBadgeClass =
                  item.completionPct >= 70
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : item.completionPct >= 30
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';

                return (
                  <button
                    key={item.zone}
                    type="button"
                    onClick={() =>
                      setZoneFilter((prev) => (prev === item.zone ? 'ALL' : item.zone))
                    }
                    className={`w-full text-left p-2.5 rounded-xl border transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 border-[#1e3a8a] ring-1 ring-blue-200'
                        : 'bg-gray-50/70 border-gray-200/80 hover:bg-white hover:border-[#1e3a8a]/40'
                    }`}
                  >
                    <div className="flex justify-between items-center gap-2 text-xs mb-1.5">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span className="font-bold text-gray-900">{item.zone}</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${rateBadgeClass}`}
                          title={`${item.followedUp} of ${item.count} followed up`}
                        >
                          {item.completionPct}% followed up ({item.followedUp}/{item.count})
                        </span>
                      </div>
                      <span className="font-bold text-[#1e3a8a] shrink-0">
                        {item.count} {item.count === 1 ? 'Soul' : 'Souls'}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1e3a8a] rounded-full transition-all duration-300"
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

      {/* Logged Souls Roster Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
              Logged Souls Records ({filteredSouls.length})
            </h3>

            {followupFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-[#1e3a8a] text-[11px] font-semibold">
                Status: {followupFilter}
                <button type="button" onClick={() => setFollowupFilter('ALL')} aria-label="Remove status filter">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {zoneFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-[#1e3a8a] text-[11px] font-semibold">
                Zone: {zoneFilter}
                <button type="button" onClick={() => setZoneFilter('ALL')} aria-label="Remove zone filter">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {evangelistFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-[#1e3a8a] text-[11px] font-semibold">
                Evangelist: {evangelistFilter}
                <button type="button" onClick={() => setEvangelistFilter('ALL')} aria-label="Remove evangelist filter">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setFollowupFilter('ALL');
                  setConversionFilter('ALL');
                  setZoneFilter('ALL');
                  setEvangelistFilter('ALL');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-[11px] font-semibold text-gray-700"
              >
                <X className="w-3 h-3" />
                Reset All
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by conversion type"
              value={conversionFilter}
              onChange={(e) => setConversionFilter(e.target.value)}
              className="px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
            >
              <option value="ALL">All Types</option>
              <option value="NC">New Converts (NC)</option>
              <option value="Encouraged">Encouraged</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search soul, evangelist, area..."
                className="pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-900 w-60 sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSouls.length === 0}
              className="px-3 py-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Download filtered follow-up roster as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Bulk Follow-Up Action Bar (Appears when 1+ rows are checked) */}
        {selectedIds.size > 0 && (
          <div className="px-4 py-3 bg-blue-50/90 border-b border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <span className="font-bold text-[#1e3a8a]">
                {selectedIds.size} {selectedIds.size === 1 ? 'soul' : 'souls'} selected
              </span>
              {selectedIds.size < filteredSouls.length && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="text-[11px] font-semibold text-[#1e3a8a] underline hover:text-[#172e6e]"
                >
                  Select all {filteredSouls.length} matching records
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-gray-600 mr-1">
                Set status:
              </span>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => handleBulkFollowupUpdate('Not Followed Up')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold transition-colors disabled:opacity-50"
              >
                Not Followed Up
              </button>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => handleBulkFollowupUpdate('Being Followed Up')}
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold transition-colors disabled:opacity-50"
              >
                Being Followed Up
              </button>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => handleBulkFollowupUpdate('Followed Up')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors disabled:opacity-50"
              >
                Mark Followed Up
              </button>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => setSelectedIds(new Set())}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-[11px] font-semibold transition-colors"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto max-h-[65vh]">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="sticky top-0 z-20 shadow-xs">
              <tr className="bg-[#1e3a8a] text-white uppercase tracking-wider text-[11px]">
                <th className="py-3.5 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someVisibleSelected;
                    }}
                    onChange={toggleSelectVisible}
                    className="w-4 h-4 rounded border-white/40 accent-rfp-gold cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-3 font-semibold">Date Won</th>
                <th className="py-3.5 px-4 font-semibold">Soul Details</th>
                <th className="py-3.5 px-4 font-semibold">Contact</th>
                <th className="py-3.5 px-4 font-semibold">Location &amp; Event</th>
                <th className="py-3.5 px-4 font-semibold">Evangelist &amp; Zone</th>
                <th className="py-3.5 px-4 font-semibold">Follow-Up Status</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400 font-semibold">
                    Loading soul winning records...
                  </td>
                </tr>
              ) : paginatedSouls.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400 font-semibold">
                    No soul winning records match your filters.
                  </td>
                </tr>
              ) : (
                paginatedSouls.map((s) => {
                  const phone = parseMalawiPhone(s.contact_info);
                  const isRowBusy = updatingId === s.id || promotingId === s.id;
                  const isSelected = selectedIds.has(s.id);
                  const isInDirectory = memberNamesSet.has(normalizeFullName(s.soul_name));

                  return (
                    <tr
                      key={s.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-gray-50/90'
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Select ${s.soul_name}`}
                          checked={isSelected}
                          onChange={() => toggleSelectRow(s.id)}
                          className="w-4 h-4 rounded border-gray-300 accent-[#1e3a8a] cursor-pointer mt-0.5"
                        />
                      </td>

                      <td className="py-3.5 px-3 align-top font-mono font-semibold text-gray-700 whitespace-nowrap">
                        {s.date_won || '—'}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-gray-900">{s.soul_name}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {s.gender}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              s.conversion_status.toLowerCase() === 'encouraged'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {s.conversion_status}
                          </span>
                          {isInDirectory && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#1e3a8a] border border-blue-200"
                              title="Already registered in Members Directory"
                            >
                              <UserCheck className="w-2.5 h-2.5" />
                              Member
                            </span>
                          )}
                        </div>
                        {s.age_group && (
                          <p className="text-[11px] text-gray-500 mt-0.5">{s.age_group}</p>
                        )}
                        {s.notes && (
                          <p className="text-[11px] text-gray-500 italic mt-0.5">{s.notes}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        {phone ? (
                          <div className="space-y-1.5">
                            <span className="font-mono font-semibold text-gray-800 block">
                              {s.contact_info}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`tel:${phone.tel}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-semibold transition-colors"
                              >
                                <Phone className="w-3 h-3" />
                                Call
                              </a>
                              <a
                                href={`https://wa.me/${phone.wa}?text=${encodeURIComponent(
                                  `Shalom ${s.soul_name}! Greetings from Raised For a Purpose (RFP) Ministries Mzuzu Branch.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold transition-colors"
                              >
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 text-[11px] font-semibold">
                            No phone
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-gray-800">
                          {s.location_event || '—'}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          {s.event_name || s.service_event}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-gray-900">{s.evangelist_name}</p>
                        <p className="text-[11px] font-semibold text-[#1e3a8a] mt-0.5">
                          {s.evangelist_zone}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <select
                          aria-label={`Follow-up status for ${s.soul_name}`}
                          disabled={isRowBusy}
                          value={s.followup_status}
                          onChange={(e) => handleFollowupChange(s.id, e.target.value)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer outline-none transition-colors disabled:opacity-50 ${
                            s.followup_status === 'Not Followed Up'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/70'
                              : s.followup_status === 'Followed Up'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'
                          }`}
                        >
                          {FOLLOWUP_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isInDirectory ? (
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handlePromoteToMember(s)}
                              title="Add convert to permanent Members Directory"
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                s.followup_status === 'Followed Up'
                                  ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                  : 'border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-[#1e3a8a]'
                              }`}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {promotingId === s.id ? 'Adding…' : 'Promote'}
                            </button>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-700 text-[11px] font-semibold"
                              title="Registered in Members Directory"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              In Directory
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => setEditingSoul(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[11px] font-semibold transition-colors disabled:opacity-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => handleDeleteSoul(s.id, s.soul_name)}
                            aria-label={`Delete ${s.soul_name}`}
                            className="p-1.5 rounded-lg bg-gray-900 hover:bg-rose-600 text-white transition-colors disabled:opacity-50"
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

        {/* Pagination Footer */}
        {filteredSouls.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-600">
            <div className="flex items-center gap-2">
              <span>
                Showing{' '}
                <strong className="text-gray-900">
                  {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}
                </strong>
                –
                <strong className="text-gray-900">
                  {pageSize === 0
                    ? filteredSouls.length
                    : Math.min(safePage * pageSize, filteredSouls.length)}
                </strong>{' '}
                of <strong className="text-gray-900">{filteredSouls.length}</strong> records
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="ml-2 px-2 py-1 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={0}>Show All</option>
              </select>
            </div>

            {pageSize !== 0 && totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 inline-flex items-center gap-1 font-semibold"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="px-2 font-semibold text-gray-800">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 inline-flex items-center gap-1 font-semibold"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Soul Modal */}
      {editingSoul && (
        <SoulsWonModal
          isOpen={true}
          editingSoul={editingSoul}
          onClose={() => setEditingSoul(null)}
          onSuccess={() => {
            setEditingSoul(null);
            fetchSouls();
          }}
        />
      )}
    </div>
  );
}