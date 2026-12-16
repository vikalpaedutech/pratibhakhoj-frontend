
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { api, unwrap } from "../api/client";
import { useAuth } from "../context/AuthContext";

const blankFilters = { districtId: "", centerId: "", pendingOnly: false };

export default function Hs100ExamCenterPresent() {
  const { user, role } = useAuth();
  const isAdmin = Boolean(user && role?.code === "ADMIN");
  const [districts, setDistricts] = useState([]);
  const [centers, setCenters] = useState([]);
  const [rows, setRows] = useState([]);
  const [draftFilters, setDraftFilters] = useState(blankFilters);
  const [filters, setFilters] = useState(blankFilters);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadDistricts = async () => {
    const response = await api.get(
      "/public/hs100-examcenter-present/districts",
      { skipAuth: true }
    );
    setDistricts(unwrap(response) || []);
  };

  const loadCenters = async (districtId = "") => {
    const response = await api.get(
      "/public/hs100-examcenter-present/centers",
      {
        params: districtId ? { districtId } : {},
        skipAuth: true,
      }
    );
    setCenters(unwrap(response) || []);
  };

  const loadRows = async (activeFilters = filters) => {
    const params = {};

    if (activeFilters.districtId) {
      params.districtId = activeFilters.districtId;
    }

    if (activeFilters.centerId) {
      params.centerId = activeFilters.centerId;
    }

    if (isAdmin && activeFilters.pendingOnly) {
      params.pendingOnly = "true";
    }

    const response = await api.get(
      "/public/hs100-examcenter-present",
      { params, skipAuth: true }
    );

    const data = unwrap(response) || [];

    setRows(
      data.map((row) => ({
        ...row,
        _draftCount: row.studentsAppeared ?? "",
        _draftUpdatedBy: row.studentsAppearedUpdatedBy || "",
      }))
    );
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      loadDistricts(),
      loadCenters(""),
      loadRows(blankFilters),
    ])
      .catch((e) => {
        if (active) {
          setError(
            e.response?.data?.message ||
              "Unable to load HS100 examination center data."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (id, field, value) => {
    setRows((current) =>
      current.map((row) =>
        row._id === id ? { ...row, [field]: value } : row
      )
    );
  };

  const onDistrictChange = async (districtId) => {
    setDraftFilters((current) => ({
      ...current,
      districtId,
      centerId: "",
    }));

    setError("");

    try {
      await loadCenters(districtId);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to load examination centers."
      );
    }
  };

  const applyFilters = async () => {
    setLoading(true);
    setError("");
    setMessage("");

    const next = { ...draftFilters };
    setFilters(next);

    try {
      await loadRows(next);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to filter examination centers."
      );
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = async () => {
    setDraftFilters(blankFilters);
    setFilters(blankFilters);
    setLoading(true);
    setError("");
    setMessage("");

    try {
      await loadCenters("");
      await loadRows(blankFilters);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to clear filters."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveRow = async (row) => {
    const count = row._draftCount;
    const submittedBy = String(row._draftUpdatedBy || "").trim();

    const missingFields = [];

    if (
      count === "" ||
      count === null ||
      count === undefined ||
      !Number.isInteger(Number(count)) ||
      Number(count) < 0
    ) {
      missingFields.push("Students Present");
    }

    if (!submittedBy) {
      missingFields.push("Submitted By");
    }

    if (missingFields.length) {
      window.alert(
        missingFields
          .map((field) => `${field} is mandatory`)
          .join("\n")
      );
      return;
    }

    setBusyId(row._id);
    setError("");
    setMessage("");

    try {
      const response = await api.put(
        `/public/hs100-examcenter-present/${row._id}`,
        {
          studentsAppeared: Number(count),
          studentsAppearedUpdatedBy: submittedBy,
        },
        { skipAuth: true }
      );

      const saved = unwrap(response) || {};

      setRows((current) =>
        current.map((item) =>
          item._id === row._id
            ? {
                ...item,
                studentsAppeared: saved.studentsAppeared,
                studentsAppearedUpdatedBy:
                  saved.studentsAppearedUpdatedBy,
                _draftCount: saved.studentsAppeared,
                _draftUpdatedBy:
                  saved.studentsAppearedUpdatedBy,
              }
            : item
        )
      );

      setMessage(
        `Students Present updated for ${row.examinationCenter}.`
      );
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to update Students Present."
      );
    } finally {
      setBusyId("");
    }
  };

  const exportAll = async () => {
    setExporting(true);
    setError("");

    try {
      const response = await api.get(
        "/public/hs100-examcenter-present",
        { skipAuth: true }
      );

      const allRows = unwrap(response) || [];

      const exportData = allRows.map((row) => ({
        District: row.districtName || "",
        Block: row.blockName || "",
        "Examination Center": row.examinationCenter || "",
        "Center Code": row.examinationCenterCode || "",
        "Students Allocated": row.studentsAllocated ?? 0,
        "Students Present": row.studentsAppeared ?? "",
        "Submitted By": row.studentsAppearedUpdatedBy || "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);

      worksheet["!cols"] = [
        { wch: 22 },
        { wch: 22 },
        { wch: 42 },
        { wch: 16 },
        { wch: 20 },
        { wch: 20 },
        { wch: 28 },
      ];

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "HS100 Present"
      );

      XLSX.writeFile(
        workbook,
        "HS100-Exam-Center-Present.xlsx"
      );
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to export HS100 data."
      );
    } finally {
      setExporting(false);
    }
  };

  const pendingCount = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.studentsAppeared === null ||
          r.studentsAppeared === undefined ||
          !String(r.studentsAppearedUpdatedBy || "").trim()
      ).length,
    [rows]
  );

  return (
    <main className="hs100-present-page">
      <section className="hs100-present-shell">
        <header className="hs100-present-header">
          <div className="eyebrow">
            HARYANA SUPER 100 · EXAM DAY
          </div>

          <h1>
            HS100 Examination (2027-29)-Students Present
          </h1>
        </header>

        <section className="hs100-present-filters">
          <label className="field">
            <span>District</span>

            <select
              value={draftFilters.districtId}
              onChange={(e) => onDistrictChange(e.target.value)}
            >
              <option value="">All Districts</option>

              {districts.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.districtName}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Examination Center</span>

            <select
              value={draftFilters.centerId}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  centerId: e.target.value,
                }))
              }
            >
              <option value="">All Examination Centers</option>

              {centers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.examinationCenter} (
                  {c.examinationCenterCode})
                </option>
              ))}
            </select>
          </label>

          {isAdmin && (
            <label className="hs100-present-check">
              <input
                type="checkbox"
                checked={draftFilters.pendingOnly}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    pendingOnly: e.target.checked,
                  }))
                }
              />
              <span>
                Only centers where count is not updated
              </span>
            </label>
          )}

          <div className="hs100-present-filter-actions">
            <button
              type="button"
              className="primary"
              onClick={applyFilters}
              disabled={loading}
            >
              Submit Filters
            </button>

            <button
              type="button"
              className="secondary"
              onClick={clearFilters}
              disabled={loading}
            >
              Clear
            </button>
          </div>
        </section>

        <div className="hs100-present-toolbar">
          <div>
            <strong>{rows.length}</strong>
            <span> examination centers</span>
            <small>
              {pendingCount} pending in current results
            </small>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="secondary"
              onClick={exportAll}
              disabled={exporting}
            >
              {exporting
                ? "Preparing Excel…"
                : "Export All to Excel"}
            </button>
          )}
        </div>

        {error && <div className="error">{error}</div>}

        {message && (
          <div className="success-message">{message}</div>
        )}

        <div className="table-wrap hs100-present-table-wrap">
          <table className="hs100-present-table">
            <thead>
              <tr>
                <th>District</th>
                <th>Exam Center</th>
                <th>Students Present</th>
                <th>Submitted By</th>
                <th>Submit</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="empty-row">
                    Loading examination centers…
                  </td>
                </tr>
              ) : rows.length ? (
                rows.map((row) => {
                  const validCount =
                    row._draftCount !== "" &&
                    Number.isInteger(Number(row._draftCount)) &&
                    Number(row._draftCount) >= 0;

                  const validName = Boolean(
                    String(row._draftUpdatedBy || "").trim()
                  );

                  const isComplete = validCount && validName;

                  return (
                    <tr key={row._id}>
                      <td>{row.districtName}</td>

                      <td>
                        <strong>{row.examinationCenter}</strong>
                        <small>
                          {row.examinationCenterCode}
                        </small>
                      </td>

                      <td>
                        <input
                          aria-label={`Students Present for ${row.examinationCenter}`}
                          type="number"
                          min="0"
                          step="1"
                          value={row._draftCount}
                          onChange={(e) =>
                            updateDraft(
                              row._id,
                              "_draftCount",
                              e.target.value
                            )
                          }
                          placeholder="Enter count"
                        />
                      </td>

                      <td>
                        <input
                          aria-label={`Submitted By for ${row.examinationCenter}`}
                          type="text"
                          value={row._draftUpdatedBy}
                          onChange={(e) =>
                            updateDraft(
                              row._id,
                              "_draftUpdatedBy",
                              e.target.value
                            )
                          }
                          placeholder="Enter your name"
                        />
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`primary hs100-present-save ${
                            !isComplete ? "is-incomplete" : ""
                          }`}
                          aria-disabled={
                            !isComplete || busyId === row._id
                          }
                          disabled={busyId === row._id}
                          onClick={() => saveRow(row)}
                        >
                          {busyId === row._id
                            ? "Saving…"
                            : "Submit"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" className="empty-row">
                    No HS100 examination centers found for the
                    selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="hs100-present-note">
          Only active HS100 examination centers are shown.
        </footer>
      </section>
    </main>
  );
}
