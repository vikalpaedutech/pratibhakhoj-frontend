import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, unwrap, API_BASE_URL } from "../api/client";
import PortalHeader from "../components/PortalHeader";
import PortalFooter from "../components/PortalFooter";

export default function PublicHs100AdmitCard({ downloadPage = false, examType = "HS100" }) {
  const isMB = examType === "MB";
  const examName = isMB ? "Mission Buniyaad" : "Haryana Super 100";
  const basePath = isMB ? "/mb-l1-admitcard" : "/hs100-l1-admitcard";
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [srn, setSrn] = useState(searchParams.get("srn") || "");
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const lookup = async (value) => {
    setBusy(true);
    setError("");
    setDetails(null);
    try {
      const response = await api.post("/public/admit-cards/lookup", { srn: value, examType }, { skipAuth: true });
      const result = unwrap(response);
      setDetails(result);
      if (!downloadPage && !result?.notLive && !result?.verificationBlocked) navigate(`${basePath}-download?srn=${encodeURIComponent(value)}`);
    } catch (e) {
      setError(e.response?.data?.message || "Unable to find your admit card.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (downloadPage && /^\d{10}$/.test(srn)) lookup(srn);
    // Load the student record when the direct download/preview URL is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloadPage]);

  const previewUrl = details
    ? `${API_BASE_URL}/public/admit-cards/preview/${encodeURIComponent(details.srn)}?examType=${examType}`
    : "";
  const downloadUrl = details
    ? `${API_BASE_URL}/public/admit-cards/download/${encodeURIComponent(details.srn)}?examType=${examType}`
    : "";

  const pageContent = downloadPage ? (
    <div className="panel" style={{ maxWidth: 1000, margin: "28px auto", padding: 24 }}>
      <h2 style={{ textAlign: "center", color: "#26356f" }}>Your {examName} L1 Admit Card</h2>
      {error && <div className="error">{error}</div>}
      {details?.notLive && <div className="success-message" style={{marginTop:16,textAlign:"center",fontWeight:700}}>{examName} admit card will be live soon.</div>}
      {details?.verificationBlocked && <div className="error" role="alert" style={{marginTop:16,textAlign:"center",fontWeight:700}}>{details.message}</div>}
      {details && !details.notLive && !details.verificationBlocked && <>
        <div className="form-grid" style={{ margin: "20px 0" }}>
          <div><strong>Student Name</strong><div>{details.name}</div></div>
          <div><strong>Father's Name</strong><div>{details.fatherName}</div></div>
          <div><strong>SRN</strong><div>{details.srn}</div></div>
          <div><strong>Roll Number</strong><div>{details.rollNumber}</div></div>
          <div><strong>District</strong><div>{details.district}</div></div>
          <div><strong>Block</strong><div>{details.block}</div></div>
          <div><strong>School</strong><div>{details.school || "-"}</div></div>
          <div><strong>Examination Centre</strong><div>{details.center}</div></div>
        </div>
        <h3>Admit Card Preview</h3>
        <iframe
          title="Admit card preview"
          src={previewUrl}
          style={{ width: "100%", height: 850, border: "1px solid #ddd", borderRadius: 8 }}
        />
        <div style={{ display: "flex", justifyContent: "center", marginTop: 18 }}>
          <a className="primary" href={downloadUrl} style={{ textDecoration: "none", display: "inline-block" }}>
            Download Admit Card PDF
          </a>
        </div>
      </>}
      {!details && !error && <p>Loading admit card details…</p>}
    </div>
  ) : (
    <div style={{ minHeight: "70vh", display: "grid", placeItems: "center", background: "#f5f6fb", padding: 20 }}>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{10}$/.test(srn)) lookup(srn);
          else setError("Please enter a valid 10-digit SRN.");
        }}
        style={{ width: "min(100%,460px)", padding: 32, boxShadow: "0 8px 30px rgba(0,0,0,.08)" }}
      >
        <h2 style={{ textAlign: "center", color: "#9b303b", fontSize: 28 }}>Enter your SRN</h2>
        <p style={{ textAlign: "center" }}>Enter your SRN to access your Haryana Super 100 L1 admit card.</p>
        <label className="field">
          <span>SRN *</span>
          <input
            inputMode="numeric"
            maxLength={10}
            value={srn}
            onChange={(e) => setSrn(e.target.value.replace(/\D/g, ""))}
            placeholder="Enter 10-digit SRN"
            required
          />
        </label>
        {error && <div className="error">{error}</div>}
        {details?.notLive && <div className="success-message" style={{marginTop:12,textAlign:"center",fontWeight:700}}>{examName} admit card will be live soon.</div>}
        {details?.verificationBlocked && <div className="error" role="alert" style={{marginTop:12,textAlign:"center",fontWeight:700}}>{details.message}</div>}
        <button className="primary" type="submit" disabled={busy || srn.length !== 10} style={{ width: "100%", marginTop: 12 }}>
          {busy ? "Please wait…" : "Submit"}
        </button>
      </form>
    </div>
  );

  return (
    <div className="public-page">
      <PortalHeader examType={examType} subtitle="Admit Card Level 1" />
      {pageContent}
      <PortalFooter examType={examType} />
    </div>
  );
}
