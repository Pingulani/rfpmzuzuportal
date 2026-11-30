import { supabase } from '../utils/supabase';

export interface MemberAttendanceRanking {
  memberId: string;
  name: string;
  zone: string;
  teams: string[];
  checkIns: number;
}

export interface MemberFollowUpStatus {
  contactedAt: string | null;
  followUpDate: string | null;
}

export interface TeamAttendanceRanking {
  name: string;
  checkIns: number;
  activeMembers: number;
}

interface ActiveMemberRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  raw_team: string | null;
  raw_category: string | null;
  member_status: string | null;
}

interface AttendanceRow {
  member_id: string;
  members: {
    first_name: string | null;
    last_name: string | null;
    raw_team: string | null;
    raw_category: string | null;
    member_status: string | null;
  } | {
    first_name: string | null;
    last_name: string | null;
    raw_team: string | null;
    raw_category: string | null;
    member_status: string | null;
  }[] | null;
}

interface MemberFollowUpRow {
  member_id: string;
  contacted_at: string | null;
  follow_up_date: string | null;
}

const PAGE_SIZE = 1000;

export async function getAttendanceRankings(): Promise<{
  members: MemberAttendanceRanking[];
  zeroCheckInMembers: MemberAttendanceRanking[];
  followUpStatuses: Record<string, MemberFollowUpStatus>;
  teams: TeamAttendanceRanking[];
  memberCheckIns: Record<string, number>;
}> {
  const memberCheckIns = new Map<string, MemberAttendanceRanking>();
  const teamCheckIns = new Map<string, { name: string; checkIns: number; members: Set<string> }>();
  const activeMembers: ActiveMemberRow[] = [];
  let page = 0;

  while (true) {
    const { data, error } = await supabase
      .from('members')
      .select('id, first_name, last_name, raw_team, raw_category, member_status')
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (error) throw error;

    const rows = (data || []) as ActiveMemberRow[];
    activeMembers.push(...rows.filter(
      member => String(member.member_status || 'Active').trim().toLowerCase() === 'active'
    ));

    if (rows.length < PAGE_SIZE) break;
    page += 1;
  }

  page = 0;
  while (true) {
    const { data, error } = await supabase
      .from('attendance')
      .select('member_id, members(first_name, last_name, raw_team, raw_category, member_status)')
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (error) throw error;

    const rows = (data || []) as unknown as AttendanceRow[];
    rows.forEach(row => {
      const member = Array.isArray(row.members) ? row.members[0] : row.members;
      if (!member || String(member.member_status || 'Active').trim().toLowerCase() !== 'active') return;

      const name = `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Unnamed Member';
      const teams = Array.from(new Set(
        String(member.raw_team || '')
          .split(',')
          .map(team => team.trim())
          .filter(team => team && !['n/a', 'none', 'unknown', 'not in a team'].includes(team.toLowerCase()))
      ));

      const ranking = memberCheckIns.get(row.member_id) || {
        memberId: row.member_id,
        name,
        zone: member.raw_category || '',
        teams,
        checkIns: 0,
      };
      ranking.checkIns += 1;
      memberCheckIns.set(row.member_id, ranking);

      teams.forEach(team => {
        const key = team.toLowerCase();
        const current = teamCheckIns.get(key) || { name: team, checkIns: 0, members: new Set<string>() };
        current.checkIns += 1;
        current.members.add(row.member_id);
        teamCheckIns.set(key, current);
      });
    });

    if (rows.length < PAGE_SIZE) break;
    page += 1;
  }

  const memberCheckInCounts: Record<string, number> = {};
  memberCheckIns.forEach((ranking, memberId) => {
    memberCheckInCounts[memberId] = ranking.checkIns;
  });

  const zeroCheckInMembers = activeMembers
    .filter(member => !memberCheckIns.has(member.id))
    .map(member => ({
      memberId: member.id,
      name: `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Unnamed Member',
      zone: member.raw_category || '',
      teams: Array.from(new Set(
        String(member.raw_team || '')
          .split(',')
          .map(team => team.trim())
          .filter(team => team && !['n/a', 'none', 'unknown', 'not in a team'].includes(team.toLowerCase()))
      )),
      checkIns: 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const followUpStatuses: Record<string, MemberFollowUpStatus> = {};
  page = 0;
  while (true) {
    const { data, error } = await supabase
      .from('member_follow_ups')
      .select('member_id, contacted_at, follow_up_date')
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (error) throw error;

    const rows = (data || []) as MemberFollowUpRow[];
    rows.forEach(row => {
      followUpStatuses[row.member_id] = {
        contactedAt: row.contacted_at,
        followUpDate: row.follow_up_date,
      };
    });

    if (rows.length < PAGE_SIZE) break;
    page += 1;
  }

  return {
    members: Array.from(memberCheckIns.values())
      .sort((a, b) => b.checkIns - a.checkIns || a.name.localeCompare(b.name))
      .slice(0, 100),
    zeroCheckInMembers,
    followUpStatuses,
    teams: Array.from(teamCheckIns.values())
      .map(({ name, checkIns, members }) => ({ name, checkIns, activeMembers: members.size }))
      .sort((a, b) => b.checkIns - a.checkIns || a.name.localeCompare(b.name)),
    memberCheckIns: memberCheckInCounts,
  };
}

export async function saveMemberContactedAt(memberId: string, contactedAt: string | null) {
  const { error } = await supabase
    .from('member_follow_ups')
    .upsert({ member_id: memberId, contacted_at: contactedAt }, { onConflict: 'member_id' });

  if (error) throw error;
}

export async function saveMemberFollowUpDate(memberId: string, followUpDate: string | null) {
  const { error } = await supabase
    .from('member_follow_ups')
    .upsert({ member_id: memberId, follow_up_date: followUpDate }, { onConflict: 'member_id' });

  if (error) throw error;
}
