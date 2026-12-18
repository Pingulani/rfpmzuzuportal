'use client';

import { useState, useEffect, Fragment } from 'react';
import { supabase } from '../../utils/supabase';
import { getValidServiceDates } from '../../utils/serviceDates';
import { getMonthlyZoneReport } from '../../services/monthlyReportService';
import { Calendar, CalendarPlus, Users, Download, AlertCircle, Eye, X } from 'lucide-react';
import html2canvas from 'html2canvas-pro';

const MONTHS = [
  "January", "February", "March", "April", "May", "June", 
  "July", "August", "September", "October", "November", "December"
];
const FIRST_REPORT_YEAR = 2024;
const YEARS = Array.from(
  { length: Math.max(1, new Date().getFullYear() + 4 - FIRST_REPORT_YEAR + 1) },
  (_, index) => FIRST_REPORT_YEAR + index
);

interface ZoneService {
  id: string;
  week_number: number | string | null;
  service_date: string;
  manual_headcount: number | null;
  souls_won: number | null;
}

interface ZoneAttendanceMember {
  first_name?: unknown;
  last_name?: unknown;
  raw_category?: unknown;
  phone_number?: unknown;
  [key: string]: unknown;
}

interface ZoneAttendanceRecord {
  service_id: string;
  member_id: string;
  members: ZoneAttendanceMember | ZoneAttendanceMember[] | null;
}

interface ZoneSoulWonRecord {
  id: string;
  service_id: string | null;
  date_won?: string | null;
  evangelist_zone?: string | null;
}

interface ZoneReport {
  services: ZoneService[];
  attendanceRecords: ZoneAttendanceRecord[];
  soulsWonRecords?: ZoneSoulWonRecord[];
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message);
  return String(error);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

const ZONE_GROUPS = [
  { groupName: "ZONES", items: ["Zone 1", "Zone 2", "Zone 3", "Zone 4"] },
  { groupName: "CAMPUSES", items: ["MCA", "Mzuzu Technical", "MIT", "MZUNI", "UNILIA", "MIJ"] },
  { groupName: "OTHER", items: ["Other Branches", "Special Services", "Unknown Zone or Not in a Zone"] }
];

// Helper Component: Binds explicitly to 'value' so html2canvas successfully exports the typed numbers
const EditableNumberField = ({ initialValue, onSave, disabled, className }: { initialValue: number, onSave: (val: number) => void, disabled?: boolean, className: string }) => {
  const [val, setVal] = useState<number | string>(initialValue);
  
  useEffect(() => { setVal(initialValue); }, [initialValue]);

  return (
    <input 
      type="number"
      disabled={disabled}
      value={val}
      onChange={(e) => setVal(e.target.value === '' ? '' : parseInt(e.target.value))}
      onBlur={(e) => {
        const finalVal = parseInt(e.target.value) || 0;
        setVal(finalVal);
        if (finalVal !== initialValue) onSave(finalVal);
      }}
      className={className}
      placeholder="0"
    />
  );
};

