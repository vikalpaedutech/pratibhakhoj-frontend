import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import OfficialShell from "../components/OfficialShell";
import { api, unwrap, API_BASE_URL } from "../api/client";
import SearchableSelect from "../components/SearchableSelect";

const EXAMS = {
  MB: { label: "Mission Buniyaad", classOfStudent: 8 },
  HS100: { label: "Haryana Super 100", classOfStudent: 10 },
};

function allowed(items, access, level) {
  if (!access.length || access.some((item) => item.scope === "global")) return items;
  return items.filter((item) => access.some((rule) => {
    if (level === "district") return String(rule.districtId) === String(item._id) && ["district", "block", "school"].includes(rule.scope);
    const districtOk = String(rule.districtId) === String(item.districtId);
    const blockOk = String(rule.blockId) === String(item.blockId || item._id);
    if (level === "block") return (rule.scope === "district" && districtOk) || (rule.scope === "block" && districtOk && String(rule.blockId) === String(item._id)) || (rule.scope === "school" && districtOk && String(rule.blockId) === String(item._id));
    return (rule.scope === "district" && districtOk) || (rule.scope === "block" && districtOk && blockOk) || (rule.scope === "school" && String(rule.schoolId) === String(item._id));
  }));
}

export default function Level1Dashboard() {
  const { examType = "MB" } = useParams();
  const exam = EXAMS[examType] || EXAMS.MB;
  const [students, setStudents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 100, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [schools, setSchools] = useState([]);
  const [access, setAccess] = useState([]);
  const [filters, setFilters] = useState({ search: "", districtId: "", blockId: "", schoolId: "" });
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [bulkAckLoading, setBulkAckLoading] = useState(false);
  const [bulkAdmitLoading, setBulkAdmitLoading] = useState(false);
  const [error, setError] = useState("");
  const [admitCardLive, setAdmitCardLive] = useState(false);

  const visibleDistricts = useMemo(() => allowed(districts, access, "district"), [districts, access]);
  const visibleBlocks = useMemo(() => allowed(blocks, access, "block"), [blocks, access]);
  const visibleSchools = useMemo(() => allowed(schools, access, "school"), [schools, access]);

  const load = async (requestedPage = page) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ examType, classOfStudent: String(exam.classOfStudent), limit: "100", page: String(requestedPage) });
      if (filters.search) params.set("search", filters.search);
      if (filters.districtId) params.set("districtId", filters.districtId);
      if (filters.blockId) params.set("blockDistrictId", filters.blockId);
      if (filters.schoolId) params.set("schoolDistrictId", filters.schoolId);
      const data = unwrap(await api.get(`/students?${params.toString()}`));
      setStudents(data.students || []);
      setPagination(data.pagination || { page: requestedPage, limit: 100, total: (data.students || []).length, totalPages: 1 });
      setSelected(new Set());
    } catch (e) {
      setError(e.response?.data?.message || "Unable to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { api.get("/exam-controller/public").then((r) => setAdmitCardLive(unwrap(r)?.admitCardControls?.[examType]?.enabled === true)).catch(() => setAdmitCardLive(false)); }, [examType]);

  useEffect(() => {
    Promise.all([
      api.get("/regions/my-districts"),
      api.get("/regions/my-access"),
    ]).then(([d, a]) => {
      setDistricts(Array.isArray(unwrap(d)) ? unwrap(d) : []);
      setAccess(Array.isArray(unwrap(a)) ? unwrap(a) : []);
    }).catch((e) => setError(e.response?.data?.message || "Unable to load region access."));
  }, []);

  useEffect(() => { load(page); }, [examType, page]);

  useEffect(() => {
    if (!filters.districtId) {
      setBlocks([]);
      setSchools([]);
      return;
    }
    api.get(`/regions/my-blocks?districtId=${filters.districtId}`).then((r) => setBlocks(Array.isArray(unwrap(r)) ? unwrap(r) : [])).catch(() => setBlocks([]));
  }, [filters.districtId]);

  useEffect(() => {
    if (!filters.blockId || !filters.districtId) {
      setSchools([]);
      return;
    }
    api.get(`/regions/my-schools?districtId=${filters.districtId}&blockId=${filters.blockId}`).then((r) => setSchools(Array.isArray(unwrap(r)) ? unwrap(r) : [])).catch(() => setSchools([]));
  }, [filters.blockId, filters.districtId]);

  const applySearch = () => {
    if (page !== 1) setPage(1);
    else load(1);
  };

  const allSelected = students.length > 0 && students.every((s) => selected.has(String(s._id)));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(students.map((s) => String(s._id))));
  const toggleOne = (id) => setSelected((old) => { const next = new Set(old); const key = String(id); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const bulkAck = async () => {
    if (!selected.size || bulkAckLoading) return;
    setBulkAckLoading(true); setError("");
    try {
      const response = await api.post("/students/bulk/acknowledgements", { studentIds: [...selected], examType }, { responseType: "blob", timeout: 120000 });
      const url = URL.createObjectURL(response.data);
      const a = document.createElement("a"); a.href = url; a.download = `${examType}-student_acknowledgements.zip`; a.click(); URL.revokeObjectURL(url);
    } catch (e) {
      let message = "Unable to download acknowledgements.";
      if (e.response?.data instanceof Blob) { try { const payload = JSON.parse(await e.response.data.text()); message = payload.message || message; } catch {} }
      else message = e.response?.data?.message || message;
      setError(message);
    } finally { setBulkAckLoading(false); }
  };


  const bulkAdmit = async () => {
    if (!["MB", "HS100"].includes(examType) || !selected.size || bulkAdmitLoading) return;
    setBulkAdmitLoading(true);
    setError("");
    try {
      const response = await api.post(
        "/students/bulk/admit-cards",
        { studentIds: [...selected], examType },
        { responseType: "blob", timeout: 120000 }
      );
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${examType}_L1_Admit_Cards.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      let message = "Unable to download L1 admit cards.";
      if (e.response?.data instanceof Blob) {
        try { const payload = JSON.parse(await e.response.data.text()); message = payload.message || message; } catch {}
      } else message = e.response?.data?.message || message;
      setError(message);
    } finally { setBulkAdmitLoading(false); }
  };

  return (
    <OfficialShell>
      <section className="official-dashboard level1-dashboard">
        <div className="level1-panel">
          <div className="level1-toolbar-head">
            <div>
              <div className="eyebrow">{exam.label.toUpperCase()}</div>
              <h1>{exam.label} Dashboard</h1>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="primary" onClick={bulkAck} disabled={!selected.size || bulkAckLoading}>{bulkAckLoading ? <><span className="button-spinner" aria-hidden="true" />Preparing slips…</> : "Download All Slip"}</button>
              {["MB", "HS100"].includes(examType) && (
                <button className="secondary" onClick={bulkAdmit} disabled={!selected.size || bulkAdmitLoading}>{bulkAdmitLoading ? <><span className="button-spinner" aria-hidden="true" />Preparing admit cards…</> : "Download All Admit"}</button>
              )}
            </div>
          </div>

          <div className="level1-filters">
            <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Search name, SRN, father" />
            <SearchableSelect value={filters.districtId} onChange={(e) => setFilters({ ...filters, districtId: e.target.value, blockId: "", schoolId: "" })}>
              <option value="">District</option>
              {visibleDistricts.map((d) => <option key={d._id} value={d._id}>{d.districtName}</option>)}
            </SearchableSelect>
            <SearchableSelect value={filters.blockId} disabled={!filters.districtId} onChange={(e) => setFilters({ ...filters, blockId: e.target.value, schoolId: "" })}>
              <option value="">Block</option>
              {visibleBlocks.map((b) => <option key={b._id} value={b._id}>{b.blockName}</option>)}
            </SearchableSelect>
            <SearchableSelect value={filters.schoolId} disabled={!filters.blockId} onChange={(e) => setFilters({ ...filters, schoolId: e.target.value })}>
              <option value="">School</option>
              {visibleSchools.map((s) => <option key={s._id} value={s._id}>{s.schoolName}</option>)}
            </SearchableSelect>
            <button className="secondary" onClick={applySearch} disabled={loading}>{loading ? "Loading…" : "Search"}</button>
          </div>

          {error && <div className="error">{error}</div>}

          <div className="table-wrap level1-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>SRN</th><th>STUDENT</th><th>FATHER</th><th>DISTRICT</th><th>BLOCK</th><th>SCHOOL</th><th>ACTION</th><th>DOWNLOAD</th><th><input type="checkbox" checked={allSelected} onChange={toggleAll} /></th>
                </tr>
              </thead>
              <tbody>
                {students.map((student, index) => {
                  const district = student.districtId?.districtName || districts.find((d) => String(d._id) === String(student.districtId))?.districtName || "-";
                  const block = student.blockDistrictId?.blockName || blocks.find((b) => String(b._id) === String(student.blockDistrictId))?.blockName || "-";
                  const school = student.schoolDistrictId?.schoolName || schools.find((s) => String(s._id) === String(student.schoolDistrictId))?.schoolName || student.schoolNameManual || "-";
                  return <tr key={student._id}>
                    <td>{(pagination.page - 1) * pagination.limit + index + 1}</td><td>{student.studentSrn}</td><td>{student.name}</td><td>{student.fatherName}</td><td>{district}</td><td>{block}</td><td>{school}</td>
                    <td><Link to={`/official/register/${examType}/edit/${student.studentSrn}`}>Edit</Link></td>
                    <td>
                      {["MB", "HS100"].includes(examType) ? (
                        <>
                          <a href={`${API_BASE_URL}/students/acknowledgement/${student.slipId}`} target="_blank" rel="noreferrer">Acknowledgement</a>
                          {" | "}
                          <a href={`${API_BASE_URL}/public/admit-cards/download/${encodeURIComponent(student.studentSrn)}?examType=${examType}`} target="_blank" rel="noreferrer">L1 Admit Card</a>
                        </>
                      ) : (
                        <a href={`${API_BASE_URL}/students/acknowledgement/${student.slipId}`} target="_blank" rel="noreferrer">Acknowledgement</a>
                      )}
                    </td>
                    <td><input type="checkbox" checked={selected.has(String(student._id))} onChange={() => toggleOne(student._id)} /></td>
                  </tr>;
                })}
                {!students.length && <tr><td colSpan="10" className="empty-row">No registrations found.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="official-level-pagination">
            <div className="official-level-pagination-info">
              Showing <strong>{students.length ? (pagination.page - 1) * pagination.limit + 1 : 0}</strong>–<strong>{(pagination.page - 1) * pagination.limit + students.length}</strong> of <strong>{pagination.total}</strong> registrations
            </div>
            <div className="official-level-pagination-controls">
              <button type="button" className="secondary" onClick={() => setPage(1)} disabled={loading || pagination.page <= 1}>First</button>
              <button type="button" className="secondary" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={loading || pagination.page <= 1}>Previous</button>
              <span>Page <strong>{pagination.page}</strong> of <strong>{Math.max(1, pagination.totalPages)}</strong></span>
              <button type="button" className="secondary" onClick={() => setPage((current) => Math.min(pagination.totalPages || 1, current + 1))} disabled={loading || pagination.page >= pagination.totalPages}>Next</button>
              <button type="button" className="secondary" onClick={() => setPage(pagination.totalPages || 1)} disabled={loading || pagination.page >= pagination.totalPages}>Last</button>
            </div>
          </div>
        </div>
      </section>
    </OfficialShell>
  );
}
