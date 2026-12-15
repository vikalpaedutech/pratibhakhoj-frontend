import { useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

export default function RoomNumberAllocation() {
  const [districts, setDistricts] = useState([]);
  const [centers, setCenters] = useState([]);
  const [filters, setFilters] = useState({ districtId: "ALL", examinationLevel: "L1", centerId: "ALL", examType: "" });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);

  const load = async (examType = filters.examType, districtId = filters.districtId) => {
    const response = await api.get("/attendance-sheet-dlc/room-allocation/options", { params: { examType, districtId } });
    const data = unwrap(response) || {};
    setDistricts(data.districts || []);
    setCenters(data.centers || []);
  };
  useEffect(() => {
    load("", "ALL").catch((e) => setError(e.response?.data?.message || "Unable to load filters."));
  }, []);
  useEffect(() => {
    setFilters((current) => ({ ...current, centerId: "ALL" }));
    setResult(null);
    if (!filters.examType) { setCenters([]); return; }
    setLoading(true);
    load(filters.examType, filters.districtId)
      .catch((e) => setError(e.response?.data?.message || "Unable to load examination centers."))
      .finally(() => setLoading(false));
  }, [filters.examType, filters.districtId]);

  const visibleCenters = useMemo(() => centers.filter((center) => filters.districtId === "ALL" || String(center.districtId) === String(filters.districtId)), [centers, filters.districtId]);
  const initiate = async (centerId = filters.centerId) => {
    if (!filters.examType) { setError("Please select Exam Type first."); return; }
    if (!window.confirm(`Assign room numbers to eligible ${filters.examType} L1 students whose admitCardSeen status is true? Existing room assignments will remain unchanged.`)) return;
    setBusy(true); setError(""); setMessage(""); setResult(null);
    try {
      const response = await api.post("/attendance-sheet-dlc/room-allocation/initiate", { ...filters, centerId });
      const data = unwrap(response) || {};
      setResult(data);
      setMessage(response.data?.message || "Room allocation completed.");
      await load(filters.examType, filters.districtId);
    } catch (e) { setError(e.response?.data?.message || "Unable to initiate room allocation."); }
    finally { setBusy(false); }
  };

  return <AdminShell><section className="page-card" style={{ maxWidth: 1200, margin: "24px auto", padding: 24 }}>
    <div style={{ marginBottom: 22 }}><h1 style={{ margin: 0 }}>Room # Allocation</h1><p style={{ color: "#64748b", marginBottom: 0 }}>Assign 24 students per room using L1 roll-number order. Only students with admitCardSeen = true are eligible.</p></div>
    {error && <div className="error" style={{ marginBottom: 14 }}>{error}</div>}{message && <div className="success" style={{ marginBottom: 14 }}>{message}</div>}
    <div className="attendance-sheet-form" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 16 }}>
      <label className="field"><span>Exam Type *</span><select value={filters.examType} onChange={(e) => setFilters((f) => ({ ...f, examType: e.target.value }))}><option value="">Select Exam Type</option><option value="HS100">Haryana Super 100</option><option value="MB">Mission Buniyaad</option></select></label>
      <label className="field"><span>District</span><select value={filters.districtId} onChange={(e) => setFilters((f) => ({ ...f, districtId: e.target.value }))}><option value="ALL">All Districts</option>{districts.map((d) => <option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
      <label className="field"><span>Examination</span><select value={filters.examinationLevel} onChange={(e) => setFilters((f) => ({ ...f, examinationLevel: e.target.value }))}><option value="L1">Level 1</option></select></label>
      <label className="field"><span>Examination Center</span><select value={filters.centerId} onChange={(e) => setFilters((f) => ({ ...f, centerId: e.target.value }))} disabled={!filters.examType}><option value="ALL">All Centers</option>{visibleCenters.map((c) => <option key={c._id} value={c._id}>{c.examinationCenter} ({c.examinationCenterCode})</option>)}</select></label>
    </div>
    <div style={{ marginTop: 22 }}><button type="button" className="primary" disabled={loading || busy || !filters.examType || !visibleCenters.length} onClick={() => initiate()}>{busy ? "Assigning Room Numbers…" : "Assign Room Number"}</button></div>
    <div style={{ marginTop: 24, overflowX: "auto" }}><table className="data-table"><thead><tr><th>Examination Center</th><th>Center Code</th><th>Already Assigned</th><th>Total Rooms</th><th>Action</th></tr></thead><tbody>
      {!filters.examType ? <tr><td colSpan="5" style={{ textAlign: "center" }}>Select Exam Type to view examination centers.</td></tr> : loading ? <tr><td colSpan="5">Loading centers…</td></tr> : visibleCenters.length ? visibleCenters.map((center) => <tr key={center._id}><td>{center.examinationCenter}</td><td>{center.examinationCenterCode || "-"}</td><td>{center.alreadyAssigned || 0}</td><td>{center.totalRooms || 0}</td><td><button type="button" className="primary" disabled={busy} onClick={() => initiate(center._id)}>Assign</button></td></tr>) : <tr><td colSpan="5" style={{ textAlign: "center" }}>No examination centers found.</td></tr>}
    </tbody></table></div>
    {result && <div style={{ marginTop: 22, padding: 16, background: "#f8fafc", borderRadius: 10 }}><h3 style={{ marginTop: 0 }}>Allocation Summary</h3><p>Eligible students: <b>{result.totalEligible}</b> · Newly assigned: <b>{result.totalAssigned}</b> · Already assigned: <b>{result.totalAlreadyAssigned}</b> · Capacity per room: <b>{result.roomCapacity}</b></p></div>}
  </section></AdminShell>;
}
