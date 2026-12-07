import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import AdminShell from "../../components/AdminShell";
import OfficialShell from "../../components/OfficialShell";
import { api, unwrap } from "../../api/client";
import { useAuth } from "../../context/AuthContext";

export default function CenterAllocationDash() {
  const { role } = useAuth();
  const Shell = role?.code === "ADMIN" ? AdminShell : OfficialShell;
  const [examType, setExamType] = useState("MB");
  const [report, setReport] = useState({ rows: [], totalStudents: 0, totalCapacity: 0, totalAllocated: 0, unassignedStudents: 0 });
  const [district, setDistrict] = useState("ALL");
  const [block, setBlock] = useState("ALL");
  const [center, setCenter] = useState("ALL");
  const [differenceMode, setDifferenceMode] = useState("ALL");
  const [differenceValue, setDifferenceValue] = useState("0");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (type = examType) => {
    setLoading(true); setError("");
    try {
      const response = await api.get("/examination-centers/allocation-dashboard", { params: { examType: type } });
      setReport({ rows: [], ...(unwrap(response) || {}) });
    } catch (e) { setError(e.response?.data?.message || "Unable to load Center Allocation Dash."); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(examType); }, [examType]);

  const rows = report.rows || [];
  const districts = useMemo(() => [...new Set(rows.map(r => r.district).filter(Boolean))].sort(), [rows]);
  const blocks = useMemo(() => [...new Set(rows.filter(r => district === "ALL" || r.district === district).map(r => r.block).filter(Boolean))].sort(), [rows, district]);
  const centers = useMemo(() => [...new Set(rows.filter(r => (district === "ALL" || r.district === district) && (block === "ALL" || r.block === block)).map(r => r.examinationCenter).filter(Boolean))].sort(), [rows, district, block]);

  const filteredRows = useMemo(() => rows.filter(row => {
    if (district !== "ALL" && row.district !== district) return false;
    if (block !== "ALL" && row.block !== block) return false;
    if (center !== "ALL" && row.examinationCenter !== center) return false;
    const difference = Number(row.capacity || 0) - Number(row.studentsAllocation || 0);
    const target = Number(differenceValue || 0);
    if (differenceMode === "NEGATIVE" && difference >= 0) return false;
    if (differenceMode === "EQUAL" && difference !== target) return false;
    if (differenceMode === "LTE" && difference > target) return false;
    if (differenceMode === "LT" && difference >= target) return false;
    if (differenceMode === "GTE" && difference < target) return false;
    return true;
  }), [rows, district, block, center, differenceMode, differenceValue]);

  const exportExcel = () => {
    const data = filteredRows.map(row => ({
      District: row.district || "",
      Block: row.block || "",
      "Examination Center": row.examinationCenter || "",
      "Exam Type": row.examType || examType,
      Capacity: Number(row.capacity || 0),
      "Student Allocation": Number(row.studentsAllocation || 0),
      "Capacity - Student Allocation": Number(row.capacity || 0) - Number(row.studentsAllocation || 0),
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), "Allocation Report");
    XLSX.writeFile(workbook, `Center_Allocation_Dash_${examType}.xlsx`);
  };

  const resetFilters = () => { setDistrict("ALL"); setBlock("ALL"); setCenter("ALL"); setDifferenceMode("ALL"); setDifferenceValue("0"); };

  return <Shell><section className="admin-page">
    <div className="admin-page-head"><div><div className="eyebrow">ADMINISTRATION</div><h1>Center Allocation Dash</h1><p>Center-wise capacity and student allocation from the Allocation Report.</p></div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap"}}><button type="button" onClick={() => load()} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button><button type="button" className="primary" onClick={exportExcel} disabled={loading || !filteredRows.length}>Export Excel</button></div>
    </div>
    <div className="panel">
      <div className="form-grid" style={{alignItems:"end"}}>
        <label className="field"><span>Exam Type</span><select value={examType} onChange={e => {setExamType(e.target.value);resetFilters();}}><option value="MB">Mission Buniyaad (MB)</option><option value="HS100">Haryana Super 100 (HS100)</option></select></label>
        <label className="field"><span>District</span><select value={district} onChange={e => {setDistrict(e.target.value);setBlock("ALL");setCenter("ALL");}}><option value="ALL">All Districts</option>{districts.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="field"><span>Block</span><select value={block} onChange={e => {setBlock(e.target.value);setCenter("ALL");}}><option value="ALL">All Blocks</option>{blocks.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="field"><span>Examination Center</span><select value={center} onChange={e => setCenter(e.target.value)}><option value="ALL">All Centers</option>{centers.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="field"><span>Difference Filter</span><select value={differenceMode} onChange={e => setDifferenceMode(e.target.value)}><option value="ALL">All differences</option><option value="NEGATIVE">Overshooting only (negative)</option><option value="EQUAL">Equal to value</option><option value="LTE">Equal to or below value</option><option value="LT">Below value</option><option value="GTE">Equal to or above value</option></select></label>
        <label className="field"><span>Difference Value</span><input type="number" value={differenceValue} onChange={e => setDifferenceValue(e.target.value)} disabled={!['EQUAL','LTE','LT','GTE'].includes(differenceMode)} /></label>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginTop:12}}><span style={{fontSize:13,color:"#64748b"}}>Difference = Capacity − Student Allocation. Negative values indicate overshooting.</span><button type="button" className="secondary" onClick={resetFilters}>Clear Filters</button></div>
      {error && <div className="error" style={{marginTop:12}}>{error}</div>}
      <div className="form-grid" style={{marginTop:18}}>
        <div className="stat-card"><span>Total Students</span><strong>{report.totalStudents || 0}</strong></div>
        <div className="stat-card"><span>Total Capacity</span><strong>{report.totalCapacity || 0}</strong></div>
        <div className="stat-card"><span>Student Allocation</span><strong>{report.totalAllocated || 0}</strong></div>
        <div className="stat-card"><span>Centers Shown</span><strong>{filteredRows.length}</strong></div>
      </div>
      <div className="table-wrap" style={{marginTop:18}}><table><thead><tr><th>District</th><th>Block</th><th>Examination Center</th><th>Exam Type</th><th>Capacity</th><th>Student Allocation</th><th>Difference</th></tr></thead><tbody>
        {filteredRows.map((row,index) => { const difference = Number(row.capacity||0)-Number(row.studentsAllocation||0); return <tr key={row.examinationCenterId || `${row.block}-${row.examinationCenter}-${index}`}><td>{row.district || "-"}</td><td>{row.block || "-"}</td><td>{row.examinationCenter || "-"}</td><td>{row.examType || examType}</td><td>{Number(row.capacity||0)}</td><td>{Number(row.studentsAllocation||0)}</td><td style={{fontWeight:800,color:difference<0?"#b42318":"#166534",background:difference<0?"#fee2e2":"transparent"}}>{difference}</td></tr>; })}
        {!loading && !filteredRows.length && <tr><td colSpan="7">No allocation rows match the selected filters.</td></tr>}
        {loading && <tr><td colSpan="7">Loading allocation data…</td></tr>}
      </tbody></table></div>
    </div>
  </section></Shell>;
}
