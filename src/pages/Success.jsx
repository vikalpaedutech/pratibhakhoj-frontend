import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { API_BASE_URL, api, unwrap } from "../api/client";
import PortalHeader from "../components/PortalHeader";
import PortalFooter from "../components/PortalFooter";
import OfficialShell from "../components/OfficialShell";
import { useAuth } from "../context/AuthContext";

export default function Success() {
  const { slipId } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [params] = useSearchParams();
  const examType = params.get("examType") === "HS100" ? "HS100" : "MB";
  const srn = params.get("srn");
  const official = params.get("official") === "1";
  const requestedEditable = params.get("editable") !== "0" && Boolean(srn);
  const nextRegistration = params.get("next") || `/official/register/${examType}`;

  const pdfUrl = `${API_BASE_URL}/students/acknowledgement/${encodeURIComponent(slipId)}`;
  const authHeaders = () => {
    const token = localStorage.getItem("accessToken");
    return user && token ? { Authorization: `Bearer ${token}` } : {};
  };
  const [previewUrl, setPreviewUrl] = useState("");
  const [pdfBlob, setPdfBlob] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [showDownloadVerification, setShowDownloadVerification] = useState(false);
  const [downloadSrn, setDownloadSrn] = useState(srn || "");
  const [downloadMobile, setDownloadMobile] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState("Pending");
  const [rejectionRemark, setRejectionRemark] = useState("");
  const [statusLoading, setStatusLoading] = useState(Boolean(srn));

  useEffect(() => {
    if (!srn) {
      setStatusLoading(false);
      return undefined;
    }

    let active = true;
    api.get(`/students/public/status/${encodeURIComponent(srn)}?examType=${examType}`)
      .then((response) => {
        if (!active) return;
        const data = unwrap(response);
        setRegistrationStatus(data?.verificationStatus || (data?.isVerified ? "Verified" : "Pending"));
        setRejectionRemark(data?.registrationFormVerificationRemark || "");
      })
      .catch(() => {
        // Keep the status supplied by the acknowledgement request when the status lookup fails.
      })
      .finally(() => { if (active) setStatusLoading(false); });

    return () => { active = false; };
  }, [srn, examType]);

  const canEdit = !statusLoading && requestedEditable && registrationStatus !== "Verified";

  useEffect(() => {
    if (authLoading) return undefined;
    let objectUrl = "";
    let cancelled = false;
    const loadPdf = async () => {
      try {
        setLoadingPreview(true);
        setPreviewError("");
        const response = await fetch(`${pdfUrl}?preview=1`, { credentials: user ? "include" : "omit", cache: "no-store", headers: authHeaders() });
        if (!response.ok) throw new Error("Unable to load acknowledgement slip.");
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/pdf")) throw new Error("The acknowledgement endpoint did not return a PDF.");
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfBlob(blob);
        setPreviewUrl(objectUrl);
      } catch (error) {
        if (!cancelled) setPreviewError(error.message || "Unable to load acknowledgement slip.");
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };
    loadPdf();
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [pdfUrl, user, authLoading]);

  const downloadAcknowledgement = async () => {
    if (!user) {
      setDownloadSrn(srn || downloadSrn || "");
      setShowDownloadVerification(true);
      setPreviewError("");
      return;
    }

    try {
      setDownloading(true);
      const response = await fetch(`${pdfUrl}?download=1`, {
        credentials: "include",
        cache: "no-store",
        headers: authHeaders(),
      });
      if (!response.ok) {
        let message = "Unable to download acknowledgement slip.";
        try { const data = await response.json(); message = data?.message || message; } catch {}
        throw new Error(message);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${slipId}-acknowledgement.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setPreviewError(error.message || "Unable to download acknowledgement slip.");
    } finally {
      setDownloading(false);
    }
  };

  const verifyAndDownloadAcknowledgement = async (event) => {
    event.preventDefault();
    if (!downloadSrn.trim() || !downloadMobile.trim()) {
      setPreviewError("Please enter your SRN and registered mobile number.");
      return;
    }

    try {
      setDownloading(true);
      setPreviewError("");
      const query = new URLSearchParams({
        download: "1",
        srn: downloadSrn.trim(),
        mobile: downloadMobile.trim(),
      });
      const response = await fetch(`${pdfUrl}?${query.toString()}`, {
        credentials: "omit",
        cache: "no-store",
      });
      if (!response.ok) {
        let message = "Unable to verify your details. Please check your SRN and registered mobile number.";
        try { const data = await response.json(); message = data?.message || message; } catch {}
        throw new Error(message);
      }
      const blob = await response.blob();
      if (!(response.headers.get("content-type") || "").includes("application/pdf")) {
        throw new Error("The acknowledgement endpoint did not return a PDF.");
      }
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${slipId}-acknowledgement.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setShowDownloadVerification(false);
    } catch (error) {
      setPreviewError(error.message || "Unable to download acknowledgement slip.");
    } finally {
      setDownloading(false);
    }
  };

  const statusClass = registrationStatus === "Verified" ? "verified" : registrationStatus === "Rejected" ? "rejected" : "pending";

  const content = (
    <main className={official ? "acknowledgement-page official-success-page" : "acknowledgement-page"}>
      <section className="acknowledgement-card">
        <div className="acknowledgement-heading acknowledgement-heading-centered">
          <div>
            <div className="eyebrow">REGISTRATION STATUS</div>
            <h1>{registrationStatus === "Verified" ? "Registration Successful" : registrationStatus}</h1>
            {registrationStatus === "Rejected" && rejectionRemark && (
              <div className="rejection-reason">
                <strong>Rejection Reason:</strong> {rejectionRemark}
              </div>
            )}
            {registrationStatus === "Rejected" && (
              <p className="rejection-edit-note">
                In case of rejection you can Edit your form, update the details and submit again.<br />
                अस्वीकृति की स्थिति में आप अपना फॉर्म संपादित करके विवरण अपडेट कर पुनः जमा कर सकते हैं।
              </p>
            )}
            <p className="download-slip-text">Acknowledgement Slip</p>
            <p className="acknowledgement-note">
              Note: Check your registration after 48 hours. Make sure that you filled every detail in the form correctly; wrong details can lead to rejection of your form.
              <span>(48 घंटे बाद अपना पंजीकरण जाँचें। सुनिश्चित करें कि आपने फॉर्म में सभी विवरण सही भरे हैं; गलत विवरण भरने पर आपका फॉर्म अस्वीकृत हो सकता है।)</span>
            </p>
          </div>
        </div>

        <div className="pdf-preview-shell">
          {loadingPreview && <div className="pdf-preview-state">Loading acknowledgement preview…</div>}
          {!loadingPreview && previewError && <div className="pdf-preview-state error">{previewError}</div>}
          {!loadingPreview && !previewError && previewUrl && <iframe title="Acknowledgement Slip Preview" src={previewUrl} className="pdf-preview" />}
        </div>

        {!user && showDownloadVerification && (
          <form className="acknowledgement-download-verification" onSubmit={verifyAndDownloadAcknowledgement}>
            <h3>Verify to Download Acknowledgement Slip</h3>
            <p>Enter your SRN and registered mobile number to securely download your acknowledgement slip.</p>
            <label htmlFor="ack-download-srn">SRN</label>
            <input
              id="ack-download-srn"
              type="text"
              value={downloadSrn}
              onChange={(event) => setDownloadSrn(event.target.value)}
              required
              autoComplete="off"
            />
            <label htmlFor="ack-download-mobile">Registered Mobile Number</label>
            <input
              id="ack-download-mobile"
              type="tel"
              inputMode="numeric"
              value={downloadMobile}
              onChange={(event) => setDownloadMobile(event.target.value)}
              required
              autoComplete="tel"
            />
            <div className="success-actions acknowledgement-actions">
              <button type="submit" className="primary" disabled={downloading}>
                {downloading ? "Verifying…" : "Verify & Download"}
              </button>
              <button type="button" className="secondary" onClick={() => setShowDownloadVerification(false)} disabled={downloading}>Cancel</button>
            </div>
          </form>
        )}

        <div className="success-actions acknowledgement-actions">
          <button type="button" className="primary" onClick={downloadAcknowledgement} disabled={downloading || loadingPreview || showDownloadVerification}>
            {downloading ? "Preparing PDF…" : "Download Acknowledgement"}
          </button>
          {canEdit && (
            <Link className="secondary" to={official ? nextRegistration : `/register/${examType}/edit/${srn}`}>Edit Registration</Link>
          )}
          {official ? (
            <>
              <Link className="secondary" to={nextRegistration}>Next Registration</Link>
              <Link className="secondary" to="/official">Dashboard</Link>
            </>
          ) : <Link className="secondary" to="/">Back to Home</Link>}
        </div>
      </section>
    </main>
  );

  if (official) return <OfficialShell>{content}</OfficialShell>;
  return <div className="public-page"><PortalHeader examType={examType} />{content}<PortalFooter examType={examType} /></div>;
}
