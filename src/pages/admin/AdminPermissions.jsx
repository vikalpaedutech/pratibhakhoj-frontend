import { useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import { api, unwrap } from "../../api/client";
import SearchableSelect from "../../components/SearchableSelect";

export default function AdminPermissions() {
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [targetType, setTargetType] = useState("role");
  const [targetId, setTargetId] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [userStates, setUserStates] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  const loadBase = async () => {
    try {
      const [roleResponse, userResponse, permissionResponse] = await Promise.all([
        api.get("/admin/users/roles"), api.get("/admin/users"), api.get("/admin/permissions"),
      ]);
      setRoles(unwrap(roleResponse) || []);
      setUsers(unwrap(userResponse) || []);
      setPermissions(unwrap(permissionResponse) || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load permissions.");
    }
  };

  useEffect(() => { loadBase(); }, []);

  const selectedRole = useMemo(() => roles.find((role) => String(role._id) === String(targetId)), [roles, targetId]);
  const selectedUser = useMemo(() => users.find((user) => String(user._id) === String(targetId)), [users, targetId]);
  const visiblePermissions = useMemo(() => permissions.filter((item) =>
    `${item.name} ${item.code} ${item.module} ${item.description || ""}`.toLowerCase().includes(search.toLowerCase())
  ), [permissions, search]);

  const loadTarget = async (type, id) => {
    setTargetType(type); setTargetId(id); setError(""); setMessage("");
    setSelected(new Set()); setUserStates({});
    if (!id) return;
    setLoading(true);
    try {
      const url = type === "role" ? `/admin/permissions/roles/${id}` : `/admin/permissions/users/${id}`;
      const data = unwrap(await api.get(url));
      const rows = data?.permissions || [];
      if (type === "role") setSelected(new Set(rows.filter((row) => row.isAllowed !== false).map((row) => row.code)));
      else {
        const next = {};
        (data?.effectivePermissions || rows.filter((row) => row.isAllowed !== false).map((row) => row.code)).forEach((code) => { next[code] = true; });
        setUserStates(next);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load target permissions.");
    } finally { setLoading(false); }
  };

  const changeTargetType = (type) => {
    setTargetType(type); setTargetId(""); setSelected(new Set()); setUserStates({}); setMessage(""); setError("");
  };

  const save = async () => {
    if (!targetId) { setError(`Select a ${targetType} first.`); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      if (targetType === "role") {
        await api.put(`/admin/permissions/roles/${targetId}`, { permissions: [...selected].map((code) => ({ code, isAllowed: true })) });
      } else {
        await api.put(`/admin/permissions/users/${targetId}`, { permissions: permissions.map((permission) => ({ code: permission.code, isAllowed: Boolean(userStates[permission.code]) })) });
      }
      setMessage("Permissions updated successfully.");
    } catch (err) { setError(err.response?.data?.message || "Unable to update permissions."); }
    finally { setSaving(false); }
  };

  const isChecked = (code) => targetType === "role" ? selected.has(code) : Boolean(userStates[code]);
  const togglePermission = (code, checked) => {
    if (targetType === "role") setSelected((current) => {
      const next = new Set(current); if (checked) next.add(code); else next.delete(code); return next;
    });
    else setUserStates((current) => {
      const next = { ...current }; if (checked) next[code] = true; else delete next[code]; return next;
    });
  };

  return (
    <AdminShell>
      <section className="admin-page">
        <div className="admin-page-head"><div><div className="eyebrow">ADMINISTRATION</div><h1>Permissions</h1><p>Control module and dashboard access through roles and individual users.</p></div></div>

        <div className="panel permission-target-panel">
          <div className="permission-target-tabs">
            <button type="button" className={targetType === "role" ? "active" : ""} onClick={() => changeTargetType("role")}>Role Permissions</button>
            <button type="button" className={targetType === "user" ? "active" : ""} onClick={() => changeTargetType("user")}>User Permissions</button>
          </div>
          <div className="permission-toolbar">
            <label className="field permission-target-select"><span>{targetType === "role" ? "Role *" : "User *"}</span>
              <SearchableSelect value={targetId} onChange={(event) => loadTarget(targetType, event.target.value)}>
                <option value="">Select {targetType === "role" ? "role" : "user"}</option>
                {(targetType === "role" ? roles : users).map((item) => <option key={item._id} value={item._id}>{targetType === "role" ? `${item.name} (${item.code})` : `${item.name} · ${item.contact}${item.userId ? ` · ${item.userId}` : ""}`}</option>)}
              </SearchableSelect>
            </label>
            <button type="button" className="primary permission-save-top" onClick={save} disabled={!targetId || loading || saving}>{saving ? "Saving…" : "Save Permissions"}</button>
          </div>
          {targetType === "role" && selectedRole && <div className="permission-target-info">{selectedRole.name} · {selectedRole.code}</div>}
          {targetType === "user" && selectedUser && <div className="permission-target-info">{selectedUser.name} · {selectedUser.contact} · {selectedUser.roleId?.name || "No role"}</div>}
        </div>

        <div className="panel permission-list-panel">
          <div className="panel-head permission-table-head"><div><h3>Available Permissions</h3><span>{targetType === "user" ? "Tick permissions to allow access. Unticked permissions inherit role access." : "Select the permissions this role should be allowed to access."}</span></div>
            <input className="permission-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search permissions…" aria-label="Search permissions" />
          </div>
          {error && <div className="error">{error}</div>}{message && <div className="success-message">{message}</div>}
          {loading ? <div className="empty-row">Loading permissions…</div> : permissions.length === 0 ? <div className="empty-row">No permissions available.</div> : (
            <div className="permission-table-wrap"><table className="permission-table"><thead><tr><th className="permission-sno">#</th><th>Permission</th><th className="permission-access">Access</th></tr></thead><tbody>
              {visiblePermissions.map((permission, index) => <tr key={permission._id}><td className="permission-sno">{index + 1}</td><td><strong>{permission.name}</strong><small>{permission.code} · {permission.module}</small>{permission.description && <p>{permission.description}</p>}</td><td className="permission-access"><label className="permission-check"><input type="checkbox" checked={isChecked(permission.code)} onChange={(event) => togglePermission(permission.code, event.target.checked)} disabled={!targetId} /><span>Allow</span></label></td></tr>)}
              {!visiblePermissions.length && <tr><td colSpan="3" className="permission-empty">No matching permissions.</td></tr>}
            </tbody></table></div>
          )}
        </div>
      </section>
    </AdminShell>
  );
}
