import { useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import ReactSelect from "../../components/ReactSelect";
import { api, unwrap } from "../../api/client";

const FIELD_OPTIONS = [
  ["studentSrn", "Student SRN"], ["rollNumber", "Roll Number"], ["name", "Name"], ["fatherName", "Father Name"], ["motherName", "Mother Name"],
  ["dob", "Date of Birth (dob)"], ["gender", "Gender"], ["category", "Category"], ["aadhar", "Aadhar"], ["mobile", "Mobile"], ["whatsapp", "WhatsApp"],
  ["houseNumber", "House Number"], ["cityTownVillage", "City / Town / Village"], ["addressBlock", "Address Block"], ["addressDistrict", "Address District"], ["addressState", "Address State"],
  ["districtId", "District ID"], ["blockDistrictId", "Block ID"], ["schoolDistrictId", "School ID"], ["schoolEntry", "School Entry (db/manual)"], ["schoolNameManual", "Manual School Name"],
  ["previousClassAnnualExamPercentage", "Previous Class Annual Exam Percentage"],
].map(([value, label]) => ({ value, label }));

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function AdminBulkUpdateStudents() {
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [schools, setSchools] = useState([]);
  const [filters, setFilters] = useState({ examType: "", districtId: "", blockId: "", schoolId: "" });
  const [fields, setFields] = useState([]);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { api.get("/regions/districts").then((r) => setDistricts(unwrap(r) || [])).catch((e) => setError(e.response?.data?.message || "Unable to load districts.")); }, []);
  useEffect(() => {
    setBlocks([]); setSchools([]);
    if (filters.districtId) api.get(`/regions/blocks?districtId=${filters.districtId}`).then((r) => setBlocks(unwrap(r) || [])).catch(() => setBlocks([]));
  }, [filters.districtId]);
  useEffect(() => {
    setSchools([]);
    if (filters.districtId && filters.blockId) api.get(`/regions/schools?districtId=${filters.districtId}&blockId=${filters.blockId}`).then((r) => setSchools(unwrap(r) || [])).catch(() => setSchools([]));
  }, [filters.districtId, filters.blockId]);

  const canSubmit = Boolean(filters.examType && fields.length && !busy);
  const filterPayload = useMemo(() => ({ ...filters, fields }), [filters, fields]);

  const downloadTemplate = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await api.post("/students/admin-bulk-update/template", filterPayload, { responseType: "blob", timeout: 10 * 60 * 1000 });
      saveBlob(response.data, `${filters.examType}_students_update_template.xlsx`);
      setMessage("Template downloaded. Update the selected columns and upload the completed Excel file.");
    } catch (e) {
      let msg = e.response?.data?.message || "Unable to generate template.";
      if (e.response?.data instanceof Blob) { try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch {} }
      setError(msg);
    } finally { setBusy(false); }
  };

  const uploadUpdates = async () => {
    if (!file || !filters.examType || !fields.length || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("examType", filters.examType);
      data.append("districtId", filters.districtId);
      data.append("blockId", filters.blockId);
      data.append("schoolId", filters.schoolId);
      data.append("fields", JSON.stringify(fields));
      const response = unwrap(await api.post("/students/admin-bulk-update/upload", data, { headers: { "Content-Type": "multipart/form-data" }, timeout: 10 * 60 * 1000 }));
      setMessage(`Upload completed. ${response.modifiedCount} students updated out of ${response.submittedRows} rows.`);
      setFile(null);
    } catch (e) { setError(e.response?.data?.message || "Unable to upload student updates."); }
    finally { setBusy(false); }
  };

  return <AdminShell><section className="admin-page">
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRATION</div><h1>Update Students</h1><p>Bulk update selected student fields using the student MongoDB _id.</p></div></div>
    <div className="panel" style={{ maxWidth: 1180 }}>
      <h2 style={{ marginTop: 0 }}>1. Filter Students</h2>
      <form onSubmit={downloadTemplate}>
        <div className="form-grid">
          <label>Exam Type *<select required value={filters.examType} onChange={(e) => setFilters((v) => ({ ...v, examType: e.target.value }))}><option value="">Select Exam Type</option><option value="MB">Mission Buniyaad (MB)</option><option value="HS100">Haryana Super 100 (HS100)</option></select></label>
          <label>District<select value={filters.districtId} onChange={(e) => setFilters((v) => ({ ...v, districtId: e.target.value, blockId: "", schoolId: "" }))}><option value="">All Districts</option>{districts.map((d) => <option key={d._id} value={d._id}>{d.districtName}</option>)}</select></label>
          <label>Block<select value={filters.blockId} disabled={!filters.districtId} onChange={(e) => setFilters((v) => ({ ...v, blockId: e.target.value, schoolId: "" }))}><option value="">All Blocks</option>{blocks.map((b) => <option key={b._id} value={b._id}>{b.blockName}</option>)}</select></label>
          <label>School<select value={filters.schoolId} disabled={!filters.blockId} onChange={(e) => setFilters((v) => ({ ...v, schoolId: e.target.value }))}><option value="">All Schools</option>{schools.map((s) => <option key={s._id} value={s._id}>{s.schoolName}</option>)}</select></label>
        </div>
        <div style={{ marginTop: 22 }}><h2>2. Select Fields to Update *</h2><ReactSelect isMulti label="Student Fields" options={FIELD_OPTIONS} value={fields} onChange={setFields} placeholder="Select one or more fields…" /></div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 22 }}><button className="primary" type="submit" disabled={!canSubmit}>{busy ? "Processing…" : "Submit Filters & Download Template"}</button></div>
      </form>
    </div>
    <div className="panel" style={{ maxWidth: 1180, marginTop: 20 }}>
      <h2 style={{ marginTop: 0 }}>3. Upload Updated Excel</h2>
      <p>Keep the <strong>_id</strong> column unchanged. Only the selected columns will be updated. Students are matched by _id and the selected exam/region filters.</p>
      <div className="form-grid"><label>Completed Excel File<input type="file" accept=".xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label></div>
      <div style={{ marginTop: 18 }}><button className="primary" type="button" disabled={!file || !canSubmit} onClick={uploadUpdates}>{busy ? "Uploading…" : "Upload & Update Students"}</button></div>
    </div>
    {error && <div className="form-error" role="alert" style={{ marginTop: 16 }}>{error}</div>}
    {message && <div className="form-success" role="status" style={{ marginTop: 16 }}>{message}</div>}
  </section></AdminShell>;
}
