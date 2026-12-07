import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import OfficialShell from "../components/OfficialShell";
import { api, unwrap } from "../api/client";
import { useAuth } from "../context/AuthContext";

const EXAMS = {
  MB: { name: "Mission Buniyaad", classOfStudent: 8 },
  HS100: { name: "Haryana Super 100", classOfStudent: 10 },
};

export default function OfficialDashboard() {
  const { examType } = useParams();
  const { verificationAccess = [], role, permissions = [] } = useAuth();
  const hasHomeAccess = role?.code !== "DSS" || permissions.includes("OFFICIAL_HOME");
  const selectedExam = EXAMS[examType] ? examType : "";
  const [data, setData] = useState(null);
  const [verificationSummary, setVerificationSummary] = useState(null);
  const [error, setError] = useState("");
  const [admitCardLive, setAdmitCardLive] = useState({ MB: false, HS100: false });

  const hasVerificationAccess = verificationAccess.length > 0;

  useEffect(() => {
    if (!hasHomeAccess) return undefined;
    let active = true;
    api.get("/exam-controller/public").then((response) => { const settings = unwrap(response) || {}; setAdmitCardLive({ MB: settings.admitCardControls?.MB?.enabled === true, HS100: settings.admitCardControls?.HS100?.enabled === true }); }).catch(() => {});
    api.get("/students/dashboard")
      .then((response) => {
        if (active) setData(unwrap(response));
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Unable to load dashboard.");
      });

    if (hasVerificationAccess) {
      api.get("/students/verification/summary")
        .then((response) => {
          if (active) setVerificationSummary(unwrap(response));
        })
        .catch(() => {});
    }

    return () => { active = false; };
  }, [hasVerificationAccess, hasHomeAccess]);

  const counts = useMemo(() => {
    const byExamType = data?.byExamType || [];
    return {
      MB: byExamType.find((item) => item._id === "MB")?.count || 0,
      HS100: byExamType.find((item) => item._id === "HS100")?.count || 0,
    };
  }, [data]);

  const cards = selectedExam ? [selectedExam] : ["MB", "HS100"];

  return (
    <OfficialShell>
      {!hasHomeAccess ? null : <section className="official-dashboard">
        {error && <div className="error">{error}</div>}

        {hasVerificationAccess && verificationSummary && (
          <div className="verification-dashboard-section">
            <div className="eyebrow">VERIFICATION</div>
            <h2>Verification Summary</h2>
            <div className="verification-summary-grid dashboard-verification-grid">
              <div className="count-card"><span>Pending</span><strong>{verificationSummary.pending || 0}</strong><small>Waiting for verification</small></div>
              <div className="count-card"><span>Verified by You</span><strong>{verificationSummary.verified || 0}</strong><small>Registrations verified by you</small></div>
              <div className="count-card"><span>Rejected by You</span><strong>{verificationSummary.rejected || 0}</strong><small>Registrations rejected by you</small></div>
            </div>
          </div>
        )}

        <div className="dashboard-count-grid official-level-grid">
          {data && cards.map((type) => (
            <Link className="count-card official-level-card official-level-card-link" key={type} to={`/official/dashboard/${type}`}>
              <span>{EXAMS[type].name} (2027-29)</span>
              <strong>{counts[type]}</strong>
              <small>Registration Count · Class {EXAMS[type].classOfStudent}</small><strong className="official-level-card-label">{EXAMS[type].name} Dashboard</strong>
              {admitCardLive[type] && <strong className="official-level-card-label">{type === "MB" ? "Admit Card for Mission Buniyaad" : "Admit Card for Haryana Super 100"} · <a href={type === "HS100" ? "/hs100-l1-admitcard" : "/registration-status?examType=MB"} onClick={(event) => event.stopPropagation()}>Click Here for Admit Card</a></strong>}
            </Link>
          ))}
        </div>
      </section>}
    </OfficialShell>
  );
}
