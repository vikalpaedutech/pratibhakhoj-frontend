import { Link } from "react-router-dom";
import PortalHeader from "../components/PortalHeader";
import PortalFooter from "../components/PortalFooter";
import { useEffect, useState } from "react";
import { api, unwrap } from "../api/client";

const studentVideos = [
  { id: "HJojFfLQOpg", title: "Practice Questions" },
  { id: "8F1-R10F1aI", title: "Practice Questions" },
  { id: "Ilkn39LfBMU", title: "Practice Questions" },
  { id: "NJuRKqSeXtA", title: "Practice Questions" },
  { id: "zsGQsH7iZ5Y", title: "Practice Questions" },
];

export default function Landing() {
  const [videoTitles, setVideoTitles] = useState(() => studentVideos.map((video) => video.title));
  useEffect(() => {
    let cancelled = false;
    Promise.all(studentVideos.map(async (video) => {
      try {
        const videoUrl = `https://www.youtube.com/watch?v=${video.id}`;
        const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`);
        if (!response.ok) return video.title;
        const metadata = await response.json();
        return metadata.title || video.title;
      } catch {
        return video.title;
      }
    })).then((titles) => {
      if (!cancelled) setVideoTitles(titles);
    });
    return () => { cancelled = true; };
  }, []);
  const [settings, setSettings] = useState({ examActive: true, landingMessage: "Registrations coming soon", registrationCardVisibility: { MB: { enabled: true }, HS100: { enabled: true } }, registrationControls: { MB: { enabled: true, message: "" }, HS100: { enabled: true, message: "" } } });
  useEffect(() => { api.get("/exam-controller/public").then((response) => setSettings((current) => ({ ...current, ...(unwrap(response) || {}) }))).catch(() => {}); }, []);
  return (
    <div className="public-page landing-page">
      <PortalHeader />

      <main className="landing-main">
        {settings.examActive === false ? <section className="registration-options"><div className="registration-option"><strong>{settings.landingMessage || "Registrations coming soon"}</strong></div></section> : <section className="registration-options">
          {settings.registrationCardVisibility?.MB?.enabled !== false && (settings.registrationControls?.MB?.enabled === false ? (
            settings.admitCardControls?.MB?.enabled === true ? null : (
              <div className="registration-option registration-option-closed">
                <span className="class-highlight">{settings.registrationControls.MB.message}</span>
                <Link className="registration-status-link" to="/registration-status?examType=MB">Check Your Registration Status/Download Acknowledgement Slip</Link>
              </div>
            )
          ) : <Link to="/register/MB" className="registration-option"><span className="option-number">01</span><strong>Registration for Mission Buniyaad</strong><small><span className="class-highlight">Class 8</span> (कक्षा 8 के विद्यार्थी)</small><em>Click here for registration →</em></Link>)}
          {settings.registrationCardVisibility?.HS100?.enabled !== false && (settings.registrationControls?.HS100?.enabled === false ? (
            settings.admitCardControls?.HS100?.enabled === true ? null : (
              <div className="registration-option registration-option-closed">
                <span className="class-highlight">{settings.registrationControls.HS100.message}</span>
                <Link className="registration-status-link" to="/registration-status?examType=HS100">Check Your Registration Status/Download Acknowledgement Slip</Link>
              </div>
            )
          ) : <Link to="/register/HS100" className="registration-option"><span className="option-number">02</span><strong>Registration for Haryana Super 100</strong><small><span className="class-highlight">Class 10</span> (कक्षा 10 के विद्यार्थी)</small><em>Click here for registration →</em></Link>)}
        </section>}

        {settings.registrationCardVisibility?.MB?.enabled !== false && settings.admitCardControls?.MB?.enabled === true && (
          <section className="registration-options landing-admit-card-options">
            <div className="registration-option admit-card-option">
              <strong>Admit Card for Mission Buniyaad</strong>
              <small><span className="class-highlight">Class 8</span> (कक्षा 8 के विद्यार्थी)</small>
              <Link to="/mb-l1-admitcard" className="admit-card-link">Click Here for Admit Card →</Link>
            </div>
          </section>
        )}

        {settings.registrationCardVisibility?.HS100?.enabled !== false && settings.admitCardControls?.HS100?.enabled === true && (
          <section className="registration-options landing-admit-card-options">
            <div className="registration-option admit-card-option">
              <strong>Admit Card for Haryana Super 100</strong>
              <small><span className="class-highlight">Class 10</span> (कक्षा 10 के विद्यार्थी)</small>
              <Link to="/hs100-l1-admitcard" className="admit-card-link">Click Here for Admit Card →</Link>
            </div>
          </section>
        )}

        {settings.examActive !== false && <section className="official-entry landing-official">
          <Link to="/official/login">→ Officials Login - (Bulk Registrations)</Link>
          <span>SCHOOL / ABRC / BRP / DSS</span>
        </section>}

        <section className="student-learning-section" aria-labelledby="student-learning-title">
          <div className="student-learning-heading">
            <h2 id="student-learning-title">Haryana Super 100 Entrance Examination Practice Questions</h2>
          </div>
          <div className="student-video-grid">
            {studentVideos.map((video, index) => (
              <a
                className="student-video-card"
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Watch ${videoTitles[index]} on YouTube`}
              >
                <span className="student-video-thumbnail">
                  <img
                    src={`https://img.youtube.com/vi/${video.id}/hqdefault.jpg`}
                    alt={videoTitles[index]}
                    loading="lazy"
                  />
                  <span className="student-video-play" aria-hidden="true">▶</span>
                </span>
                <span className="student-video-info">
                  <strong>{videoTitles[index]}</strong>
                </span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <PortalFooter />
    </div>
  );
}
