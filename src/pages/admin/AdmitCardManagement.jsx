import { useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

const EMPTY_SCHEDULE = { examinationLevel: "L1", examType: "MB", examDate: "", districtId: "" };

export default function AdmitCardManagement({ mode = "all" }) {
  const [districts, setDistricts] = useState([]);
  const [generationBlocks, setGenerationBlocks] = useState([]);
  const [filterBlocks, setFilterBlocks] = useState([]);
  const [schools, setSchools] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [cards, setCards] = useState([]);
  const [editingScheduleId, setEditingScheduleId] = useState("");
  const [schedule, setSchedule] = useState(EMPTY_SCHEDULE);
  const [generation, setGeneration] = useState({ examinationLevel: "L1", examType: "MB", districtId: "ALL", blockId: "ALL" });
  const [filters, setFilters] = useState({ districtId: "ALL", blockId: "ALL", schoolId: "ALL", examType: "ALL" });
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [d, s] = await Promise.all([api.get("/regions/districts"), api.get("/admin/admit-cards/schedules")]);
    setDistricts(unwrap(d) || []);
    setSchedules(unwrap(s) || []);
    await loadCards();
  };
  const loadCards = async (current = filters) => {
    const params = {};
    if (current.examType !== "ALL") params.examType = current.examType;
    if (current.districtId !== "ALL") params.districtId = current.districtId;
    if (current.blockId !== "ALL") params.blockId = current.blockId;
    if (current.schoolId !== "ALL") params.schoolId = current.schoolId;
    const c = await api.get("/admin/admit-cards", { params });
    setCards(unwrap(c) || []);
    setSelected([]);
  };
  useEffect(() => { load().catch(e => setError(e.response?.data?.message || "Unable to load data")); }, []);
  useEffect(() => {
    if (generation.districtId === "ALL") { setGenerationBlocks([]); return; }
    api.get("/regions/blocks", { params: { districtId: generation.districtId } })
      .then(r => setGenerationBlocks(unwrap(r) || [])).catch(() => setGenerationBlocks([]));
  }, [generation.districtId]);
  useEffect(() => {
    if (filters.districtId === "ALL") { setFilterBlocks([]); setSchools([]); return; }
    api.get("/regions/blocks", { params: { districtId: filters.districtId } })
      .then(r => setFilterBlocks(unwrap(r) || [])).catch(() => setFilterBlocks([]));
  }, [filters.districtId]);
  useEffect(() => {
    if (filters.districtId === "ALL") { setSchools([]); return; }
    api.get("/regions/schools", { params: { districtId: filters.districtId, ...(filters.blockId !== "ALL" ? { blockId: filters.blockId } : {}) } })
      .then(r => setSchools(unwrap(r) || [])).catch(() => setSchools([]));
  }, [filters.districtId, filters.blockId]);
  useEffect(() => { loadCards(filters).catch(e => setError(e.response?.data?.message || "Unable to load admit cards")); }, [filters]);

  const saveSchedule = async (e) => {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (editingScheduleId) await api.patch(`/admin/admit-cards/schedules/${editingScheduleId}`, schedule);
      else await api.post("/admin/admit-cards/schedules", schedule);
      setMessage(editingScheduleId ? "Examination schedule updated." : "Examination schedule saved.");
      setEditingScheduleId(""); setSchedule(EMPTY_SCHEDULE); await load();
    } catch (e) { setError(e.response?.data?.message || "Unable to save schedule"); }
    finally { setBusy(false); }
  };
  const generate = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const r = await api.post("/admin/admit-cards/generate", generation);
      const result = unwrap(r) || {};
      setMessage(`Generation complete. Created: ${result.created || 0}, reassigned/updated: ${result.updated || 0}, skipped: ${result.skipped || 0}, verified students checked: ${result.totalVerifiedStudents || 0}.`);
      await loadCards(filters);
    } catch (e) { setError(e.response?.data?.message || "Unable to generate admit cards"); }
    finally { setBusy(false); }
  };
  const exportExcel = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const params = {};
      if (filters.examType !== "ALL") params.examType = filters.examType;
      if (filters.districtId !== "ALL") params.districtId = filters.districtId;
      if (filters.blockId !== "ALL") params.blockId = filters.blockId;
      if (filters.schoolId !== "ALL") params.schoolId = filters.schoolId;
      const response = await api.get("/admin/admit-cards/export", { params, responseType: "blob" });
      const blob = new Blob([response.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "generated-admit-cards-report.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setMessage("Generated admit-card Excel report downloaded.");
    } catch (e) {
      setError(e.response?.data?.message || "Unable to export admit-card report");
    } finally { setBusy(false); }
  };

  const removeSchedule = async (id) => {
    if (!window.confirm("Delete this examination schedule?")) return;
    try { await api.delete(`/admin/admit-cards/schedules/${id}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Unable to delete schedule"); }
  };
  const removeCard = async (id) => {
    if (!window.confirm("Delete this complete admit-card document?")) return;
    try { await api.delete(`/admin/admit-cards/${id}`); setMessage("Admit card deleted."); await loadCards(filters); }
    catch (e) { setError(e.response?.data?.message || "Unable to delete admit card"); }
  };
  const bulkDelete = async () => {
    if (!selected.length || !window.confirm(`Delete ${selected.length} selected admit card(s) permanently?`)) return;
    try {
      const r = await api.delete("/admin/admit-cards/bulk", { data: { ids: selected } });
      setMessage(`${unwrap(r)?.deletedCount || selected.length} admit card(s) deleted.`);
      await loadCards(filters);
    } catch (e) { setError(e.response?.data?.message || "Unable to delete selected admit cards"); }
  };
  const allSelected = cards.length > 0 && selected.length === cards.length;
  const scheduleSection = mode === "all" || mode === "schedules";
  const cardsSection = mode === "all" || mode === "cards";

  return <AdminShell><section className="dashboard">
    <div className="dash-head"><div><div className="eyebrow">ADMINISTRATION</div><h2>{mode === "schedules" ? "Examination Schedules" : "Admit Card Management"}</h2><p>Manage examination schedules and student admit cards independently.</p></div></div>
    {error && <div className="error">{error}</div>}{message && <div className="success-message">{message}</div>}
    {scheduleSection && <form className="panel" onSubmit={saveSchedule}>
      <h3>Examination Schedules</h3><div className="form-grid">
        <label className="field"><span>Examination Level *</span><select value={schedule.examinationLevel} onChange={e=>setSchedule({...schedule,examinationLevel:e.target.value})}><option value="L1">L1</option><option value="L2">L2</option><option value="L3">L3</option></select></label>
        <label className="field"><span>Exam Type *</span><select value={schedule.examType} onChange={e=>setSchedule({...schedule,examType:e.target.value})}><option>MB</option><option>HS100</option></select></label>
        <label className="field"><span>Exam Date *</span><input type="date" required value={schedule.examDate} onChange={e=>setSchedule({...schedule,examDate:e.target.value})}/></label>
        <label className="field"><span>District *</span><select required value={schedule.districtId} onChange={e=>setSchedule({...schedule,districtId:e.target.value})}><option value="">Select District</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
      </div><button className="primary" disabled={busy || !schedule.examDate || !schedule.districtId}>{editingScheduleId ? "Update Schedule" : "Save Schedule"}</button> {editingScheduleId && <button type="button" className="secondary" onClick={()=>{setEditingScheduleId("");setSchedule(EMPTY_SCHEDULE);}}>Cancel Edit</button>}
      <div className="table-wrap" style={{marginTop:18}}><table><thead><tr><th>Level</th><th>Type</th><th>Date</th><th>District</th><th>Action</th></tr></thead><tbody>
        {schedules.map(s=><tr key={s._id}><td>{s.examinationLevel}</td><td>{s.examType}</td><td>{s.examDate ? new Date(s.examDate).toLocaleDateString("en-IN") : "-"}</td><td>{s.districtId?.districtName || "-"}</td><td><button type="button" className="secondary" onClick={()=>{setEditingScheduleId(s._id);setSchedule({examinationLevel:s.examinationLevel,examType:s.examType,examDate:s.examDate ? new Date(s.examDate).toISOString().slice(0,10) : "",districtId:s.districtId?._id || ""});}}>Edit</button> <button type="button" className="secondary" onClick={()=>removeSchedule(s._id)}>Delete</button></td></tr>)}
        {!schedules.length && <tr><td colSpan="5">No schedules created yet.</td></tr>}
      </tbody></table></div>
    </form>}
    {cardsSection && <>
      <div className="panel"><h3>Generate Admit Cards</h3><p>Only verified students are considered. Student's own registered district and block are saved in the admit-card record; center allocation follows the Revised Allocation rules, including preferred-school priority, +50 center clearance, and same-block overflow balancing.</p>
        <div className="form-grid">
          <label className="field"><span>Examination Level</span><select value={generation.examinationLevel} onChange={e=>setGeneration({...generation,examinationLevel:e.target.value})}><option value="L1">L1</option><option value="L2">L2</option><option value="L3">L3</option></select></label>
          <label className="field"><span>Exam Type</span><select value={generation.examType} onChange={e=>setGeneration({...generation,examType:e.target.value})}><option>MB</option><option>HS100</option></select></label>
          <label className="field"><span>District</span><select value={generation.districtId} onChange={e=>setGeneration({...generation,districtId:e.target.value,blockId:"ALL"})}><option value="ALL">All Districts</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
          <label className="field"><span>Block</span><select value={generation.blockId} disabled={generation.districtId==="ALL"} onChange={e=>setGeneration({...generation,blockId:e.target.value})}><option value="ALL">All Blocks</option>{generationBlocks.map(b=><option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
        </div><button className="primary" disabled={busy} onClick={generate}>{busy ? "Processing..." : "Generate Admit Cards"}</button>
      </div>
      <div className="panel"><h3>Generated Admit Cards (latest 5,000)</h3>
        <div className="form-grid" style={{marginBottom:16}}>
          <label className="field"><span>Filter District</span><select value={filters.districtId} onChange={e=>setFilters({...filters,districtId:e.target.value,blockId:"ALL",schoolId:"ALL"})}><option value="ALL">All Districts</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
          <label className="field"><span>Filter Block</span><select value={filters.blockId} disabled={filters.districtId==="ALL"} onChange={e=>setFilters({...filters,blockId:e.target.value,schoolId:"ALL"})}><option value="ALL">All Blocks</option>{filterBlocks.map(b=><option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
          <label className="field"><span>Filter School</span><select value={filters.schoolId} disabled={filters.districtId==="ALL"} onChange={e=>setFilters({...filters,schoolId:e.target.value})}><option value="ALL">All Schools</option>{schools.map(sc=><option key={sc._id} value={sc._id}>{sc.schoolName}</option>)}</select></label>
          <label className="field"><span>Exam Type</span><select value={filters.examType} onChange={e=>setFilters({...filters,examType:e.target.value})}><option value="ALL">All Exam Types</option><option value="MB">MB</option><option value="HS100">HS100</option></select></label>
        </div>
        <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:12,flexWrap:"wrap"}}><button type="button" className="secondary" disabled={!selected.length} onClick={bulkDelete}>Delete Selected ({selected.length})</button><button type="button" className="secondary" disabled={busy || !cards.length} onClick={exportExcel}>Export Excel</button><button type="button" className="secondary" onClick={()=>loadCards(filters)}>Refresh</button></div>
        <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Select all" checked={allSelected} onChange={e=>setSelected(e.target.checked ? cards.map(c=>c._id) : [])}/></th><th>Roll Number</th><th>Student</th><th>SRN</th><th>School</th><th>Exam</th><th>District</th><th>Block</th><th>Center</th><th>Exam Date</th><th>Downloaded</th><th>Action</th></tr></thead><tbody>
          {cards.map(c=><tr key={c._id}><td><input type="checkbox" checked={selected.includes(c._id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,c._id]:prev.filter(id=>id!==c._id))}/></td><td>{c.l1RollNumber}</td><td>{c.studentId?.name || "-"}</td><td>{c.studentId?.studentSrn || "-"}</td><td>{c.studentId?.schoolName || "-"}</td><td>{c.examType}</td><td>{c.L1ExaminationDistrict?.districtName || "-"}</td><td>{c.L1ExaminationBlock?.blockName || "-"}</td><td>{c.L1ExaminationCenter?.examinationCenter || "-"}</td><td>{c.L1ExaminationDate ? new Date(c.L1ExaminationDate).toLocaleDateString("en-IN") : "-"}</td><td>{c.L1AdmitCardDownloaded ? "Yes" : "No"}</td><td><button type="button" className="secondary" onClick={()=>removeCard(c._id)}>Delete</button></td></tr>)}
          {!cards.length && <tr><td colSpan="12">No admit cards generated yet.</td></tr>}
        </tbody></table></div>
      </div>
    </>}
  </section></AdminShell>;
}
