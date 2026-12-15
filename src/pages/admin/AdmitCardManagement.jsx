import { useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

const EMPTY_SCHEDULE = { examinationLevel: "L1", examType: "MB", examDate: "", districtId: "", reportingTime: "", examTime: "" };

export default function AdmitCardManagement({ mode = "all" }) {
  const [districts, setDistricts] = useState([]);
  const [generationBlocks, setGenerationBlocks] = useState([]);
  const [filterBlocks, setFilterBlocks] = useState([]);
  const [schools, setSchools] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [cards, setCards] = useState([]);
  const [editingScheduleId, setEditingScheduleId] = useState("");
  const [schedule, setSchedule] = useState(EMPTY_SCHEDULE);
  const [generation, setGeneration] = useState({ examinationLevel: "L1", examType: "MB", districtId: "ALL", blockId: "ALL", allocationStatus: "ALL" });
  const [filters, setFilters] = useState({ districtId: "ALL", blockId: "ALL", schoolId: "ALL", examType: "ALL", allocationStatus: "ALLOCATED" });
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(null);
  const [failureReportJobId, setFailureReportJobId] = useState("");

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
    if (current.allocationStatus === "NOT_ALLOCATED") params.allocationStatus = "NOT_ALLOCATED";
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
    setBusy(true); setError(""); setMessage(""); setGenerationProgress(null); setFailureReportJobId("");
    const progressJobId = (globalThis.crypto?.randomUUID?.() || `generation-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    setFailureReportJobId(progressJobId);
    let polling = true;
    const pollProgress = async () => {
      while (polling) {
        try {
          const response = await api.get(`/admin/admit-cards/generate-progress/${progressJobId}`);
          const progress = unwrap(response);
          if (progress) setGenerationProgress(progress);
          if (progress?.status === "completed" || progress?.status === "failed") return progress;
        } catch (_error) {
          // The background job may not be visible until its first DB operation completes.
        }
        await new Promise(resolve => setTimeout(resolve, 900));
      }
      return null;
    };
    const progressPromise = pollProgress();
    try {
      await api.post("/admin/admit-cards/generate", { ...generation, progressJobId });
      setMessage("Admit card generation started. Live progress will update below.");
      const finalProgress = await progressPromise;
      if (finalProgress?.status === "failed") {
        setError(finalProgress.error || "Admit card generation failed.");
      } else if (finalProgress?.status === "completed") {
        setMessage(`Generation complete. Total registrations: ${finalProgress.totalRegistrations || 0}, created: ${finalProgress.created || 0}, reassigned/updated: ${finalProgress.updated || 0}, skipped: ${finalProgress.skipped || 0}, failed: ${finalProgress.failed || 0}.`);
      }
      await loadCards(filters);
    } catch (e) {
      polling = false;
      setError(e.response?.data?.message || "Unable to start admit card generation");
    } finally {
      polling = false;
      setBusy(false);
    }
  };
  const downloadGenerationFailures = async () => {
    if (!failureReportJobId) return;
    try {
      const response = await api.get(`/admin/admit-cards/generate-failures/${failureReportJobId}`, { responseType: "blob" });
      const blob = new Blob([response.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "admit-card-generation-failures.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.response?.data?.message || "Unable to download failed-entry report");
    }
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
      // Revoke after the browser has started processing the download.
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      setMessage("Generated admit-card Excel report downloaded.");
    } catch (e) {
      let errorMessage = e.response?.data?.message;
      // Axios receives error responses as Blob when responseType is "blob".
      // Decode JSON error payloads so the actual backend message is visible.
      if (!errorMessage && e.response?.data instanceof Blob) {
        try {
          const errorText = await e.response.data.text();
          const errorPayload = JSON.parse(errorText);
          errorMessage = errorPayload?.message || errorPayload?.error;
        } catch {
          errorMessage = "";
        }
      }
      setError(errorMessage || "Unable to export admit-card report");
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
        <label className="field"><span>District *</span><select required value={schedule.districtId} onChange={e=>setSchedule({...schedule,districtId:e.target.value})}><option value="">Select District</option><option value="ALL" disabled={!!editingScheduleId}>Select All Districts</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
        <label className="field"><span>Reporting Time</span><input type="text" value={schedule.reportingTime} onChange={e=>setSchedule({...schedule,reportingTime:e.target.value})} placeholder="e.g. 11:00 AM" /></label>
        <label className="field"><span>Exam Time</span><input type="text" value={schedule.examTime} onChange={e=>setSchedule({...schedule,examTime:e.target.value})} placeholder="e.g. 12:00 PM to 02:00 PM (2 Hours)" /></label>
      </div><button className="primary" disabled={busy || !schedule.examDate || !schedule.districtId}>{editingScheduleId ? "Update Schedule" : "Save Schedule"}</button> {editingScheduleId && <button type="button" className="secondary" onClick={()=>{setEditingScheduleId("");setSchedule(EMPTY_SCHEDULE);}}>Cancel Edit</button>}
      <div className="table-wrap" style={{marginTop:18}}><table><thead><tr><th>Level</th><th>Type</th><th>Date</th><th>District</th><th>Reporting Time</th><th>Exam Time</th><th>Action</th></tr></thead><tbody>
        {schedules.map(s=><tr key={s._id}><td>{s.examinationLevel}</td><td>{s.examType}</td><td>{s.examDate ? new Date(s.examDate).toLocaleDateString("en-IN") : "-"}</td><td>{s.districtId?.districtName || "-"}</td><td>{s.reportingTime || "-"}</td><td>{s.examTime || "-"}</td><td><button type="button" className="secondary" onClick={()=>{setEditingScheduleId(s._id);setSchedule({examinationLevel:s.examinationLevel,examType:s.examType,examDate:s.examDate ? new Date(s.examDate).toISOString().slice(0,10) : "",districtId:s.districtId?._id || "",reportingTime:s.reportingTime || "",examTime:s.examTime || ""});}}>Edit</button> <button type="button" className="secondary" onClick={()=>removeSchedule(s._id)}>Delete</button></td></tr>)}
        {!schedules.length && <tr><td colSpan="7">No schedules created yet.</td></tr>}
      </tbody></table></div>
    </form>}
    {cardsSection && <>
      <div className="panel"><h3>Generate Admit Cards</h3><p>Active students in the selected scope are considered. Student's own registered district and block are saved in the admit-card record; center allocation follows the Revised Allocation school-wise grouping and least-loaded-center rules.</p>
        <div className="form-grid">
          <label className="field"><span>Examination Level</span><select value={generation.examinationLevel} onChange={e=>setGeneration({...generation,examinationLevel:e.target.value})}><option value="L1">L1</option><option value="L2">L2</option><option value="L3">L3</option></select></label>
          <label className="field"><span>Exam Type</span><select value={generation.examType} onChange={e=>setGeneration({...generation,examType:e.target.value})}><option>MB</option><option>HS100</option></select></label>\n          <label className="field"><span>Admit Card Status</span><select value={generation.allocationStatus} onChange={e=>setGeneration({...generation,allocationStatus:e.target.value})}><option value="ALL">All Students</option><option value="NOT_ALLOCATED">Not Allocated</option></select></label>
          <label className="field"><span>District</span><select value={generation.districtId} onChange={e=>setGeneration({...generation,districtId:e.target.value,blockId:"ALL"})}><option value="ALL">All Districts</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
          <label className="field"><span>Block</span><select value={generation.blockId} disabled={generation.districtId==="ALL"} onChange={e=>setGeneration({...generation,blockId:e.target.value})}><option value="ALL">All Blocks</option>{generationBlocks.map(b=><option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
        </div><button className="primary" disabled={busy} onClick={generate}>{busy ? "Processing..." : "Generate Admit Cards"}</button>
        {generationProgress && <div className="panel" style={{marginTop:14, padding:14}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:8}}>
            <strong>{generationProgress.status === "completed" ? "Generation completed" : "Generating admit cards..."}</strong>
            <span>{generationProgress.processed || 0} / {generationProgress.totalRegistrations || 0} registrations processed</span>
          </div>
          <div style={{height:10,background:"#e5e7eb",borderRadius:8,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${generationProgress.totalRegistrations ? Math.min(100, ((generationProgress.processed || 0) / generationProgress.totalRegistrations) * 100) : 0}%`,background:"#2563eb",transition:"width .25s"}} />
          </div>
          <div style={{display:"flex",gap:16,flexWrap:"wrap",marginTop:10}}>
            <span>Total registrations: <strong>{generationProgress.totalRegistrations || 0}</strong></span>
            <span>Created: <strong>{generationProgress.created || 0}</strong></span>
            <span>Updated: <strong>{generationProgress.updated || 0}</strong></span>
            <span>Skipped: <strong>{generationProgress.skipped || 0}</strong></span>
            <span>Failed: <strong>{generationProgress.failed || 0}</strong></span>
          </div>
          {!!generationProgress.districts?.length && <div className="table-wrap" style={{marginTop:12}}>
            <table><thead><tr><th>District</th><th>Total Registrations</th><th>Processed</th><th>Admit Cards Allocated</th><th>Failed</th></tr></thead>
              <tbody>{generationProgress.districts.map(d=><tr key={d.districtId}><td>{d.districtName}</td><td>{d.total}</td><td>{d.processed}</td><td>{d.allocated}</td><td>{d.failed}</td></tr>)}</tbody>
            </table>
          </div>}
          {!!generationProgress.failed && ["completed", "failed"].includes(generationProgress.status) && failureReportJobId && <button type="button" className="secondary" style={{marginTop:12}} onClick={downloadGenerationFailures}>Download Failed Entries Excel</button>}
        </div>}
      </div>
      <div className="panel"><h3>Generated Admit Cards (latest 5,000)</h3>
        <div className="form-grid" style={{marginBottom:16}}>
          <label className="field"><span>Filter District</span><select value={filters.districtId} onChange={e=>setFilters({...filters,districtId:e.target.value,blockId:"ALL",schoolId:"ALL"})}><option value="ALL">All Districts</option>{districts.map(d=><option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
          <label className="field"><span>Filter Block</span><select value={filters.blockId} disabled={filters.districtId==="ALL"} onChange={e=>setFilters({...filters,blockId:e.target.value,schoolId:"ALL"})}><option value="ALL">All Blocks</option>{filterBlocks.map(b=><option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
          <label className="field"><span>Filter School</span><select value={filters.schoolId} disabled={filters.districtId==="ALL"} onChange={e=>setFilters({...filters,schoolId:e.target.value})}><option value="ALL">All Schools</option>{schools.map(sc=><option key={sc._id} value={sc._id}>{sc.schoolName}</option>)}</select></label>
          <label className="field"><span>Exam Type</span><select value={filters.examType} onChange={e=>setFilters({...filters,examType:e.target.value})}><option value="ALL">All Exam Types</option><option value="MB">MB</option><option value="HS100">HS100</option></select></label>
          <label className="field"><span>Admit Card Status</span><select value={filters.allocationStatus} onChange={e=>setFilters({...filters,allocationStatus:e.target.value})}><option value="ALLOCATED">Allocated</option><option value="NOT_ALLOCATED">Not Allocated</option></select></label>
        </div>
        <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:12,flexWrap:"wrap"}}><strong>Students Count: {cards.length}</strong><button type="button" className="secondary" disabled={!selected.length} onClick={bulkDelete}>Delete Selected ({selected.length})</button><button type="button" className="secondary" disabled={busy || !cards.length} onClick={exportExcel}>Export Excel</button><button type="button" className="secondary" onClick={()=>loadCards(filters)}>Refresh</button></div>
        <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Select all" checked={allSelected} onChange={e=>setSelected(e.target.checked ? cards.map(c=>c._id) : [])}/></th><th>Roll Number</th><th>Student</th><th>SRN</th><th>School</th><th>Exam</th><th>District</th><th>Block</th><th>Center</th><th>Exam Date</th><th>Downloaded</th><th>Action</th></tr></thead><tbody>
          {cards.map(c=><tr key={c._id}><td>{filters.allocationStatus==="NOT_ALLOCATED" ? "—" : <input type="checkbox" checked={selected.includes(c._id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,c._id]:prev.filter(id=>id!==c._id))}/>}</td><td>{c.l1RollNumber || "-"}</td><td>{c.studentId?.name || "-"}</td><td>{c.studentId?.studentSrn || "-"}</td><td>{c.studentId?.schoolName || "-"}</td><td>{c.examType}</td><td>{c.L1ExaminationDistrict?.districtName || "-"}</td><td>{c.L1ExaminationBlock?.blockName || "-"}</td><td>{c.L1ExaminationCenter?.examinationCenter || (filters.allocationStatus==="NOT_ALLOCATED" ? "Not allocated" : "-")}</td><td>{c.L1ExaminationDate ? new Date(c.L1ExaminationDate).toLocaleDateString("en-IN") : "-"}</td><td>{c.L1AdmitCardDownloaded ? "Yes" : "No"}</td><td>{filters.allocationStatus==="NOT_ALLOCATED" ? "Not generated" : <button type="button" className="secondary" onClick={()=>removeCard(c._id)}>Delete</button>}</td></tr>)}
          {!cards.length && <tr><td colSpan="12">No admit cards generated yet.</td></tr>}
        </tbody></table></div>
      </div>
    </>}
  </section></AdminShell>;
}
