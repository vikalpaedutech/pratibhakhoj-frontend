import { useEffect, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

const initial = { examType: "HS100", districtId: "", blockId: "", schoolId: "", search: "" };
export default function StudentAdmitCard() {
  const [draft, setDraft] = useState(initial);
  const [applied, setApplied] = useState(initial);
  const [districts, setDistricts] = useState([]), [blocks, setBlocks] = useState([]), [schools, setSchools] = useState([]);
  const [rows, setRows] = useState([]), [page, setPage] = useState(1), [total, setTotal] = useState(0), [centers, setCenters] = useState({});
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { api.get("/regions/districts").then(r => setDistricts(unwrap(r) || [])).catch(() => {}); }, []);
  useEffect(() => { if (!draft.districtId) { setBlocks([]); return; } api.get("/regions/blocks", { params: { districtId: draft.districtId } }).then(r => setBlocks(unwrap(r) || [])).catch(() => setBlocks([])); }, [draft.districtId]);
  useEffect(() => { if (!draft.blockId) { setSchools([]); return; } api.get("/regions/schools", { params: { districtId: draft.districtId, blockId: draft.blockId } }).then(r => setSchools(unwrap(r) || [])).catch(() => setSchools([])); }, [draft.blockId, draft.districtId]);
  const load = async (p = page, f = applied) => { setBusy(true); setError(""); try { const r = await api.get("/admin/admit-cards/student-assignments", { params: { ...f, page: p, limit: 100 } }); const d = unwrap(r) || {}; setRows(d.rows || []); setTotal(d.total || 0); setPage(d.page || p); } catch (e) { setError(e.response?.data?.message || "Unable to load student assignments"); } finally { setBusy(false); } };
  useEffect(() => { load(1, initial); }, []);
  const submit = (e) => { e.preventDefault(); setApplied({ ...draft }); load(1, { ...draft }); };
  const clear = () => { setDraft(initial); setApplied(initial); load(1, initial); };
  const centersFor = async (row) => { const key = String(row._id); if (centers[key]) return; try { const r = await api.get("/admin/admit-cards/student-assignments/centers", { params: { blockId: row.blockDistrictId?._id, examType: row.examType } }); setCenters(prev => ({ ...prev, [key]: unwrap(r) || [] })); } catch (e) { setError(e.response?.data?.message || "Unable to load centers"); } };
  const changeCenter = async (row, centerId) => { if (!centerId || centerId === String(row.admitCard?.L1ExaminationCenter?._id || "")) return; try { await api.patch(`/admin/admit-cards/student-assignments/${row._id}/center`, { centerId }); setMessage(`Center updated for ${row.name}.`); await load(page, applied); } catch (e) { setError(e.response?.data?.message || "Unable to update center"); } };
  return <AdminShell><section className="dashboard"><div className="dash-head"><div><div className="eyebrow">ADMINISTRATION</div><h2>Student Admit Card</h2><p>Search students and change their assigned examination center within the same block.</p></div></div>
    {error && <div className="error">{error}</div>}{message && <div className="success-message">{message}</div>}
    <form className="panel" onSubmit={submit}><div className="form-grid">
      <label className="field"><span>Exam Type</span><select value={draft.examType} onChange={e=>setDraft({...draft,examType:e.target.value})}><option value="MB">Mission Buniyaad</option><option value="HS100">Haryana Super 100</option></select></label>
      <label className="field"><span>District</span><select value={draft.districtId} onChange={e=>setDraft({...draft,districtId:e.target.value,blockId:"",schoolId:""})}><option value="">All Districts</option>{districts.map(x=><option key={x._id} value={x._id}>{x.districtName}</option>)}</select></label>
      <label className="field"><span>Block</span><select value={draft.blockId} onChange={e=>setDraft({...draft,blockId:e.target.value,schoolId:""})}><option value="">All Blocks</option>{blocks.map(x=><option key={x._id} value={x._id}>{x.blockName}</option>)}</select></label>
      <label className="field"><span>School</span><select value={draft.schoolId} onChange={e=>setDraft({...draft,schoolId:e.target.value})}><option value="">All Schools</option>{schools.map(x=><option key={x._id} value={x._id}>{x.schoolName}</option>)}</select></label>
      <label className="field"><span>SRN / Student / Father Name (regex)</span><input value={draft.search} onChange={e=>setDraft({...draft,search:e.target.value})} placeholder="Search SRN or name" /></label>
    </div><button className="primary" disabled={busy}>Submit</button> <button type="button" className="secondary" onClick={clear}>Clear Filter</button></form>
    <div className="panel"><div className="table-wrap"><table><thead><tr><th>#</th><th>District</th><th>Block</th><th>School</th><th>SRN</th><th>Name</th><th>Father</th><th>Assigned Center</th><th>Action</th></tr></thead><tbody>
      {rows.map((r,i)=><tr key={r._id}><td>{(page-1)*100+i+1}</td><td>{r.districtId?.districtName || "-"}</td><td>{r.blockDistrictId?.blockName || "-"}</td><td>{r.schoolDistrictId?.schoolName || "-"}</td><td>{r.studentSrn}</td><td>{r.name}</td><td>{r.fatherName}</td><td>{r.admitCard?.L1ExaminationCenter?.examinationCenter || "Not allocated"}</td><td>{r.admitCard ? <><select style={{maxWidth:220}} defaultValue={r.admitCard.L1ExaminationCenter?._id || ""} onFocus={()=>centersFor(r)} onChange={e=>changeCenter(r,e.target.value)}><option value="">Select center</option>{(centers[String(r._id)] || []).map(c=><option key={c._id} value={c._id}>{c.examinationCenter}</option>)}</select></> : "No admit card"}</td></tr>)}
      {!rows.length && <tr><td colSpan="9">No students found.</td></tr>}
    </tbody></table></div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:14}}><span>Total: {total} · Page {page} of {Math.max(1,Math.ceil(total/100))}</span><div><button className="secondary" disabled={busy||page<=1} onClick={()=>load(page-1)}>Previous</button> <button className="secondary" disabled={busy||page>=Math.ceil(total/100)} onClick={()=>load(page+1)}>Next</button></div></div></div>
  </section></AdminShell>;
}
