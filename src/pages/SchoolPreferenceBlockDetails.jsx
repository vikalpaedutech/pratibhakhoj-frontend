import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminShell from "../components/AdminShell";
import OfficialShell from "../components/OfficialShell";
import { api, unwrap } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function SchoolPreferenceBlockDetails() {
  const { blockId } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const Shell = role?.code === "ADMIN" ? AdminShell : OfficialShell;
  const [report, setReport] = useState({ summary: [], centers: [] });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      setBusy(true);
      try {
        const result = unwrap(await api.get("/examination-centers/school-preference-dashboard/report", { params: { blockId } }));
        if (active) setReport(result || { summary: [], centers: [] });
      } catch (e) {
        if (active) setError(e.response?.data?.message || "Unable to load block center details.");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, [blockId]);

  const block = report.summary?.[0];
  const centers = report.centers || [];
  return <Shell><section className="admin-page">
    <div className="admin-page-head">
      <div><div className="eyebrow">ADMINISTRATION</div><h1>Center Preference Details</h1>
        <p>{block ? `${block.block} – ${block.district}` : "Selected block center details"}</p>
      </div>
      <button type="button" onClick={() => navigate("/school-preference-dashboard")}>Back to Dashboard</button>
    </div>
    <div className="panel">
      <div className="panel-head"><div><h3>Created Centers</h3><p>MB and HS100 centers with the number of schools that preferred each center.</p></div></div>
      {error && <div className="error">{error}</div>}
      {busy ? <div className="loading">Loading center details…</div> : <div className="table-wrap"><table>
        <thead><tr><th>S.No.</th><th>Center Name</th><th>Exam Type</th><th>Total Preferred Schools</th></tr></thead>
        <tbody>
          {centers.map((center, i) => <tr key={`${center.examType}-${center.centerName}-${i}`}><td>{i + 1}</td><td>{center.centerName}</td><td>{center.examType}</td><td>{center.preferredSchools}</td></tr>)}
          {!centers.length && <tr><td colSpan="4">No centers created for this block.</td></tr>}
        </tbody>
      </table></div>}
    </div>
  </section></Shell>;
}
