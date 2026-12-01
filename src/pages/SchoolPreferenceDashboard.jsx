import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminShell from "../components/AdminShell";
import OfficialShell from "../components/OfficialShell";
import { api, unwrap } from "../api/client";
import { useAuth } from "../context/AuthContext";
import * as XLSX from "xlsx";

export default function SchoolPreferenceDashboard() {
  const { role } = useAuth();
  const Shell = role?.code === "ADMIN" ? AdminShell : OfficialShell;
  const [data, setData] = useState({ districts: [], blocks: [], summary: [], centers: [], mbSchools: [], hs100Schools: [], dss: [] });
  const [districtId, setDistrictId] = useState("");
  const [blockId, setBlockId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const load = async (district = districtId, block = blockId) => {
    setBusy(true); setError("");
    try {
      const params = {};
      if (district) params.districtId = district;
      if (block) params.blockId = block;
      const result = unwrap(await api.get("/examination-centers/school-preference-dashboard/report", { params }));
      setData(result || { districts: [], blocks: [], summary: [], centers: [], mbSchools: [], hs100Schools: [], dss: [] });
    } catch (e) { setError(e.response?.data?.message || "Unable to load school preference report."); }
    finally { setBusy(false); }
  };
  useEffect(() => { load("", ""); }, []);
  const availableBlocks = useMemo(() => data.blocks.filter(b => !districtId || b.districtId === districtId), [data.blocks, districtId]);
  const visibleSummary = useMemo(() => data.summary.filter(r => (!districtId || r.districtId === districtId) && (!blockId || r.blockId === blockId)), [data.summary, districtId, blockId]);

  const download = () => {
    const summaryRows = visibleSummary.map((r, i) => ({
      "S.No.": i + 1, District: r.district, Block: r.block,
      "Expected Registrations – Mission Buniyaad": r.expectedRegistrationsMB,
      "MB Centers Required": r.mbCount,
      "Expected Registrations – Haryana Super 100": r.expectedRegistrationsHS100,
      "HS100 Centers Required": r.hs100Count,
    }));
    const centerRows = data.centers.filter(r => (!districtId || data.summary.some(s => s.districtId === districtId && s.blockId === r.blockId)) && (!blockId || r.blockId === blockId))
      .map((r, i) => ({ "S.No.": i + 1, District: r.district, Block: r.block, "Center Name": r.centerName, "Exam Type": r.examType, "Total Preferred School Count": r.preferredSchools }));
    const schoolRows = rows => rows.filter(r => {
      const summary = data.summary.find(s => s.block === r.block && s.district === r.district);
      return (!districtId || summary?.districtId === districtId) && (!blockId || summary?.blockId === blockId);
    }).map((r, i) => ({ "S.No.": i + 1, District: r.district, Block: r.block, "School Name": r.schoolName, "Center Name": r.centerName }));
    const dssRows = data.dss.map((r, i) => ({ "S.No.": i + 1, "Role Name": r.roleName, "Assigned District": r.assignedDistrict, "MB Centers Required": r.mbCount, "HS100 Centers Required": r.hs100Count, "Contact Number": r.contact || "" }));
    const wb = XLSX.utils.book_new();
    const add = (name, rows, headers) => {
      const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
      ws["!cols"] = headers.map(h => ({ wch: Math.max(h.length + 3, 18) }));
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    add("Block Summary", summaryRows, ["S.No.", "District", "Block", "Expected Registrations – Mission Buniyaad", "MB Centers Required", "Expected Registrations – Haryana Super 100", "HS100 Centers Required"]);
    add("Center Wise Count", centerRows, ["S.No.", "District", "Block", "Center Name", "Exam Type", "Total Preferred School Count"]);
    add("MB School Details", schoolRows(data.mbSchools), ["S.No.", "District", "Block", "School Name", "Center Name"]);
    add("HS100 School Details", schoolRows(data.hs100Schools), ["S.No.", "District", "Block", "School Name", "Center Name"]);
    add("DSS Report", dssRows, ["S.No.", "Role Name", "Assigned District", "MB Centers Required", "HS100 Centers Required", "Contact Number"]);
    XLSX.writeFile(wb, "School_Preference_Detailed_Report.xlsx");
  };

  return <Shell><section className="admin-page">
    <div className="admin-page-head"><div><div className="eyebrow">ADMINISTRATION</div><h1>School Preference Dash</h1><p>District-wise, block-wise and center-wise school preference report.</p></div>
      <button type="button" className="primary" onClick={download} disabled={busy}>Download Detailed Report</button>
    </div>
    <div className="panel">
      <div className="form-grid" style={{alignItems:"end"}}>
        <label className="field"><span>District</span><select value={districtId} onChange={e => { setDistrictId(e.target.value); setBlockId(""); }}><option value="">All Districts</option>{data.districts.map(d => <option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
        <label className="field"><span>Block</span><select value={blockId} onChange={e => setBlockId(e.target.value)} disabled={!districtId}><option value="">All Blocks</option>{availableBlocks.map(b => <option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
        <button type="button" className="primary" onClick={() => { load(districtId, blockId); }} disabled={busy}>{busy ? "Loading…" : "Apply Filter"}</button>
        <button type="button" onClick={() => { setDistrictId(""); setBlockId(""); load("", ""); }} disabled={busy}>Reset</button>
      </div>
    </div>
    {error && <div className="error">{error}</div>}
    <div className="panel">
      <div className="panel-head"><div><h3>Block-wise Center Preference Summary</h3><p>Count of schools that have selected a center, separately for MB and HS100.</p></div></div>
      {busy ? <div className="loading">Loading report…</div> : <div className="table-wrap"><table><thead><tr><th>S.No.</th><th>District</th><th>Block</th><th>MB Centers Required</th><th>HS100 Centers Required</th><th>Action</th></tr></thead><tbody>
        {visibleSummary.map((r, i) => <tr key={r.blockId}><td>{i+1}</td><td>{r.district}</td><td>{r.block}</td><td>{r.mbCount}</td><td>{r.hs100Count}</td><td><button type="button" onClick={() => navigate(`/school-preference-dashboard/blocks/${r.blockId}`)}>View</button></td></tr>)}
        {!visibleSummary.length && <tr><td colSpan="6">No records found.</td></tr>}
      </tbody></table></div>}
    </div>
  </section></Shell>;
}
