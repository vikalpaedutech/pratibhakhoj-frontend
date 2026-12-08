import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";

const emptyReport = {
  rows: [],
  schoolRows: [],
  totalStudents: 0,
  totalCapacity: 0,
  totalAllocated: 0,
  unassignedStudents: 0,
};

export default function AllocationReport() {
  const [examType, setExamType] = useState("MB");
  const [activeTab, setActiveTab] = useState("allocation");
  const [report, setReport] = useState(emptyReport);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (type = examType) => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/admin/admit-cards/allocation-report", { params: { examType: type } });
      setReport({ ...emptyReport, ...(unwrap(response) || {}) });
    } catch (e) {
      setError(e.response?.data?.message || "Unable to load allocation report.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(examType); }, [examType]);

  const rows = report.rows || [];
  const schoolRows = report.schoolRows || [];
  const overCapacity = rows.filter(row => !row.unassigned && row.studentsAllocation > row.capacity).length;

  const exportExcel = () => {
    const allocationData = rows.map(row => ({
      District: row.district || "",
      Block: row.block || "",
      "Examination Center": row.examinationCenter || "",
      "Exam Type": row.examType || examType,
      Capacity: Number(row.capacity || 0),
      "Students Allocation": Number(row.studentsAllocation || 0),
    }));
    const schoolData = schoolRows.map(row => ({
      District: row.district || "",
      Block: row.block || "",
      School: row.school || "",
      Centers: row.centers || "",
      ExaminationCenterDistrict: row.examinationCenterDistrict || "",
      ExaminationCenterBlock: row.examinationCenterBlock || "",
      ExamType: row.examType || examType,
    }));
    const excelAllocationData = (report.excelAllocationRows || []).map(row => ({ ...row }));
    const revisedAllocationData = (report.revisedAllocationRows || []).map(row => ({
      District: row.district || "",
      Block: row.block || "",
      "Examination Center": row.examinationCenter || "",
      "Exam Type": row.examType || examType,
      Capacity: Number(row.capacity || 0),
      "Students Allocation": Number(row.studentsAllocation || 0),
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(allocationData), "Allocation Report");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(schoolData), "School Center Mapping");
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(excelAllocationData),
      "Revised Allocation"
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(revisedAllocationData),
      "Allocation Report Revised"
    );
    XLSX.writeFile(workbook, `Allocation_Report_${examType}.xlsx`);
  };

  return <AdminShell>
    <section className="dashboard">
      <div className="dash-head">
        <div>
          <div className="eyebrow">ADMINISTRATION</div>
          <h2>Allocation Report</h2>
          <p>Preview center-wise student allocation against the capacity provided by DSS, before admit cards are generated.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="secondary" onClick={() => load()} disabled={loading}>
            {loading ? "Loading..." : "Refresh Report"}
          </button>
          <button type="button" onClick={exportExcel} disabled={loading}>
            Export Excel
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="form-grid" style={{ alignItems: "end" }}>
          <label className="field">
            <span>Exam Type</span>
            <select value={examType} onChange={e => setExamType(e.target.value)}>
              <option value="MB">Mission Buniyaad (MB)</option>
              <option value="HS100">Haryana Super 100 (HS100)</option>
            </select>
          </label>
        </div>

        {error && <div className="error">{error}</div>}

        <div className="form-grid" style={{ marginTop: 18 }}>
          <div className="stat-card"><span>Total Students</span><strong>{report.totalStudents ?? 0}</strong></div>
          <div className="stat-card"><span>Total Center Capacity</span><strong>{report.totalCapacity ?? 0}</strong></div>
          <div className="stat-card"><span>Students Allocation</span><strong>{report.totalAllocated ?? 0}</strong></div>
          <div className="stat-card"><span>Students Without Center</span><strong>{report.unassignedStudents ?? 0}</strong></div>
        </div>

        {overCapacity > 0 && <div className="error" style={{ marginTop: 14 }}>
          {overCapacity} center(s) have allocations above the reported capacity.
        </div>}

        <div style={{ display: "flex", gap: 8, marginTop: 22, borderBottom: "1px solid var(--border,#e4e7ec)", flexWrap: "wrap" }}>
          <button type="button" className={activeTab === "allocation" ? "" : "secondary"} onClick={() => setActiveTab("allocation")}>
            Center Allocation Report
          </button>
          <button type="button" className={activeTab === "school" ? "" : "secondary"} onClick={() => setActiveTab("school")}>
            School-wise Center Mapping
          </button>
        </div>

        {activeTab === "allocation" ? (
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table>
              <thead><tr>
                <th>District</th><th>Block</th><th>Examination Center</th><th>Exam Type</th><th>Capacity</th><th>Students Allocation</th>
              </tr></thead>
              <tbody>
                {rows.map(row => <tr key={row.examinationCenterId}>
                  <td>{row.district || "-"}</td><td>{row.block || "-"}</td><td>{row.examinationCenter || "-"}</td>
                  <td>{row.examType}</td><td>{row.capacity}</td>
                  <td style={{ fontWeight: 700, color: row.studentsAllocation > row.capacity ? "#b42318" : "inherit" }}>{row.studentsAllocation}</td>
                </tr>)}
                {!loading && rows.length === 0 && <tr><td colSpan="6">No active examination centers found for this exam type.</td></tr>}
                {loading && <tr><td colSpan="6">Loading allocation data...</td></tr>}
              </tbody>
              {rows.length > 0 && <tfoot><tr><th colSpan="4">Total</th><th>{report.totalCapacity}</th><th>{report.totalAllocated}</th></tr></tfoot>}
            </table>
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table>
              <thead><tr>
                <th>District</th>
                <th>Block</th>
                <th>School</th>
                <th>Centers</th>
                <th>Examination Center District</th>
                <th>Examination Center Block</th>
                <th>Exam Type</th>
              </tr></thead>
              <tbody>
                {schoolRows.map((row, index) => <tr key={`${row.school}-${row.centers}-${index}`}>
                  <td>{row.district || "-"}</td>
                  <td>{row.block || "-"}</td>
                  <td>{row.school || "-"}</td>
                  <td>{row.centers || "-"}</td>
                  <td>{row.examinationCenterDistrict || "-"}</td>
                  <td>{row.examinationCenterBlock || "-"}</td>
                  <td>{row.examType || examType}</td>
                </tr>)}
                {!loading && schoolRows.length === 0 && <tr><td colSpan="7">No school-wise center allocation found for this exam type.</td></tr>}
                {loading && <tr><td colSpan="7">Loading school-wise allocation data...</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        <p style={{ marginTop: 14, fontSize: 13, color: "var(--muted,#667085)" }}>
          Allocation includes all active registered students, whether verified or not. Students from schools with a saved center preference are counted at that center. Students without a preference are distributed as evenly as possible among active centers in their own block. The school-wise tab shows one row for each school and assigned examination-center combination. This is a preview only; it does not generate admit cards or save allocations.
        </p>
      </div>
    </section>
  </AdminShell>;
}
