import { useEffect, useState } from "react";
import { api, unwrap } from "../api/client";
import SearchableSelect from "../components/SearchableSelect";

export default function Hs100AttendanceSheet() {
  const [districts, setDistricts] = useState([]);
  const [centers, setCenters] = useState([]);
  const [districtId, setDistrictId] = useState("");
  const [centerId, setCenterId] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/attendance-sheet-dlc/hs100/districts").then((r) => setDistricts(unwrap(r) || [])).catch((e) => setError(e.response?.data?.message || "Unable to load districts.")).finally(() => setLoading(false)); }, []);
  useEffect(() => { setCenterId(""); setCenters([]); if (!districtId) return; api.get("/attendance-sheet-dlc/hs100/centers", { params: { districtId } }).then((r) => setCenters(unwrap(r) || [])).catch((e) => setError(e.response?.data?.message || "Unable to load examination centers.")); }, [districtId]);
  const download = async (event) => {
    event.preventDefault(); setError(""); if (!districtId || !centerId) { setError("Please select District and Examination Center."); return; }
    setDownloading(true);
    try {
      const response = await api.get("/attendance-sheet-dlc/hs100/download", { params: { districtId, centerId }, responseType: "blob" });
      const url = URL.createObjectURL(new Blob([response.data], { type: "application/zip" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `HS100-attendance-sheets-${centerId}.zip`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (e.response?.data instanceof Blob) { try { const body = JSON.parse(await e.response.data.text()); setError(body.message || "Unable to generate attendance sheets."); } catch { setError("Unable to generate attendance sheets."); } }
      else setError(e.response?.data?.message || "Unable to generate attendance sheets.");
    } finally { setDownloading(false); }
  };
  const downloadTemplate = async () => {
    setError("");
    if (!districtId || !centerId) { setError("Please select District and Examination Center."); return; }
    setDownloadingTemplate(true);
    try {
      const response = await api.get("/attendance-sheet-dlc/hs100/template", { params: { districtId, centerId }, responseType: "blob" });
      const url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `HS100-attendance-template-${centerId}.pdf`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (e.response?.data instanceof Blob) { try { const body = JSON.parse(await e.response.data.text()); setError(body.message || "Unable to download blank template."); } catch { setError("Unable to download blank template."); } }
      else setError(e.response?.data?.message || "Unable to download blank template.");
    } finally { setDownloadingTemplate(false); }
  };
  return <section className="attendance-sheet-public"><div className="attendance-sheet-card"><div className="attendance-sheet-brand"><img src="/haryana.png" alt="Haryana Government"/><div><span>PRATIBHA KHOJ</span><h1>Haryana Super 100 Attendance Sheet</h1><p>Level 1 Examination · 2027-29</p></div><img src="/Buniyaad.png" alt="Haryana Super 100"/></div><div className="attendance-sheet-intro"><h2>Download Attendance Sheet</h2><p>Select district and examination center. A ZIP will contain a separate PDF attendance sheet for every allocated room.</p></div><form onSubmit={download} className="attendance-sheet-form"><label className="field"><span>District *</span><SearchableSelect value={districtId} onChange={(e) => setDistrictId(e.target.value)} disabled={loading} required><option value="">Select District</option>{districts.map((d) => <option key={d._id} value={d._id}>{d.districtName}</option>)}</SearchableSelect></label><label className="field"><span>Examination Center *</span><SearchableSelect value={centerId} onChange={(e) => setCenterId(e.target.value)} disabled={!districtId} required><option value="">Select Examination Center</option>{centers.map((c) => <option key={c._id} value={c._id}>{c.examinationCenter} ({c.examinationCenterCode})</option>)}</SearchableSelect></label>{error && <div className="error attendance-sheet-error">{error}</div>}<button type="submit" className="primary attendance-sheet-submit" disabled={loading || downloading || !districtId || !centerId}>{downloading ? "Generating Attendance Sheets…" : "Download Attendance Sheet ZIP"}</button><button type="button" className="primary attendance-sheet-submit" onClick={downloadTemplate} disabled={loading || downloadingTemplate || !districtId || !centerId}>{downloadingTemplate ? "Generating Blank Template…" : "Download Attendance Sheet Template"}</button></form></div></section>;
}
