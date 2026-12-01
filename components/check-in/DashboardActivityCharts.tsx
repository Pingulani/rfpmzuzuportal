'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CalendarDays, Download, LoaderCircle, Search, UsersRound } from 'lucide-react';
import {
  getAttendanceRankings,
  saveMemberContactedAt,
  saveMemberFollowUpDate,
  type MemberAttendanceRanking,
  type MemberFollowUpStatus,
  type TeamAttendanceRanking,
} from '../../services/attendanceAnalyticsService';

export default function DashboardActivityCharts() {
  const [members, setMembers] = useState<MemberAttendanceRanking[]>([]);
  const [zeroCheckInMembers, setZeroCheckInMembers] = useState<MemberAttendanceRanking[]>([]);
  const [followUpStatuses, setFollowUpStatuses] = useState<Record<string, MemberFollowUpStatus>>({});
  const [teams, setTeams] = useState<TeamAttendanceRanking[]>([]);
  const [memberView, setMemberView] = useState<'most-active' | 'zero-check-ins'>('most-active');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState('all');
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadRankings = async () => {
      try {
        const rankings = await getAttendanceRankings();
        if (cancelled) return;
        setMembers(rankings.members);
        setZeroCheckInMembers(rankings.zeroCheckInMembers);
        setFollowUpStatuses(rankings.followUpStatuses);
        setTeams(rankings.teams);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load attendance rankings.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadRankings();
    return () => {
      cancelled = true;
    };
  }, []);

  const topTeams = teams.slice(0, 6);
  const maxTeamCheckIns = topTeams[0]?.checkIns || 1;
  const maxMemberCheckIns = members[0]?.checkIns || 1;
  const zones = Array.from(new Set(zeroCheckInMembers.map(member => member.zone.trim() || 'Unassigned')))
    .sort((a, b) => a.localeCompare(b));
  const assignedTeams = Array.from(new Set(zeroCheckInMembers.flatMap(member => member.teams)))
    .sort((a, b) => a.localeCompare(b));
  const query = searchQuery.trim().toLowerCase();
  const filteredZeroCheckInMembers = zeroCheckInMembers.filter(member => {
    const zone = member.zone.trim() || 'Unassigned';
    const matchesSearch = !query
      || member.name.toLowerCase().includes(query)
      || zone.toLowerCase().includes(query)
      || member.teams.some(team => team.toLowerCase().includes(query));
    const matchesZone = selectedZone === 'all' || zone === selectedZone;
    const matchesTeam = selectedTeam === 'all' || member.teams.includes(selectedTeam);
    return matchesSearch && matchesZone && matchesTeam;
  });
  const displayedMembers = memberView === 'most-active' ? members : filteredZeroCheckInMembers;

  const downloadFollowUpList = () => {
    const rows = [
      ['Name', 'Zone', 'Teams', 'Check-ins', 'Contacted at', 'Follow-up date'],
      ...filteredZeroCheckInMembers.map(member => {
        const status = followUpStatuses[member.memberId];
        return [
          member.name,
          member.zone || 'Unassigned',
          member.teams.join(', ') || 'Unassigned',
          String(member.checkIns),
          status?.contactedAt || '',
          status?.followUpDate || '',
        ];
      }),
    ];
    const csv = `\uFEFF${rows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `zero-check-in-follow-up-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleContacted = async (memberId: string) => {
    const currentStatus = followUpStatuses[memberId];
    const contactedAt = currentStatus?.contactedAt ? null : new Date().toISOString();
    setSavingMemberId(memberId);
    setFollowUpError(null);
    try {
      await saveMemberContactedAt(memberId, contactedAt);
      setFollowUpStatuses(current => ({
        ...current,
        [memberId]: {
          contactedAt,
          followUpDate: current[memberId]?.followUpDate || null,
        },
      }));
    } catch (error) {
      setFollowUpError(error instanceof Error ? error.message : 'Unable to save contact status.');
    } finally {
      setSavingMemberId(null);
    }
  };

  const updateFollowUpDate = async (memberId: string, followUpDate: string | null) => {
    setSavingMemberId(memberId);
    setFollowUpError(null);
    try {
      await saveMemberFollowUpDate(memberId, followUpDate);
      setFollowUpStatuses(current => ({
        ...current,
        [memberId]: {
          contactedAt: current[memberId]?.contactedAt || null,
          followUpDate,
        },
      }));
    } catch (error) {
      setFollowUpError(error instanceof Error ? error.message : 'Unable to save follow-up date.');
    } finally {
      setSavingMemberId(null);
    }
  };

  return (
    <section className="grid gap-5 xl:grid-cols-2" aria-label="Attendance activity rankings">
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#3D0908]">Team performance</p>
            <h2 className="mt-1 text-base font-black text-black md:text-lg">Most attended teams</h2>
            <p className="mt-1 text-xs text-slate-500">Lifetime check-ins credited to active members’ assigned teams.</p>
          </div>
          <div className="rounded-lg bg-[#3D0908]/5 p-2 text-[#3D0908]"><UsersRound className="h-5 w-5" /></div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading attendance…</div>
        ) : errorMessage ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-[#3D0908]/5 p-3 text-xs font-medium text-[#3D0908]"><AlertCircle className="h-4 w-4 shrink-0" />{errorMessage}</p>
        ) : topTeams.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No team attendance records yet.</p>
        ) : (
          <div className="space-y-4">
            {topTeams.map((team, index) => (
              <div key={team.name} className="grid grid-cols-[minmax(5rem,8rem)_1fr_2.5rem] items-center gap-3 sm:grid-cols-[minmax(8rem,12rem)_1fr_3rem]">
                <span className="truncate text-xs font-semibold text-slate-700" title={team.name}>
                  {index === 0 && <span className="mr-1 text-rfp-gold-ink" aria-label="Top team">★</span>}{team.name}
                </span>
                <div
                  className="h-3 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-label={`${team.name}: ${team.checkIns} check-ins`}
                  aria-valuemin={0}
                  aria-valuemax={maxTeamCheckIns}
                  aria-valuenow={team.checkIns}
                >
                  <div className="h-full rounded-full bg-[#3D0908]" style={{ width: `${(team.checkIns / maxTeamCheckIns) * 100}%` }} />
                </div>
                <span className="text-right text-xs font-black text-black">{team.checkIns}</span>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-slate-500">Ranked by total check-ins · {teams.length} teams with attendance</p>
          </div>
        )}
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#3D0908]">Member recognition</p>
            <h2 className="mt-1 text-base font-black text-black md:text-lg">
              {memberView === 'most-active' ? 'Top 100 most active members' : 'Members with 0 check-ins'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {memberView === 'most-active'
                ? 'Active members ranked by total lifetime check-ins.'
                : 'Active members with no recorded lifetime check-ins.'}
            </p>
          </div>
          <div className="flex shrink-0 rounded-lg border border-slate-200 p-1" aria-label="Member attendance view">
            <button
              type="button"
              aria-pressed={memberView === 'most-active'}
              onClick={() => setMemberView('most-active')}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                memberView === 'most-active' ? 'bg-[#3D0908] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Most active
            </button>
            <button
              type="button"
              aria-pressed={memberView === 'zero-check-ins'}
              onClick={() => setMemberView('zero-check-ins')}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                memberView === 'zero-check-ins' ? 'bg-[#3D0908] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              0 check-ins ({zeroCheckInMembers.length})
            </button>
          </div>
        </div>

        {memberView === 'zero-check-ins' && !loading && !errorMessage && (
          <div className="mb-4 space-y-3">
            <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <label className="relative block">
                <span className="sr-only">Search zero-check-in members</span>
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search name, zone, or team"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-[#3D0908]"
                />
              </label>
              <label>
                <span className="sr-only">Filter by zone</span>
                <select
                  value={selectedZone}
                  onChange={event => setSelectedZone(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
                >
                  <option value="all">All zones</option>
                  {zones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
                </select>
              </label>
              <label>
                <span className="sr-only">Filter by team</span>
                <select
                  value={selectedTeam}
                  onChange={event => setSelectedTeam(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
                >
                  <option value="all">All teams</option>
                  {assignedTeams.map(team => <option key={team} value={team}>{team}</option>)}
                </select>
              </label>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-500">
                Showing {filteredZeroCheckInMembers.length} of {zeroCheckInMembers.length} active members with no check-ins.
              </p>
              <button
                type="button"
                onClick={downloadFollowUpList}
                disabled={filteredZeroCheckInMembers.length === 0}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#3D0908]/20 px-3 py-2 text-xs font-bold text-[#3D0908] transition hover:bg-[#3D0908]/5 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                <Download className="h-4 w-4" />
                Export CSV ({filteredZeroCheckInMembers.length})
              </button>
            </div>
            {followUpError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{followUpError}</p>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading attendance…</div>
        ) : errorMessage ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-[#3D0908]/5 p-3 text-xs font-medium text-[#3D0908]"><AlertCircle className="h-4 w-4 shrink-0" />{errorMessage}</p>
        ) : displayedMembers.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            {memberView === 'most-active'
              ? 'No active member attendance records yet.'
              : zeroCheckInMembers.length === 0
                ? 'All active members have at least one check-in.'
                : 'No members match the selected search and filters.'}
          </p>
        ) : (
          <ol className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {displayedMembers.map((member, index) => (
              memberView === 'zero-check-ins' ? (
                <li key={member.memberId} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-black" title={member.name}>{member.name}</p>
                    <p className="mt-1 truncate text-[10px] text-slate-500">
                      {(member.zone || 'Unassigned')}{' · '}{member.teams.join(', ') || 'No team assigned'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleContacted(member.memberId)}
                      disabled={savingMemberId !== null}
                      className={`rounded-lg px-3 py-2 text-[11px] font-bold transition disabled:cursor-wait disabled:opacity-60 ${
                        followUpStatuses[member.memberId]?.contactedAt
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'bg-[#3D0908] text-white hover:bg-[#54110f]'
                      }`}
                    >
                      {savingMemberId === member.memberId
                        ? 'Saving…'
                        : followUpStatuses[member.memberId]?.contactedAt ? 'Contacted · Undo' : 'Mark contacted'}
                    </button>
                    {followUpStatuses[member.memberId]?.contactedAt && (
                      <span className="text-[10px] text-slate-500">
                        {new Date(followUpStatuses[member.memberId].contactedAt!).toLocaleDateString()}
                      </span>
                    )}
                    <label className="relative">
                      <span className="sr-only">Follow-up date for {member.name}</span>
                      <CalendarDays className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="date"
                        value={followUpStatuses[member.memberId]?.followUpDate || ''}
                        onChange={event => void updateFollowUpDate(member.memberId, event.target.value || null)}
                        disabled={savingMemberId !== null}
                        className="rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-2 text-[11px] text-slate-700 disabled:opacity-60"
                      />
                    </label>
                  </div>
                </li>
              ) : (
                <li key={member.memberId} className="grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(3rem,8rem)_2rem] items-center gap-2 py-2.5">
                  <span className={`text-xs font-black ${index === 0 ? 'text-rfp-gold-ink' : index < 3 ? 'text-[#3D0908]' : 'text-slate-400'}`}>{String(index + 1).padStart(2, '0')}</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-black" title={member.name}>{member.name}</p>
                    <p className="truncate text-[10px] text-slate-500" title={member.teams.join(', ') || 'No team assigned'}>{member.teams.join(', ') || 'No team assigned'}</p>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#3D0908]" style={{ width: `${(member.checkIns / maxMemberCheckIns) * 100}%` }} />
                  </div>
                  <span className="text-right text-xs font-black text-black">{member.checkIns}</span>
                </li>
              )
            ))}
          </ol>
        )}
      </article>
    </section>
  );
}
