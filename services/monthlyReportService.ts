import { supabase } from '../utils/supabase';

export async function getMonthlyZoneReport(year: number, month: number, serviceType?: string) {
  const lastDay = new Date(year, month, 0).getDate();
  const formattedStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const formattedEnd = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

  // 1. Fetch active services for the selected month and type
  let query = supabase
    .from('services')
    .select('id, service_date, service_type, week_number, manual_headcount, manual_souls, souls_won')
    .gte('service_date', formattedStart)
    .lte('service_date', formattedEnd);

  if (serviceType) {
    query = query.eq('service_type', serviceType);
  }

  const { data: services, error: servError } = await query;

  if (servError || !services) {
    console.error('Error fetching services for month:', servError);
    return {
      services: [],
      attendanceRecords: [],
      soulsWonRecords: [],
      standardZones: [],
      allMembers: [],
    };
  }

  // 2. Fetch ALL members using a pagination loop to bypass the 1,000-row limit
  let allMembers: Record<string, unknown>[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('members')
      .select('id, first_name, last_name, phone_number, raw_team, raw_category, member_status')
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error('Error fetching all members batch:', error.message);
      break;
    }
    if (!data || data.length === 0) break;

    allMembers = [...allMembers, ...data];
    if (data.length < pageSize) break;
    page++;
  }

  const serviceIds = services.map((s) => s.id);

  if (serviceIds.length === 0) {
    return {
      services: [],
      attendanceRecords: [],
      soulsWonRecords: [],
      standardZones: [],
      allMembers,
    };
  }

  // 3. Fetch attendance records and linked souls_won records in parallel
  const [attRes, soulsRes] = await Promise.all([
    supabase
      .from('attendance')
      .select('service_id, member_id')
      .in('service_id', serviceIds),
    supabase
      .from('souls_won')
      .select('id, service_id, date_won, evangelist_zone')
      .in('service_id', serviceIds),
  ]);

  if (attRes.error || !attRes.data) {
    console.error('Error fetching attendance report data:', attRes.error);
    return {
      services,
      attendanceRecords: [],
      soulsWonRecords: soulsRes.data || [],
      standardZones: [],
      allMembers,
    };
  }

  const memberMap = new Map(allMembers.map((m) => [m.id, m]));
  const attendanceRecords = attRes.data.map((att) => ({
    service_id: att.service_id,
    member_id: att.member_id,
    members: memberMap.get(att.member_id) || null,
  }));

  return {
    services,
    attendanceRecords,
    soulsWonRecords: soulsRes.data || [],
    standardZones: [],
    allMembers,
  };
}