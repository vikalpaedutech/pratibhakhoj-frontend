import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { API_BASE_URL, api, unwrap } from "../api/client";
import PortalHeader from "../components/PortalHeader";
import PortalFooter from "../components/PortalFooter";
import { useAuth } from "../context/AuthContext";

export default function RegistrationStatus() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const examType = searchParams.get("examType")?.toUpperCase() === "HS100" ? "HS100" : "MB";
  const programName = examType === "HS100" ? "Haryana Super 100" : "Mission Buniyaad";

  const [srn, setSrn] = useState("");
  const [student, setStudent] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [showDownloadVerification, setShowDownloadVerification] = useState(false);
  const [downloadMobile, setDownloadMobile] = useState("");
  const [downloading, setDownloading] = useState(false);

  const slipId = student?.slipId || "";
  const statusLabel = student?.verificationStatus || (student?.isVerified ? "Verified" : "Pending");
  const statusClass = statusLabel === "Verified" ? "verified" : statusLabel === "Rejected" ? "rejected" : "pending";

  useEffect(() => {
    if (!slipId) {
      setPreviewUrl("");
      setLoadingPreview(false);
      return undefined;
    }
    let cancelled = false;
    let objectUrl = "";
    const loadPreview = async () => {
      try {
        setLoadingPreview(true);
        setPreviewError("");
        const response = await fetch(`${API_BASE_URL}/students/acknowledgement/${encodeURIComponent(slipId)}?preview=1`, {
          credentials: "omit",
          cache: "no-store",
        });
        if (!response.ok) {
          let message = "Unable to load acknowledgement slip.";
          try { const data = await response.json(); message = data?.message || message; } catch {}
          throw new Error(message);
        }
        if (!(response.headers.get("content-type") || "").includes("application/pdf")) {
          throw new Error("The acknowledgement endpoint did not return a PDF.");
        }
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setPreviewError(err.message || "Unable to load acknowledgement slip.");
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };
    loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [slipId]);

  const checkStatus = async (event) => {
    event.preventDefault();
    setError("");
    setPreviewError("");
    setStudent(null);
    if (!/^\d{10}$/.test(srn.trim())) {
      setError("SRN must be exactly 10 digits.");
      return;
    }
    try {
      setChecking(true);
      const response = await api.get(`/students/public/status/${encodeURIComponent(srn.trim())}?examType=${examType}`, { skipAuth: true });
      const data = unwrap(response);
      if (!data?.slipId) throw new Error("Registration acknowledgement was not found for this SRN.");
      setStudent(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Unable to find registration. Please check your SRN.");
    } finally {
      setChecking(false);
    }
  };

  const downloadAcknowledgement = async (event) => {
    event.preventDefault();
    if (!student?.slipId || !/^\d{10}$/.test(srn.trim()) || !downloadMobile.trim()) {
      setPreviewError("Please enter your registered mobile number.");
      return;
    }
    try {
      setDownloading(true);
      setPreviewError("");
      const query = new URLSearchParams({
        download: "1",
        srn: srn.trim(),
        mobile: downloadMobile.trim(),
      });
      const response = await fetch(`${API_BASE_URL}/students/acknowledgement/${encodeURIComponent(student.slipId)}?${query.toString()}`, {
        credentials: "omit",
        cache: "no-store",
      });
      if (!response.ok) {
        let message = "Unable to verify your details. Please check your SRN and registered mobile number.";
        try { const data = await response.json(); message = data?.message || message; } catch {}
        throw new Error(message);
      }
      if (!(response.headers.get("content-type") || "").includes("application/pdf")) {
        throw new Error("The acknowledgement endpoint did not return a PDF.");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${student.slipId}-acknowledgement.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setShowDownloadVerification(false);
    } catch (err) {
      setPreviewError(err.message || "Unable to download acknowledgement slip.");
    } finally {
      setDownloading(false);
    }
  };

  const startNewSearch = () => {
    setStudent(null);
    setSrn("");
    setDownloadMobile("");
    setShowDownloadVerification(false);
    setError("");
    setPreviewError("");
  };

  return (
    <div className="public-page">
      <PortalHeader examType={examType} subtitle="Registration Status" />
      <main className="acknowledgement-page registration-status-page">
        <section className="acknowledgement-card registration-status-card">
          {!student ? (
            <div className="registration-status-lookup">
              <div className="eyebrow">{programName.toUpperCase()}</div>
              <h1>Check Your Registration Status</h1>
              <p>Enter your 10-digit SRN to view your registration status and acknowledgement slip.</p>
              <form onSubmit={checkStatus}>
                <label htmlFor="registration-status-srn">Student Registration Number (SRN)</label>
                <input
                  id="registration-status-srn"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  value={srn}
                  onChange={(event) => setSrn(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                />
                {error && <div className="error">{error}</div>}
                <button type="submit" className="primary" disabled={checking}>
                  {checking ? "Checking…" : "Check Status"}
                </button>
              </form>
            </div>
          ) : (
            <>
              <div className="acknowledgement-heading acknowledgement-heading-centered">
                <div>
                  <div className="eyebrow">REGISTRATION STATUS · {programName.toUpperCase()}</div>
                  <h1 className={statusClass}>{statusLabel === "Verified" ? "Registration Successful" : statusLabel}</h1>
                  {student.registrationFormVerificationRemark && statusLabel === "Rejected" && (
                    <p className="rejection-reason"><strong>Rejection Reason:</strong> {student.registrationFormVerificationRemark}</p>
                  )}
                  <p className="download-slip-text">Acknowledgement Slip</p>
                </div>
              </div>

              <div className="pdf-preview-shell">
                {loadingPreview && <div className="pdf-preview-state">Loading acknowledgement preview…</div>}
                {!loadingPreview && previewError && <div className="pdf-preview-state error">{previewError}</div>}
                {!loadingPreview && !previewError && previewUrl && <iframe title="Acknowledgement Slip Preview" src={previewUrl} className="pdf-preview" />}
              </div>

              {showDownloadVerification && (
                <form className="acknowledgement-download-verification" onSubmit={downloadAcknowledgement}>
                  <h3>Verify to Download Acknowledgement Slip</h3>
                  <p>Enter your SRN and registered mobile number to securely download your acknowledgement slip.</p>
                  <label htmlFor="status-download-srn">SRN</label>
                  <input id="status-download-srn" type="text" value={srn} readOnly />
                  <label htmlFor="status-download-mobile">Registered Mobile Number</label>
                  <input
                    id="status-download-mobile"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={downloadMobile}
                    onChange={(event) => setDownloadMobile(event.target.value)}
                    required
                  />
                  <div className="success-actions acknowledgement-actions">
                    <button type="submit" className="primary" disabled={downloading}>
                      {downloading ? "Verifying…" : "Verify & Download"}
                    </button>
                    <button type="button" className="secondary" onClick={() => setShowDownloadVerification(false)} disabled={downloading}>Cancel</button>
                  </div>
                </form>
              )}

              {previewError && !showDownloadVerification && <div className="error">{previewError}</div>}
              <div className="success-actions acknowledgement-actions">
                <button type="button" className="primary" onClick={() => setShowDownloadVerification(true)} disabled={downloading || loadingPreview || showDownloadVerification}>
                  Download Acknowledgement
                </button>
                {user && <button type="button" className="secondary" onClick={startNewSearch}>Check Another SRN</button>}
                <Link className="secondary" to="/">Back to Home</Link>
              </div>
            </>
          )}
        </section>
      </main>
      <PortalFooter />
    </div>
  );
}
