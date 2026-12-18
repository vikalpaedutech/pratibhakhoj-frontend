import { useEffect, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

export default function ExamController() {
  const [examActive, setExamActive] = useState(true);
  const [landingMessage, setLandingMessage] = useState("Registrations coming soon");
  const [helplines, setHelplines] = useState([]);
  const [admitCardControls, setAdmitCardControls] = useState({ MB: { enabled: false }, HS100: { enabled: false } });
  const [registrationControls, setRegistrationControls] = useState({ MB: { enabled: true, message: "" }, HS100: { enabled: true, message: "" } });
  const [registrationCardVisibility, setRegistrationCardVisibility] = useState({ MB: { enabled: true }, HS100: { enabled: true } });
  const [closureModal, setClosureModal] = useState({ open: false, code: "", message: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [controlSaving, setControlSaving] = useState({ MB: false, HS100: false });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await api.get("/exam-controller/admin");
      const data = unwrap(response) || {};
      setExamActive(data.examActive !== false);
      setLandingMessage(data.landingMessage || "Registrations coming soon");
      setAdmitCardControls({ MB: { enabled: data.admitCardControls?.MB?.enabled === true }, HS100: { enabled: data.admitCardControls?.HS100?.enabled === true } });
      setRegistrationControls({
        MB: { enabled: data.registrationControls?.MB?.enabled !== false, message: data.registrationControls?.MB?.message || "" },
        HS100: { enabled: data.registrationControls?.HS100?.enabled !== false, message: data.registrationControls?.HS100?.message || "" },
      });
      setRegistrationCardVisibility({
        MB: { enabled: data.registrationCardVisibility?.MB?.enabled !== false },
        HS100: { enabled: data.registrationCardVisibility?.HS100?.enabled !== false },
      });
      setHelplines((data.helplines || []).slice().sort((a, b) => Number(a.order) - Number(b.order)).map((h, i) => ({ label: h.label || `Helpline ${i + 1}`, number: h.number || "", order: Number(h.order) || i + 1, _id: h._id })));
    } catch (e) { setError(e.response?.data?.message || "Unable to load Exam Controller settings."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  // Class-wise availability is saved immediately, independently of the
  // general Save Settings button. The API receives only the changed class.
  const persistRegistrationControl = async (code, nextControl) => {
    setControlSaving((current) => ({ ...current, [code]: true }));
    setError("");
    setSuccess("");
    try {
      await api.put("/exam-controller/admin", {
        registrationControls: { [code]: nextControl },
      });
      setRegistrationControls((current) => ({
        ...current,
        [code]: { enabled: nextControl.enabled, message: nextControl.message || "" },
      }));
      setSuccess(`${code === "MB" ? "Class 8" : "Class 10"} registration settings saved.`);
      return true;
    } catch (e) {
      setError(e.response?.data?.message || "Unable to save registration availability.");
      return false;
    } finally {
      setControlSaving((current) => ({ ...current, [code]: false }));
    }
  };

  const confirmCloseRegistration = async () => {
    const code = closureModal.code;
    const message = closureModal.message.trim();
    if (!code || !message) return;
    setControlSaving((current) => ({ ...current, [code]: true }));
    setError("");
    setSuccess("");
    try {
      const payload = { registrationControls: { [code]: { enabled: false, message } } };
      if (closureModal.hideCard) {
        payload.registrationCardVisibility = { [code]: { enabled: false } };
      }
      await api.put("/exam-controller/admin", payload);
      setRegistrationControls((current) => ({
        ...current,
        [code]: { enabled: false, message },
      }));
      if (closureModal.hideCard) {
        setRegistrationCardVisibility((current) => ({
          ...current,
          [code]: { enabled: false },
        }));
      }
      setSuccess(`${code === "MB" ? "Mission Buniyaad" : "Haryana Super 100"} registration closed${closureModal.hideCard ? " and landing-page card hidden" : ""}.`);
      setClosureModal({ open: false, code: "", message: "", hideCard: false });
    } catch (e) {
      setError(e.response?.data?.message || "Unable to close registration and update the landing-page card.");
    } finally {
      setControlSaving((current) => ({ ...current, [code]: false }));
    }
  };

  const changeRegistrationAvailability = async (code, enabled) => {
    const control = registrationControls[code];
    if (!enabled) {
      setClosureModal({ open: true, code, message: control.message || "", hideCard: false });
      return;
    }
    await persistRegistrationControl(code, { enabled: true, message: control.message || "" });
  };

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setSuccess("");
    try {
      await api.put("/exam-controller/admin", { examActive, landingMessage, registrationControls, registrationCardVisibility, admitCardControls, helplines: helplines.map(({ label, number, order }) => ({ label, number, order })) });
      setSuccess("Exam Controller settings saved successfully.");
      await load();
    } catch (e) { setError(e.response?.data?.message || "Unable to save settings."); }
    finally { setSaving(false); }
  };

  if (loading) return <AdminShell><div className="page-content"><p>Loading Exam Controller…</p></div></AdminShell>;
  return <AdminShell><div className="page-content">
    <div className="page-heading"><div><p className="eyebrow">Administration</p><h1>Exam Controller</h1><p>Manage registration availability and public helpline numbers.</p></div></div>
    {error && <div className="alert error">{error}</div>}{success && <div className="alert success">{success}</div>}
    <form className="form-card" onSubmit={save}>
      <section className="form-section">
        <h2>Class-wise Registration Controls</h2>
        <p>Close either registration independently. The message entered here appears on its landing-page card and whenever someone opens its registration URL directly.</p>
        {["MB", "HS100"].map((code) => {
          const classLabel = code === "MB" ? "Class 8 — Mission Buniyaad" : "Class 10 — Haryana Super 100";
          const control = registrationControls[code];
          return <div className="form-grid" key={code}>
            <div className="field"><span>{classLabel}</span><label className="exam-toggle-field"><input type="checkbox" checked={control.enabled} disabled={controlSaving[code]} onChange={(e) => changeRegistrationAvailability(code, e.target.checked)} /><span className="exam-toggle-track" aria-hidden="true" /><span><strong>{control.enabled ? "Registration Open" : "Registration Closed"}</strong><small>{control.enabled ? "Students can register." : "Students cannot access this registration."}</small></span></label></div>
            {!control.enabled && <div className="field"><span>Displayed closure message</span><p>{control.message}</p><button type="button" className="secondary" onClick={() => setClosureModal({ open: true, code, message: control.message, hideCard: false })}>Edit message</button></div>}
            <div className="field">
              <span>Landing-page exam card</span>
              <label className="exam-toggle-field">
                <input type="checkbox" checked={registrationCardVisibility[code]?.enabled !== false} disabled={controlSaving[code]} onChange={async (e) => {
                  const enabled = e.target.checked;
                  try {
                    setError(""); setSuccess("");
                    await api.put("/exam-controller/admin", { registrationCardVisibility: { [code]: { enabled } } });
                    setRegistrationCardVisibility((current) => ({ ...current, [code]: { enabled } }));
                    setSuccess(`${code} registration card ${enabled ? "shown" : "hidden"} on landing page.`);
                  } catch (err) { setError(err.response?.data?.message || "Unable to update landing-page card."); }
                }} />
                <span className="exam-toggle-track" aria-hidden="true" />
                <span><strong>{registrationCardVisibility[code]?.enabled !== false ? "Card visible" : "Card hidden"}</strong><small>Hides this exam's registration and admit-card cards from the public landing page.</small></span>
              </label>
              <button type="button" className="secondary" disabled={controlSaving[code]} onClick={() => setClosureModal({ open: true, code, message: control.message || "", hideCard: true })}>Turn Off Registration & Hide Card</button>
            </div>
          </div>;
        })}
      </section>
      <section className="form-section">
        <h2>Admit Card Availability — Level 1</h2>
        <p>Turn on the public admit-card link independently. This does not reopen registration.</p>
        {["MB", "HS100"].map((code) => <label className="exam-toggle-field" key={code}>
          <input type="checkbox" checked={admitCardControls[code]?.enabled === true} onChange={async (e) => {
            const next = { ...admitCardControls, [code]: { enabled: e.target.checked } };
            setAdmitCardControls(next); setError(""); setSuccess("");
            try { await api.put("/exam-controller/admin", { admitCardControls: { [code]: next[code] } }); setSuccess(`${code} L1 admit-card availability saved.`); }
            catch (err) { setAdmitCardControls((old) => ({ ...old, [code]: { enabled: !e.target.checked } })); setError(err.response?.data?.message || "Unable to save admit-card availability."); }
          }} />
          <span className="exam-toggle-track" aria-hidden="true" />
          <span><strong>{code === "MB" ? "MB Admit Card Live L1" : "HS100 Admit Card Live L1"}</strong><small>{admitCardControls[code]?.enabled ? "Admit-card link is live." : "Off by default; link is hidden."}</small></span>
        </label>)}
      </section>
      <section className="form-section">
        <h2>Exam Active Status</h2>
        <label className="exam-toggle-field"><input type="checkbox" checked={examActive} onChange={(e) => setExamActive(e.target.checked)} /><span className="exam-toggle-track" aria-hidden="true" /><span><strong>{examActive ? "Exam portal is active" : "Exam portal is inactive"}</strong><small>{examActive ? "The full portal is available." : "Only the landing page message is shown to visitors."}</small></span></label>
        <label className="field"><span>Landing page message</span><input value={landingMessage} maxLength={500} onChange={(e) => setLandingMessage(e.target.value)} required placeholder="Registrations coming soon" /></label>
      </section>
      <section className="form-section">
        <div className="section-heading-row"><h2>Helpline Numbers</h2><button type="button" className="secondary" onClick={() => setHelplines((items) => [...items, { label: `Helpline ${items.length + 1}`, number: "", order: items.length + 1 }])} disabled={helplines.length >= 20}>Add helpline</button></div>
        <p>Numbers appear in the portal footer in the order set below.</p>
        {helplines.map((item, index) => <div className="form-grid" key={item._id || `helpline-${index}`}>
          <label className="field"><span>Label</span><input value={item.label} onChange={(e) => setHelplines((items) => items.map((h, i) => i === index ? { ...h, label: e.target.value } : h))} /></label>
          <label className="field"><span>Number</span><input value={item.number} onChange={(e) => setHelplines((items) => items.map((h, i) => i === index ? { ...h, number: e.target.value } : h))} required /></label>
          <label className="field"><span>Display order</span><input type="number" min="1" value={item.order} onChange={(e) => setHelplines((items) => items.map((h, i) => i === index ? { ...h, order: e.target.value } : h))} /></label>
          <div className="field field-actions"><span>&nbsp;</span><button type="button" className="secondary" onClick={() => setHelplines((items) => items.filter((_, i) => i !== index))}>Remove</button></div>
        </div>)}
      </section>
      <button type="submit" className="primary" disabled={saving}>{saving ? "Saving…" : "Save Settings"}</button>
    </form>
    {closureModal.open && <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="registration-close-title">
      <h2 id="registration-close-title">Close {closureModal.code === "MB" ? "Class 8" : "Class 10"} Registration</h2>
      <p>Enter the message to display on the blocked registration page. {closureModal.hideCard ? "This will also hide the exam registration card from the public landing page." : ""}</p>
      <label className="field"><span>Replacement message</span><textarea rows="4" maxLength={1000} value={closureModal.message} onChange={(e) => setClosureModal((current) => ({ ...current, message: e.target.value }))} placeholder="Registration Closed. Admit card will be available for download on 07-12-2026." /></label>
      <div className="form-actions"><button type="button" className="secondary" onClick={() => setClosureModal({ open: false, code: "", message: "", hideCard: false })}>Cancel</button><button type="button" className="primary" disabled={!closureModal.message.trim() || controlSaving[closureModal.code]} onClick={confirmCloseRegistration}>{controlSaving[closureModal.code] ? "Saving…" : (closureModal.hideCard ? "Confirm, Close & Hide Card" : "Confirm & Close")}</button></div>
    </div></div>}
  </div></AdminShell>;
}