export default function ZonesMatrixDashboard() {
  const [activeServiceType, setActiveServiceType] = useState<'Sunday Service' | 'Midweek Service'>('Sunday Service');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  
  const [reportData, setReportData] = useState<ZoneReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [visionTarget, setVisionTarget] = useState<number>(350);
  const [savingServiceId, setSavingServiceId] = useState<string | null>(null);
  const [schedulingServices, setSchedulingServices] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState<string | null>(null);
  const [selectedZoneAttendance, setSelectedZoneAttendance] = useState<{ zone: string; week: number } | null>(null);

  const theme = activeServiceType === 'Sunday Service' 
    ? {
      bgPrimary: 'bg-[#3D0908]',
      bgSecondary: 'bg-black',
      borderPrimary: 'border-[#3D0908]',
      borderSecondary: 'border-black',
      textMuted: 'text-white/70',
      textAccent: 'text-white',
      textHighlight: 'text-white',
      textData: 'text-[#3D0908]',
      badge: 'bg-white',
      ring: 'focus:border-[#3D0908]',
      hover: 'hover:bg-black'
      }
    : {
      bgPrimary: 'bg-black',
      bgSecondary: 'bg-[#3D0908]', 
      borderPrimary: 'border-[#3D0908]',
      borderSecondary: 'border-white/30',
      textMuted: 'text-white/70',
      textAccent: 'text-white',
      textHighlight: 'text-white',
      textData: 'text-[#3D0908]',
      badge: 'bg-white',
      ring: 'focus:border-[#3D0908]',
      hover: 'hover:bg-[#3D0908]'
      };

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await getMonthlyZoneReport(selectedYear, selectedMonth, activeServiceType);
      setReportData(data);

      const { data: targetData } = await supabase
        .from('monthly_targets')
        .select('target_value')
        .eq('year', selectedYear)
        .eq('month', selectedMonth)
        .eq('service_type', activeServiceType)
        .single();
      
      if (targetData) setVisionTarget(targetData.target_value);
      else setVisionTarget(350);

    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load matrix data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel('zones-matrix-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => {
        loadData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'souls_won' }, () => {
        loadData();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [activeServiceType, selectedMonth, selectedYear]);

  const handleServiceFieldUpdate = async (serviceId: string, field: 'manual_headcount' | 'souls_won', value: number) => {
    if (!serviceId) return;
    setSavingServiceId(serviceId);
    try {
      const { error } = await supabase
        .from('services')
        .update({ [field]: value })
        .eq('id', serviceId);

      if (error) throw error;
      await loadData(); 
    } catch (err: any) {
      console.error('Error updating service field:', err);
      alert('Failed to save changes: ' + err.message);
    } finally {
      setSavingServiceId(null);
    }
  };

  const handleScheduleMonth = async () => {
    setSchedulingServices(true);
    setScheduleMessage(null);
    setErrorMsg(null);

    const targetDay = activeServiceType === 'Sunday Service' ? 0 : 3;
    const dates = getValidServiceDates(selectedYear, selectedMonth, targetDay);
    const firstDate = dates[0];
    const lastDate = dates[dates.length - 1];

    try {
      const { data: existingServices, error: existingError } = await supabase
        .from('services')
        .select('service_date')
        .gte('service_date', firstDate)
        .lte('service_date', lastDate)
        .eq('service_type', activeServiceType);

      if (existingError) throw existingError;

      const existingDates = new Set((existingServices || []).map(service => service.service_date));
      const missingDates = dates.filter(date => !existingDates.has(date));

      if (missingDates.length > 0) {
        const { error: insertError } = await supabase
          .from('services')
          .insert(missingDates.map(service_date => ({ service_date, service_type: activeServiceType })));

        if (insertError) throw insertError;
      }

      setScheduleMessage(
        missingDates.length > 0
          ? `Scheduled ${missingDates.length} ${activeServiceType === 'Sunday Service' ? 'Sunday' : 'Midweek'} services for ${MONTHS[selectedMonth - 1]} ${selectedYear}.`
          : `All ${activeServiceType === 'Sunday Service' ? 'Sunday' : 'Midweek'} services for ${MONTHS[selectedMonth - 1]} ${selectedYear} are already scheduled.`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(`Could not schedule services: ${getErrorMessage(err)}`);
    } finally {
      setSchedulingServices(false);
    }
  };

  const handleTargetUpdate = async (val: number) => {
    if (val === visionTarget) return;
    setVisionTarget(val); 

    try {
      const { error } = await supabase
        .from('monthly_targets')
        .upsert(
          { year: selectedYear, month: selectedMonth, service_type: activeServiceType, target_value: val },
          { onConflict: 'year,month,service_type' }
        );
      if (error) throw error;
    } catch (err: any) {
      console.error('Error saving target:', err);
      alert('Failed to save Vision Target: ' + err.message);
    }
  };

  const handleDownload = async () => {
    const element = document.getElementById('zones-matrix-export-container');
    if (!element) return;
    try {
      const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const link = document.createElement('a');
      link.download = `Mzuzu_Branch_Zones_Matrix_${MONTHS[selectedMonth - 1]}_${selectedYear}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to export:', err);
    }
  };

  if (loading && !reportData) {
    return (
      <div className="w-full max-w-7xl bg-white p-8 rounded-2xl shadow-xl animate-pulse flex flex-col gap-6 mx-auto mt-6">
        <div className="h-16 bg-gray-100 rounded-xl"></div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 h-96 bg-gray-50 rounded-xl"></div>
          <div className="lg:col-span-8 h-96 bg-gray-50 rounded-xl"></div>
        </div>
      </div>
    );
  }

  const services = reportData?.services || [];
  const attendanceRecords = reportData?.attendanceRecords || [];
  const soulsWonRecords = reportData?.soulsWonRecords || [];

  const getMemberCategory = (member: ZoneAttendanceMember | undefined | null) => {
    return typeof member?.raw_category === 'string' ? member.raw_category.trim() : '';
  };

  const getAttendanceMember = (record: ZoneAttendanceRecord) => (
    Array.isArray(record.members) ? record.members[0] : record.members
  );

  const isItemMatch = (member: ZoneAttendanceMember | undefined | null, targetItem: string) => {
    const val = getMemberCategory(member).toLowerCase();
    const target = targetItem.toLowerCase();
    
    if (target === "unknown zone or not in a zone") {
      const allKnown = [
        "zone 1", "zone 2", "zone 3", "zone 4", "mca", "mzuzu technical", 
        "mit", "mzuni", "unilia", "mij", "other branches", "special services", "new members"
      ];
      
      const isUnknown = !val || !allKnown.includes(val);
      
      // Diagnostic Log: This will print the exact reason they are failing to your browser console
      if (isUnknown) {
         console.log(`⚠️ UNKNOWN CAUGHT -> Profile Data:`, member, `| Evaluated Text: "${val}"`);
      }
      
      return isUnknown;
    }
    
    // Forgiving matches for singular vs plural data entry changes
    if (target === "new members" && val.includes("new member")) return true;
    if (target === "special services" && val.includes("special service")) return true;
    if (target === "other branches" && val.includes("other branch")) return true;

    return val === target;
  };

  const serviceDayOfWeek = activeServiceType === 'Sunday Service' ? 0 : 3;
  const serviceWeeksCount = getValidServiceDates(selectedYear, selectedMonth, serviceDayOfWeek).length;
  const displayWeeks = Array.from({ length: serviceWeeksCount }, (_, index) => index + 1);

  const weeklyCardStats = displayWeeks.map(wkNum => {
    const matchedServices = services.filter((s: any) => Number(s.week_number) === wkNum);
    const hasService = matchedServices.length > 0;
    const serviceIds = matchedServices.map((s: any) => s.id);
    
    const primaryService = hasService ? matchedServices[0] : null;
    const firstServiceId = primaryService ? primaryService.id : null;
    
    const matchedRecords = attendanceRecords.filter((r: any) => serviceIds.includes(r.service_id));
    const registeredCount = new Set(matchedRecords.map((r: any) => r.member_id)).size;
    
    const headcount = primaryService ? (Number(primaryService.manual_headcount) || 0) : 0;
    const soulsWon = hasService
      ? soulsWonRecords.filter((sw: ZoneSoulWonRecord) => Boolean(sw.service_id && serviceIds.includes(sw.service_id))).length
      : 0;
    
    const variance = headcount - registeredCount;

    return {
      weekNum: wkNum,
      serviceIds,
      firstServiceId,
      dateStr: primaryService?.service_date || 'No Service Scheduled',
      headcount,
      registered: registeredCount,
      soulsWon,
      variance
    };
  });

  const totalMonthlyHeadcount = weeklyCardStats.reduce((acc, curr) => acc + curr.headcount, 0);
  const activeWeeksCount = displayWeeks.length || 1;
  const averageAttendance = Math.round(totalMonthlyHeadcount / (activeWeeksCount || 1));
  const milestonePercentage = visionTarget > 0 ? ((averageAttendance / visionTarget) * 100).toFixed(1) : '0.0';
  const getWeeklyCounts = (itemName: string) => displayWeeks.map(wkNum => {
    const matchedServices = services.filter(service => Number(service.week_number) === wkNum);
    if (matchedServices.length === 0) return 0;

    const serviceIds = matchedServices.map(service => service.id);
    return attendanceRecords.filter(record => (
      serviceIds.includes(record.service_id) && isItemMatch(getAttendanceMember(record), itemName)
    )).length;
  });
  const selectedZoneServices = selectedZoneAttendance
    ? services
      .filter((service: ZoneService) => Number(service.week_number) === selectedZoneAttendance.week)
      .map((service: ZoneService) => ({
        ...service,
        members: attendanceRecords
          .filter((record: ZoneAttendanceRecord) => (
            record.service_id === service.id
            && isItemMatch(getAttendanceMember(record), selectedZoneAttendance.zone)
          ))
          .map((record: ZoneAttendanceRecord) => {
            const member = getAttendanceMember(record);
            const firstName = typeof member?.first_name === 'string' ? member.first_name : '';
            const lastName = typeof member?.last_name === 'string' ? member.last_name : '';
            const phoneNumber = typeof member?.phone_number === 'string' && member.phone_number.trim()
              ? member.phone_number
              : null;
            return {
              id: record.member_id,
              name: `${firstName} ${lastName}`.trim() || 'Unnamed Member',
              phone_number: phoneNumber,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
    : [];

  const handleExportAttendancePdf = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.alert('Allow pop-ups to export this attendance list as a PDF.');
      return;
    }

    const heading = `${selectedZoneAttendance?.zone || 'Zone'} Attendance`;
    const period = `${MONTHS[selectedMonth - 1]} ${selectedYear} · Week ${selectedZoneAttendance?.week || ''} · ${activeServiceType}`;
    const serviceSections = selectedZoneServices.map(service => {
      const members = service.members.map(member => `
        <tr>
          <td>${escapeHtml(member.name)}</td>
          <td>${escapeHtml(member.phone_number || 'Phone not provided')}</td>
        </tr>
      `).join('');

      return `
        <section>
          <h2>${escapeHtml(new Date(`${service.service_date}T00:00:00`).toLocaleDateString('en-GB'))} — ${service.members.length} attended</h2>
          ${members
            ? `<table><thead><tr><th>Name</th><th>Phone</th></tr></thead><tbody>${members}</tbody></table>`
            : '<p>No attendees recorded for this zone.</p>'}
        </section>
      `;
    }).join('');

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>${escapeHtml(heading)}</title>
          <style>
            body { color: #172554; font: 14px Arial, sans-serif; margin: 32px; }
            h1 { color: #1e3a8a; font-size: 24px; margin: 0 0 6px; }
            .period { color: #475569; margin-bottom: 24px; }
            section { margin: 0 0 22px; break-inside: avoid; }
            h2 { background: #eff6ff; border-bottom: 2px solid #1e3a8a; font-size: 16px; padding: 10px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
            th { background: #f1f5f9; }
            @media print { body { margin: 15mm; } }
          </style>
        </head>
        <body>
          <h1>${escapeHtml(heading)}</h1>
          <p class="period">${escapeHtml(period)}</p>
          ${serviceSections || '<p>No service was scheduled for this week.</p>'}
        </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <div className="w-full max-w-[1500px] flex flex-col gap-4 mx-auto text-gray-900 p-2 md:p-4">
      <div className="flex flex-col md:flex-row gap-3 justify-between items-center bg-white p-3 rounded-xl shadow-sm border border-gray-200">
        <div className="flex flex-wrap gap-2">
          <button 
            onClick={() => setActiveServiceType('Sunday Service')} 
            className={`px-4 py-2 text-sm font-black uppercase rounded-lg transition-all flex items-center gap-2 ${activeServiceType === 'Sunday Service' ? 'bg-[#3D0908] text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            <Calendar className="w-4 h-4" /> Sunday Services
          </button>
          <button 
            onClick={() => setActiveServiceType('Midweek Service')} 
            className={`px-4 py-2 text-sm font-black uppercase rounded-lg transition-all flex items-center gap-2 ${activeServiceType === 'Midweek Service' ? 'bg-black text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            <Users className="w-4 h-4" /> Midweek Services
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={selectedMonth} onChange={(e) => setSelectedMonth(Number(e.target.value))} className="p-2 text-sm font-black uppercase bg-gray-50 border border-gray-300 rounded-lg outline-none">
            {MONTHS.map((m, idx) => (<option key={m} value={idx + 1}>{m}</option>))}
          </select>
          <select value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))} className="p-2 text-sm font-black uppercase bg-gray-50 border border-gray-300 rounded-lg outline-none">
            {YEARS.map(y => (<option key={y} value={y}>{y}</option>))}
          </select>
          <button
            type="button"
            onClick={() => void handleScheduleMonth()}
            disabled={schedulingServices}
            className={`px-4 py-2 text-sm font-black uppercase rounded-lg transition-all flex items-center gap-2 ${theme.bgPrimary} text-white ${theme.hover} disabled:opacity-60`}
          >
            <CalendarPlus className="w-4 h-4" />
            {schedulingServices ? 'Scheduling…' : `Schedule all ${activeServiceType === 'Sunday Service' ? 'Sundays' : 'Midweek services'}`}
          </button>
          <button onClick={handleDownload} className={`px-4 py-2 text-sm font-black uppercase rounded-lg transition-all flex items-center gap-2 ${theme.bgPrimary} text-white ${theme.hover}`}>
            <Download className="w-4 h-4" /> Export Report
          </button>
        </div>
      </div>

      {scheduleMessage && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {scheduleMessage}
        </p>
      )}

      {errorMsg && (
        <div className="bg-[#3D0908]/5 border border-[#3D0908]/20 text-[#3D0908] px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-bold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Matrix Export Container */}
      <div id="zones-matrix-export-container" className="bg-white p-4 md:p-6 rounded-2xl border border-gray-200 shadow-xl font-sans">
        
        <div className={`${theme.bgPrimary} text-white px-6 py-4 rounded-t-xl flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 border-b-4 border-rfp-gold mb-4 transition-colors`}>
          <div>
            <span className={`text-xs font-black ${theme.textAccent} uppercase tracking-widest block mb-1`}>Branch Attendance Report</span>
            <h1 className="text-3xl font-black tracking-wider uppercase mb-0.5">MZUZU BRANCH</h1>
            <h2 className="text-white/80 text-sm font-black tracking-widest uppercase">
              {MONTHS[selectedMonth - 1]} {selectedYear} — {activeServiceType.toUpperCase()} ZONES
            </h2>
          </div>
          <div className="text-right">
            <span className={`text-xs font-bold ${theme.textMuted} uppercase tracking-wider block`}>Generated Date</span>
            <span className="text-base font-black text-white">{new Date().toLocaleDateString('en-GB')}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          
          <div className="lg:col-span-4 flex flex-col gap-3">
            {weeklyCardStats.map((wk) => {
              const hasService = wk.firstServiceId !== null;
              return (
                <div key={wk.weekNum} className="bg-white rounded-xl border border-gray-200 shadow-md overflow-hidden">
                  <div className={`${theme.bgPrimary} text-white px-4 py-2 flex justify-between items-center text-sm font-black transition-colors`}>
                    <span className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${theme.badge}`}></span> WEEK {wk.weekNum}
                    </span>
                    <span className={`${theme.textMuted} font-mono text-xs`}>{wk.dateStr}</span>
                  </div>
                  <div className="p-3 grid grid-cols-2 gap-3 text-sm">
                    
                    <div className="bg-white p-2 rounded-lg border-2 border-gray-400 shadow-sm flex flex-col justify-center">
                      <span className="text-xs font-black text-gray-800 uppercase block mb-1">Headcount</span>
                      <EditableNumberField 
                        initialValue={wk.headcount} 
                        onSave={(val) => { if (wk.firstServiceId) handleServiceFieldUpdate(wk.firstServiceId, 'manual_headcount', val); }}
                        disabled={!hasService || savingServiceId === wk.firstServiceId}
                        className={`w-full bg-transparent text-2xl font-black text-gray-900 outline-none ${theme.ring} disabled:opacity-50`}
                      />
                    </div>

                    <div className="bg-gray-50 p-2 rounded-lg border border-gray-200 flex flex-col justify-center">
                      <span className="text-xs font-bold text-gray-500 uppercase block mb-1">Registered</span>
                      <span className={`text-xl font-black ${theme.textData}`}>{wk.registered}</span>
                    </div>

                    <div className="bg-gray-50 p-2 rounded-lg border border-gray-200 flex flex-col justify-center">
                      <span className="text-xs font-bold text-gray-500 uppercase block mb-1">Souls Won</span>
                      <span className="text-xl font-black text-[#3D0908]">{wk.soulsWon}</span>
                    </div>

                    <div className="bg-gray-50 p-2 rounded-lg border border-gray-200 flex flex-col justify-center">
                      <span className="text-xs font-bold text-gray-500 uppercase block mb-1">Var</span>
                      <span className={`text-xl font-black ${wk.variance >= 0 ? 'text-[#3D0908]' : 'text-black'}`}>
                        {wk.variance > 0 ? `+${wk.variance}` : wk.variance}
                      </span>
                    </div>

                  </div>
                </div>
              );
            })}

            <div className={`${theme.bgPrimary} text-white p-5 rounded-xl shadow-md border-b-4 ${theme.borderPrimary} transition-colors`}>
              <span className={`text-xs font-bold ${theme.textAccent} uppercase tracking-widest block`}>Monthly Performance</span>
              <div className="flex justify-between items-end mt-1">
                <span className="text-sm font-bold uppercase tracking-wider">Average Headcount</span>
                <span className="text-3xl font-black text-white font-mono">{averageAttendance}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-4">
            <p className="rounded-lg border border-[#3D0908]/15 bg-[#3D0908]/5 px-4 py-3 text-sm font-semibold text-[#3D0908]">
              Select a weekly count to see who attended.
            </p>
            <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-md lg:block">
              <table className="w-full min-w-[900px] text-left border-collapse">
                <thead>
                  <tr className={`${theme.bgPrimary} text-white text-sm transition-colors`}>
                    <th className="py-2.5 px-4 font-black tracking-wider uppercase">ZONES / CATEGORY</th>
                    {displayWeeks.map(wk => (
                      <th key={wk} className={`py-2.5 px-2 font-black tracking-wider text-center ${theme.textMuted} w-14`}>WK{wk}</th>
                    ))}
                    <th className={`py-2.5 px-3 font-black tracking-wider text-center text-white ${theme.bgSecondary} w-20`}>AVG</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {ZONE_GROUPS.map((group, gIdx) => (
                    <Fragment key={gIdx}>
                      <tr className="bg-[#3D0908] border-y border-[#3D0908] text-white font-black uppercase tracking-wider text-xs">
                        <td colSpan={displayWeeks.length + 2} className="py-2 px-4">∇ {group.groupName}</td>
                      </tr>
                      {group.items.map((itemName, iIdx) => {
                        const weeklyCounts = getWeeklyCounts(itemName);

                        const totalAttended = weeklyCounts.reduce((sum, val) => sum + val, 0);
                        const avg = totalAttended > 0 ? Math.round(totalAttended / activeWeeksCount) : 0;

                        return (
                          <tr key={iIdx} className="hover:bg-gray-50 transition-colors border-b border-gray-100">
                            <td className="py-2 px-4 font-bold text-gray-900">{itemName}</td>
                            {weeklyCounts.map((count, wIdx) => {
                              const weekNum = displayWeeks[wIdx];
                              const hasService = services.some((service: any) => Number(service.week_number) === weekNum);
                              return (
                              <td key={wIdx} className="py-2 px-1 text-center font-mono font-black text-base">
                                <button
                                  type="button"
                                  disabled={!hasService}
                                  onClick={() => setSelectedZoneAttendance({ zone: itemName, week: weekNum })}
                                  aria-label={`View names for ${count} ${itemName} attendees in week ${weekNum}`}
                                  title={hasService ? 'View attendee names for this week' : 'No service scheduled'}
                                  className="inline-flex min-w-[68px] flex-col items-center gap-0.5 rounded-lg px-2 py-1 enabled:text-[#3D0908] enabled:hover:bg-[#3D0908]/10 enabled:focus-visible:outline enabled:focus-visible:outline-2 enabled:focus-visible:outline-[#3D0908] disabled:cursor-default disabled:text-gray-300"
                                >
                                  <span className="text-base leading-5 text-gray-900">{count}</span>
                                  <Eye className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </td>
                              );
                            })}
                            <td className="py-2 px-3 text-center font-black bg-gray-50 text-[#3D0908] text-base">{avg}</td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4 lg:hidden">
              {ZONE_GROUPS.map(group => (
                <section key={group.groupName} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                  <h3 className={`${theme.bgPrimary} px-4 py-3 text-xs font-black uppercase tracking-wider text-white`}>
                    {group.groupName}
                  </h3>
                  <div className="space-y-3 p-3">
                    {group.items.map(itemName => {
                      const weeklyCounts = getWeeklyCounts(itemName);
                      const totalAttended = weeklyCounts.reduce((sum, count) => sum + count, 0);
                      const average = totalAttended > 0 ? Math.round(totalAttended / activeWeeksCount) : 0;

                      return (
                        <article key={itemName} className="rounded-lg border border-gray-200 p-3">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <h4 className="text-sm font-bold text-gray-900">{itemName}</h4>
                            <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-black text-gray-700">
                              Avg {average}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {weeklyCounts.map((count, index) => {
                              const weekNum = displayWeeks[index];
                              const hasService = services.some(service => Number(service.week_number) === weekNum);
                              return (
                                <button
                                  key={weekNum}
                                  type="button"
                                  disabled={!hasService}
                                  onClick={() => setSelectedZoneAttendance({ zone: itemName, week: weekNum })}
                                  aria-label={`View names for ${count} ${itemName} attendees in week ${weekNum}`}
                                  title={hasService ? 'View attendee names for this week' : 'No service scheduled'}
                                  className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left disabled:cursor-default disabled:opacity-40 enabled:active:bg-gray-200"
                                >
                                  <span className="text-xs font-semibold text-gray-600">Week {weekNum}</span>
                                  <span className="inline-flex items-center gap-1.5 font-mono text-sm font-black text-[#3D0908]">
                                    {count}
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            
            <div className={`${theme.bgPrimary} text-white p-5 rounded-xl flex flex-col sm:flex-row justify-between items-center shadow-md border-b-4 ${theme.borderPrimary} gap-4 transition-colors`}>
              <div>
                <span className={`text-xs font-bold ${theme.textAccent} uppercase tracking-widest block`}>Strategic Goal</span>
                <span className="text-xl font-black tracking-wider">VISION 100% TARGET</span>
              </div>
              <div className="flex items-center gap-6">
                
                <div className="text-right flex flex-col items-end">
                  <span className={`text-xs font-bold ${theme.textAccent} uppercase tracking-widest block mb-1`}>Target</span>
                  <EditableNumberField 
                    initialValue={visionTarget} 
                    onSave={handleTargetUpdate} 
                    className={`w-28 bg-black/20 border-2 border-white/30 rounded-lg px-3 py-1 text-2xl font-black text-white font-mono text-right outline-none focus:bg-black/40 transition-all ${theme.ring}`}
                  />
                </div>

                <div className={`${theme.bgSecondary} px-5 py-3 rounded-xl border ${theme.borderSecondary} text-right`}>
                  <span className={`text-xs font-bold ${theme.textAccent} uppercase tracking-widest block`}>Milestone Status</span>
                  <span className={`text-2xl font-black ${theme.textHighlight} font-mono`}>{milestonePercentage}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedZoneAttendance && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setSelectedZoneAttendance(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="zone-attendance-title"
            className="max-h-[85vh] w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 bg-[#3D0908] px-5 py-4 text-white">
              <div>
                <h2 id="zone-attendance-title" className="text-lg font-black uppercase">
                  {selectedZoneAttendance.zone} Attendance
                </h2>
                <p className="mt-1 text-sm font-semibold text-white/75">
                  {MONTHS[selectedMonth - 1]} {selectedYear} · Week {selectedZoneAttendance.week} · {activeServiceType}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportAttendancePdf}
                  className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Download className="h-4 w-4" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedZoneAttendance(null)}
                  aria-label="Close attendance list"
                  className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </header>
            <div className="max-h-[calc(85vh-88px)] space-y-4 overflow-y-auto p-5">
              {selectedZoneServices.length === 0 ? (
                <p className="rounded-lg bg-gray-50 p-4 text-sm font-semibold text-gray-500">
                  No service was scheduled for this week.
                </p>
              ) : (
                selectedZoneServices.map(service => (
                  <section key={service.id} className="overflow-hidden rounded-xl border border-gray-200">
                    <h3 className="flex items-center justify-between gap-3 bg-gray-50 px-4 py-3 text-sm font-black text-gray-800">
                      <span>{new Date(`${service.service_date}T00:00:00`).toLocaleDateString('en-GB')}</span>
                      <span className="rounded-full bg-[#3D0908]/10 px-2.5 py-1 text-xs text-[#3D0908]">
                        {service.members.length} attended
                      </span>
                    </h3>
                    {service.members.length ? (
                      <ol className="divide-y divide-gray-100">
                        {service.members.map((member: { id: string; name: string; phone_number: string | null }, index: number) => (
                          <li key={`${member.id}-${index}`} className="border-b border-gray-100 px-4 py-3 last:border-b-0">
                            <p className="text-sm font-bold text-gray-800">{member.name}</p>
                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                              {member.phone_number ? (
                                <a href={`tel:${member.phone_number}`} className="hover:underline">
                                  Phone: {member.phone_number}
                                </a>
                              ) : (
                                <span>Phone not provided</span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="px-4 py-3 text-sm text-gray-500">No attendees recorded for this zone.</p>
                    )}
                  </section>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}