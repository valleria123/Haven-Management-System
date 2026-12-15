import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2, LayoutDashboard, ClipboardList, Users, BedDouble,
  CheckCircle2, AlertCircle, ArrowUpRight, RefreshCw,
  Wifi, Zap, Droplets, Sparkles, Search, Menu, Bell, CircleHelp,
  LogOut, LockKeyhole
} from "lucide-react";

const API = "http://localhost:5000/api";
const categories = ["Plumbing", "Electrical", "Housekeeping", "Wi-Fi Networks"];
const statuses = ["Open", "In Progress", "Resolved"];

function getSavedUser() {
  try {
    return JSON.parse(sessionStorage.getItem("hms_user") || "null");
  } catch {
    return null;
  }
}

function IconForCategory({ category }) {
  const props = { size: 16, strokeWidth: 1.8 };
  if (category === "Plumbing") return <Droplets {...props} />;
  if (category === "Electrical") return <Zap {...props} />;
  if (category === "Wi-Fi Networks") return <Wifi {...props} />;
  return <Sparkles {...props} />;
}

function App() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem("hms_token") || ""
  );
  const [user, setUser] = useState(getSavedUser);

  const [loginForm, setLoginForm] = useState({
    username: "",
    password: ""
  });
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [view, setView] = useState("warden");
  const [rooms, setRooms] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [residentSearch, setResidentSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [form, setForm] = useState({
    category: "Plumbing",
    description: ""
  });

  const [roomForm, setRoomForm] = useState({
    roomNumber: "",
    type: "Double",
    maxCapacity: "2"
  });

  const [residentForm, setResidentForm] = useState({
    studentName: "",
    studentId: "",
    roomNumber: ""
  });

  const [accountForm, setAccountForm] = useState({
    studentId: "",
    username: "",
    password: ""
  });

  const [addingRoom, setAddingRoom] = useState(false);
  const [addingResident, setAddingResident] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const isWarden = user?.role === "warden";

  const authFetch = useCallback((url, options = {}) => {
    const savedToken = sessionStorage.getItem("hms_token");

    return fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(savedToken
          ? { Authorization: `Bearer ${savedToken}` }
          : {})
      }
    });
  }, []);

  async function readResponse(response, fallbackMessage) {
    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
      sessionStorage.removeItem("hms_token");
      sessionStorage.removeItem("hms_user");
      setToken("");
      setUser(null);
      throw new Error("Your session expired. Please sign in again.");
    }

    if (!response.ok) {
      throw new Error(data.error || data.message || fallbackMessage);
    }

    return data;
  }

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");
    setLoggingIn(true);

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm)
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Invalid username or password.");
      }

      if (
        !data.token ||
        !data.user ||
        !["warden", "student"].includes(data.user.role)
      ) {
        throw new Error("The server returned an invalid login response.");
      }

      sessionStorage.setItem("hms_token", data.token);
      sessionStorage.setItem("hms_user", JSON.stringify(data.user));

      setToken(data.token);
      setUser(data.user);
      setView(data.user.role);
      setLoginForm({ username: "", password: "" });
      setError("");
      setNotice("");
    } catch (err) {
      setLoginError(err.message || "Unable to sign in.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem("hms_token");
    sessionStorage.removeItem("hms_user");

    setToken("");
    setUser(null);
    setView("warden");
    setRooms([]);
    setResidents([]);
    setTickets([]);
    setError("");
    setNotice("");
    setLoginError("");
    setSearch("");
    setResidentSearch("");
    setStatusFilter("All");
  }

  const loadData = useCallback(async () => {
    if (!token || !user) return;

    setLoading(true);
    setError("");

    try {
      if (user.role === "warden") {
        const [roomResponse, ticketResponse, residentResponse] =
          await Promise.all([
            authFetch(`${API}/rooms`),
            authFetch(`${API}/grievances`),
            authFetch(`${API}/residents`)
          ]);

        const roomData = await readResponse(
          roomResponse, "Could not load rooms."
        );
        const ticketData = await readResponse(
          ticketResponse, "Could not load grievances."
        );
        const residentData = await readResponse(
          residentResponse, "Could not load residents."
        );

        setRooms(Array.isArray(roomData) ? roomData : roomData.rooms || []);
        setTickets(
          Array.isArray(ticketData)
            ? ticketData
            : ticketData.grievances || []
        );
        setResidents(
          Array.isArray(residentData)
            ? residentData
            : residentData.residents || []
        );
      } else {
        const response = await authFetch(`${API}/grievances`);
        const data = await readResponse(
          response, "Could not load your grievances."
        );

        setTickets(Array.isArray(data) ? data : data.grievances || []);
        setRooms([]);
        setResidents([]);
      }
    } catch (err) {
      setError(
        `${err.message} Check that the backend is running at ${API}.`
      );
    } finally {
      setLoading(false);
    }
  }, [token, user, authFetch]);

  useEffect(() => {
    if (token && user) {
      setView(user.role);
      loadData();
    } else {
      setLoading(false);
    }
  }, [token, user, loadData]);

  // Automatically dismiss success and error messages after 4 seconds.
  useEffect(() => {
    if (!notice && !error) return;

    const timer = setTimeout(() => {
      setNotice("");
      setError("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [notice, error]);

  // Download data as a CSV file.
  function downloadCSV(filename, rows) {
    if (!rows.length) {
      setError("No data available to export.");
      return;
    }

    const headers = Object.keys(rows[0]);
    const escapeCSV = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) =>
        headers.map((header) => escapeCSV(row[header])).join(",")
      )
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setError("");
    setNotice(`${filename} downloaded successfully.`);
  }

  function exportResidents() {
    downloadCSV(
      "haven-residents.csv",
      residents.map((resident) => ({
        "Student Name": resident.studentName,
        "Student ID": resident.studentId,
        "Room Number":
          resident.roomNumber ??
          rooms.find(
            (room) => String(room.id) === String(resident.roomId)
          )?.roomNumber ??
          ""
      }))
    );
  }

  function exportGrievances() {
    downloadCSV(
      "haven-grievances.csv",
      tickets.map((ticket) => ({
        "Ticket ID": ticket.id,
        "Student Name": ticket.studentName,
        "Room Number": ticket.roomNumber,
        Category: ticket.category,
        Description: ticket.description,
        Status: ticket.status
      }))
    );
  }

  function roomCapacity(room) {
    return Number(room.maxCapacity ?? room.capacity ?? 0);
  }

  function roomAvailable(room) {
    return Math.max(
      0,
      roomCapacity(room) - Number(room.occupied || 0)
    );
  }

  const stats = useMemo(() => {
    const totalCapacity = rooms.reduce(
      (sum, room) => sum + roomCapacity(room), 0
    );
    const occupied = rooms.reduce(
      (sum, room) => sum + Number(room.occupied || 0), 0
    );

    return {
      rooms: rooms.length,
      available: rooms.reduce(
        (sum, room) => sum + roomAvailable(room), 0
      ),
      occupied,
      occupancyRate: totalCapacity > 0
        ? Math.round((occupied / totalCapacity) * 100)
        : 0,
      open: tickets.filter(
        (ticket) => ticket.status !== "Resolved"
      ).length,
      openTickets: tickets.filter(
        (ticket) => ticket.status === "Open"
      ).length,
      inProgressTickets: tickets.filter(
        (ticket) => ticket.status === "In Progress"
      ).length,
      resolvedTickets: tickets.filter(
        (ticket) => ticket.status === "Resolved"
      ).length
    };
  }, [rooms, tickets]);

  const filteredTickets = tickets.filter((ticket) => {
    const query = search.toLowerCase();

    const matchesSearch = [
      ticket.studentName,
      ticket.roomNumber,
      ticket.category,
      ticket.description
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(query)
    );

    return matchesSearch &&
      (statusFilter === "All" || ticket.status === statusFilter);
  });

  const filteredResidents = residents.filter((resident) => {
    const query = residentSearch.trim().toLowerCase();

    const roomNumber =
      resident.roomNumber ??
      rooms.find(
        (room) => String(room.id) === String(resident.roomId)
      )?.roomNumber ??
      "";

    return [
      resident.studentName,
      resident.studentId,
      roomNumber
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(query)
    );
  });

  async function roomAction(room, action) {
    setNotice("");
    setError("");

    try {
      const response = await authFetch(
        `${API}/rooms/${room.id}/${action}`,
        { method: "POST" }
      );

      await readResponse(response, "Room update failed.");
      setNotice(`Room ${room.roomNumber} updated successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not update room.");
    }
  }

  async function submitRoom(event) {
    event.preventDefault();
    setNotice("");
    setError("");
    setAddingRoom(true);

    try {
      const response = await authFetch(`${API}/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomNumber: roomForm.roomNumber.trim(),
          type: roomForm.type,
          maxCapacity: Number(roomForm.maxCapacity),
          capacity: Number(roomForm.maxCapacity)
        })
      });

      const data = await readResponse(response, "Could not add room.");

      setRoomForm({
        roomNumber: "",
        type: "Double",
        maxCapacity: "2"
      });

      setNotice(`Room ${data.roomNumber || ""} added successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not add room.");
    } finally {
      setAddingRoom(false);
    }
  }

  async function submitResident(event) {
    event.preventDefault();
    setNotice("");
    setError("");
    setAddingResident(true);

    try {
      const response = await authFetch(`${API}/residents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: residentForm.studentName.trim(),
          studentId: residentForm.studentId.trim(),
          roomNumber: residentForm.roomNumber
        })
      });

      await readResponse(response, "Could not allocate resident.");

      setResidentForm({
        studentName: "",
        studentId: "",
        roomNumber: ""
      });

      setNotice(
        "Resident allocated. You can now create their student login below."
      );
      await loadData();
    } catch (err) {
      setError(err.message || "Could not allocate resident.");
    } finally {
      setAddingResident(false);
    }
  }

  async function createStudentAccount(event) {
    event.preventDefault();
    if (creatingAccount) return;

    setNotice("");
    setError("");

    const studentId = accountForm.studentId.trim();
    const username = accountForm.username.trim();
    const password = accountForm.password;

    if (!studentId || !username || !password) {
      setError("Please fill in all student login fields.");
      return;
    }

    if (username.length < 3) {
      setError("Username must contain at least 3 characters.");
      return;
    }

    if (password.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    setCreatingAccount(true);

    try {
      const response = await authFetch(`${API}/auth/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, username, password })
      });

      await readResponse(response, "Could not create student account.");

      setAccountForm({
        studentId: "",
        username: "",
        password: ""
      });

      setNotice(`Student login "${username}" created successfully!`);
    } catch (err) {
      setError(
        err.message ||
        "Unable to create the student login. Please try again."
      );
    } finally {
      setCreatingAccount(false);
    }
  }

  async function checkoutResident(resident) {
    setNotice("");
    setError("");

    try {
      const response = await authFetch(
        `${API}/residents/${resident.id}/check-out`,
        { method: "POST" }
      );

      await readResponse(response, "Could not check out resident.");
      setNotice("Resident checked out successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Could not check out resident.");
    }
  }

  async function submitTicket(event) {
    event.preventDefault();
    setNotice("");
    setError("");

    try {
      const response = await authFetch(`${API}/grievances`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      await readResponse(response, "Could not submit grievance.");

      setForm({ category: "Plumbing", description: "" });
      setNotice("Your grievance has been submitted.");
      await loadData();
    } catch (err) {
      setError(err.message || "Could not submit grievance.");
    }
  }

  async function changeStatus(ticketId, status) {
    setNotice("");
    setError("");

    try {
      const response = await authFetch(
        `${API}/grievances/${ticketId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status })
        }
      );

      await readResponse(response, "Could not update grievance.");
      setNotice(`Ticket #${ticketId} moved to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not update grievance.");
    }
  }

  if (!token || !user) {
    return (
      <div className="app-shell">
        <main
          className="main-area"
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: "24px"
          }}
        >
          <section
            className="section-card form-card"
            style={{ width: "100%", maxWidth: "430px" }}
          >
            <div className="form-title-icon">
              <LockKeyhole size={22} />
            </div>

            <h2>Welcome to haven.</h2>
            <p className="form-intro">
              Sign in to access your hostel workspace.
            </p>

            {loginError && (
              <div className="alert error">
                <AlertCircle size={17} /> {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="grievance-form">
              <label>
                Username
                <input
                  value={loginForm.username}
                  onChange={(e) =>
                    setLoginForm({ ...loginForm, username: e.target.value })
                  }
                  placeholder="Enter your username"
                  autoComplete="username"
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(e) =>
                    setLoginForm({ ...loginForm, password: e.target.value })
                  }
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
              </label>

              <button
                className="submit-button"
                type="submit"
                disabled={loggingIn}
              >
                {loggingIn ? "Signing in…" : "Sign in"}
                <ArrowUpRight size={17} />
              </button>
            </form>

            <p className="form-intro" style={{ marginTop: "18px" }}>
              Use the login details provided by your hostel administrator.
            </p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Building2 size={22} /></div>
          <div>
            <strong>haven<span>.</span></strong>
            <small>HOSTEL OPERATIONS</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        <button className="nav-item active">
          {isWarden
            ? <><LayoutDashboard size={18} /> Warden dashboard</>
            : <><ClipboardList size={18} /> Student portal</>}
        </button>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <strong>Need a hand?</strong>
            <p>
              {isWarden
                ? "Manage room capacity and resolve resident issues in one place."
                : "Submit a grievance and track its progress here."}
            </p>
          </div>

          <div className="profile">
            <div className="avatar">
              {(user.username || "U").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <strong>{user.username}</strong>
              <small>{isWarden ? "Warden account" : "Student account"}</small>
            </div>
            <span className="online-dot" />
          </div>

          <button
            className="nav-item"
            onClick={handleLogout}
            style={{ marginTop: "10px" }}
          >
            <LogOut size={18} /> Log out
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand">
            <Menu size={20} />
            <strong>haven<span>.</span></strong>
          </div>

          <div className="breadcrumb">
            Workspace <span>/</span> {isWarden ? "Overview" : "Resident portal"}
          </div>

          <div className="top-actions">
            <span className="live-label"><span /> Connected</span>
            <button className="icon-button" title="Notifications">
              <Bell size={18} /><i />
            </button>
            <div className="mini-avatar">
              {(user.username || "U").slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">HOSTEL OPERATIONS</div>
              <h1>
                {isWarden ? "Good day, Warden" : "Resident help centre"}
                <span className="heading-period">.</span>
              </h1>
              <p>
                {isWarden
                  ? "Here's what's happening across your residence today."
                  : "Raise an issue and keep track of your hostel experience."}
              </p>
            </div>

            <button className="secondary-button" onClick={loadData}>
              <RefreshCw size={15} /> Refresh data
            </button>
          </div>

          {error && (
            <div className="alert error">
              <AlertCircle size={17} /> {error}
            </div>
          )}

          {notice && (
            <div className="alert success">
              <CheckCircle2 size={17} /> {notice}
            </div>
          )}

          {loading && (
            <div className="loading-line">Connecting to your workspace…</div>
          )}

          {isWarden ? (
            <>
              <section className="stats-grid">
                <StatCard
                  icon={<Building2 size={19} />}
                  label="Total rooms"
                  value={stats.rooms}
                  foot="Across all blocks"
                  tone="purple"
                />
                <StatCard
                  icon={<BedDouble size={19} />}
                  label="Beds occupied"
                  value={stats.occupied}
                  foot={`${stats.available} beds available`}
                  tone="blue"
                />
                <StatCard
                  icon={<Users size={19} />}
                  label="Available beds"
                  value={stats.available}
                  foot="Ready for allocation"
                  tone="green"
                />
                <StatCard
                  icon={<ClipboardList size={19} />}
                  label="Active grievances"
                  value={stats.open}
                  foot="Awaiting resolution"
                  tone="orange"
                />
              </section>

              <section className="section-card" style={{ marginBottom: "24px" }}>
                <div className="section-heading">
                  <div>
                    <h2>Grievance overview</h2>
                    <p>Track the status of resident requests at a glance</p>
                  </div>
                </div>

                <div
                  className="stats-grid"
                  style={{
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))"
                  }}
                >
                  <StatCard
                    icon={<AlertCircle size={19} />}
                    label="New"
                    value={stats.openTickets}
                    foot="Awaiting action"
                    tone="orange"
                  />
                  <StatCard
                    icon={<RefreshCw size={19} />}
                    label="In progress"
                    value={stats.inProgressTickets}
                    foot="Being addressed"
                    tone="blue"
                  />
                  <StatCard
                    icon={<CheckCircle2 size={19} />}
                    label="Resolved"
                    value={stats.resolvedTickets}
                    foot="Successfully completed"
                    tone="green"
                  />
                </div>

                <p style={{ marginBottom: 0 }}>
                  Overall room occupancy: <strong>{stats.occupancyRate}%</strong>
                </p>
                <div className="progress-track" style={{ marginTop: "10px" }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${stats.occupancyRate}%` }}
                  />
                </div>
              </section>

              <section className="section-card rooms-section">
                <div className="section-heading">
                  <div>
                    <h2>Room availability</h2>
                    <p>Manage occupancy and bed allocation</p>
                  </div>
                  <div className="legend">
                    <span className="legend-dot available" /> Available
                    <span className="legend-dot full" /> Full
                  </div>
                </div>

                <div
                  className="add-room-panel"
                  style={{
                    padding: "18px",
                    marginBottom: "20px",
                    border: "1px solid var(--line, #e5e7eb)",
                    borderRadius: "12px"
                  }}
                >
                  <h3 style={{ marginTop: 0, marginBottom: "6px" }}>Add a room</h3>
                  <p style={{ marginTop: 0, marginBottom: "14px" }}>
                    Add a new room to your hostel without editing the code.
                  </p>

                  <form
                    onSubmit={submitRoom}
                    className="grievance-form"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                      gap: "12px",
                      alignItems: "end"
                    }}
                  >
                    <label>
                      Room number
                      <input
                        value={roomForm.roomNumber}
                        onChange={(e) =>
                          setRoomForm({ ...roomForm, roomNumber: e.target.value })
                        }
                        placeholder="e.g. 207"
                        required
                        maxLength={20}
                      />
                    </label>

                    <label>
                      Room type
                      <select
                        value={roomForm.type}
                        onChange={(e) =>
                          setRoomForm({ ...roomForm, type: e.target.value })
                        }
                      >
                        <option value="Single">Single</option>
                        <option value="Double">Double</option>
                        <option value="Triple">Triple</option>
                        <option value="Quadruple">Quadruple</option>
                      </select>
                    </label>

                    <label>
                      Bed capacity
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={roomForm.maxCapacity}
                        onChange={(e) =>
                          setRoomForm({ ...roomForm, maxCapacity: e.target.value })
                        }
                        required
                      />
                    </label>

                    <button
                      className="submit-button"
                      type="submit"
                      disabled={addingRoom}
                      style={{ marginTop: 0 }}
                    >
                      {addingRoom ? "Adding room…" : "+ Add room"}
                    </button>
                  </form>
                </div>

                <div className="room-grid">
                  {rooms.map((room) => {
                    const capacity = roomCapacity(room);
                    const occupied = Number(room.occupied || 0);
                    const full = occupied >= capacity;
                    const empty = occupied === 0;

                    return (
                      <article
                        className={`room-card ${full ? "room-full" : ""}`}
                        key={room.id ?? room.roomNumber}
                      >
                        <div className="room-card-top">
                          <div className="room-icon"><Building2 size={18} /></div>
                          <span className={`status-pill ${full ? "pill-full" : "pill-available"}`}>
                            <span /> {full ? "Full" : "Available"}
                          </span>
                        </div>

                        <h3>Room {room.roomNumber}</h3>
                        <p className="room-type">{room.type} sharing</p>

                        <div className="occupancy">
                          <div className="occupancy-label">
                            <span>Occupancy</span>
                            <strong>{occupied} <i>/ {capacity}</i></strong>
                          </div>
                          <div className="progress-track">
                            <div
                              className={`progress-fill ${full ? "fill-full" : ""}`}
                              style={{
                                width: `${
                                  capacity > 0
                                    ? Math.min(100, occupied / capacity * 100)
                                    : 0
                                }%`
                              }}
                            />
                          </div>
                        </div>

                        <div className="room-actions">
                          <button
                            className="small-button primary"
                            disabled={full}
                            onClick={() => roomAction(room, "check-in")}
                          >
                            + Check in
                          </button>
                          <button
                            className="small-button"
                            disabled={empty}
                            onClick={() => roomAction(room, "check-out")}
                          >
                            Check out
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {!rooms.length && !loading && (
                    <div className="empty-state">No room data found.</div>
                  )}
                </div>
              </section>

              <section className="section-card">
                <div className="section-heading">
                  <div>
                    <h2>Resident allocation</h2>
                    <p>Register residents and assign available rooms</p>
                  </div>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    <span className="count-badge">{residents.length} residents</span>
                    <button className="secondary-button" type="button" onClick={exportResidents}>
                      Download Residents CSV
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={submitResident}
                  className="grievance-form"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px",
                    alignItems: "end",
                    marginBottom: "20px"
                  }}
                >
                  <label>
                    Student name
                    <input
                      value={residentForm.studentName}
                      onChange={(e) =>
                        setResidentForm({ ...residentForm, studentName: e.target.value })
                      }
                      placeholder="Enter full name"
                      required
                      maxLength={100}
                    />
                  </label>

                  <label>
                    Student ID
                    <input
                      value={residentForm.studentId}
                      onChange={(e) =>
                        setResidentForm({ ...residentForm, studentId: e.target.value })
                      }
                      placeholder="e.g. HMS102"
                      required
                      maxLength={50}
                    />
                  </label>

                  <label>
                    Assign room
                    <select
                      value={residentForm.roomNumber}
                      onChange={(e) =>
                        setResidentForm({ ...residentForm, roomNumber: e.target.value })
                      }
                      required
                    >
                      <option value="">Select available room</option>
                      {rooms
                        .filter((room) => roomAvailable(room) > 0)
                        .map((room) => (
                          <option
                            key={room.id ?? room.roomNumber}
                            value={room.roomNumber}
                          >
                            Room {room.roomNumber} — {roomAvailable(room)} bed(s) available
                          </option>
                        ))}
                    </select>
                  </label>

                  <button
                    className="submit-button"
                    type="submit"
                    disabled={addingResident || !rooms.some((room) => roomAvailable(room) > 0)}
                    style={{ marginTop: 0 }}
                  >
                    {addingResident ? "Allocating…" : "Allocate resident"}
                  </button>
                </form>

                <div className="search-box" style={{ marginBottom: "16px" }}>
                  <Search size={16} />
                  <input
                    type="text"
                    value={residentSearch}
                    onChange={(e) => setResidentSearch(e.target.value)}
                    placeholder="Search by student name, ID, or room number..."
                    aria-label="Search residents"
                  />
                  {residentSearch && (
                    <button
                      type="button"
                      className="small-button"
                      onClick={() => setResidentSearch("")}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="ticket-list">
                  {filteredResidents.map((resident) => (
                    <div className="ticket-row" key={resident.id}>
                      <div className="ticket-category-icon"><Users size={16} /></div>
                      <div className="ticket-content">
                        <div className="ticket-title-line">
                          <strong>{resident.studentName}</strong>
                          <span className="ticket-id">ID: {resident.studentId}</span>
                        </div>
                        <div className="ticket-meta">
                          <span>
                            Room {resident.roomNumber ||
                              rooms.find((room) => String(room.id) === String(resident.roomId))?.roomNumber ||
                              "—"}
                          </span>
                          <span>Resident</span>
                        </div>
                      </div>
                      <button
                        className="small-button"
                        type="button"
                        onClick={() => checkoutResident(resident)}
                      >
                        Check out
                      </button>
                    </div>
                  ))}

                  {!filteredResidents.length && (
                    <div className="empty-state">
                      {residents.length === 0
                        ? "No residents allocated yet."
                        : "No residents match your search."}
                    </div>
                  )}
                </div>
              </section>

              <section className="section-card">
                <div className="section-heading">
                  <div>
                    <h2>Create student login</h2>
                    <p>
                      First allocate the resident above, then use their exact
                      Student ID to create login credentials.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={createStudentAccount}
                  className="grievance-form"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px",
                    alignItems: "end"
                  }}
                >
                  <label>
                    Student ID
                    <input
                      value={accountForm.studentId}
                      onChange={(e) =>
                        setAccountForm({ ...accountForm, studentId: e.target.value })
                      }
                      placeholder="Allocated student ID"
                      required
                    />
                  </label>
                  <label>
                    Login username
                    <input
                      value={accountForm.username}
                      onChange={(e) =>
                        setAccountForm({ ...accountForm, username: e.target.value })
                      }
                      placeholder="Choose username"
                      minLength={3}
                      required
                    />
                  </label>
                  <label>
                    Temporary password
                    <input
                      type="password"
                      value={accountForm.password}
                      onChange={(e) =>
                        setAccountForm({ ...accountForm, password: e.target.value })
                      }
                      placeholder="At least 12 characters"
                      minLength={12}
                      required
                    />
                  </label>
                  <button
                    className="submit-button"
                    type="submit"
                    disabled={creatingAccount}
                    style={{
                      marginTop: 0,
                      opacity: creatingAccount ? 0.7 : 1,
                      cursor: creatingAccount ? "wait" : "pointer"
                    }}
                  >
                    {creatingAccount ? "Creating account…" : "Create student login"}
                  </button>
                </form>
              </section>

              <section className="section-card grievance-section">
                <div className="section-heading">
                  <div>
                    <h2>Grievance inbox</h2>
                    <p>Review and manage resident requests</p>
                  </div>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    <span className="count-badge">{tickets.length} tickets</span>
                    <button className="secondary-button" type="button" onClick={exportGrievances}>
                      Download Grievances CSV
                    </button>
                  </div>
                </div>

                <TicketTools
                  search={search}
                  setSearch={setSearch}
                  statusFilter={statusFilter}
                  setStatusFilter={setStatusFilter}
                />

                <div className="ticket-list">
                  {filteredTickets.map((ticket) => (
                    <TicketRow key={ticket.id} ticket={ticket} onStatus={changeStatus} />
                  ))}
                  {!filteredTickets.length && (
                    <div className="empty-state">
                      No grievances match these filters.
                    </div>
                  )}
                </div>
              </section>
            </>
          ) : (
            <div className="student-layout">
              <section className="section-card form-card">
                <div className="form-title-icon"><ClipboardList size={22} /></div>
                <h2>Submit a grievance</h2>
                <p className="form-intro">
                  Tell us what's wrong. Your request will be sent directly to
                  the warden's inbox. Your identity and room are taken from
                  your student account.
                </p>

                <form onSubmit={submitTicket} className="grievance-form">
                  <label>
                    Issue category
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      {categories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Describe the issue
                    <textarea
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Please share the details so our team can help…"
                      rows={5}
                      required
                      maxLength={1500}
                    />
                  </label>

                  <button className="submit-button" type="submit">
                    Submit grievance <ArrowUpRight size={17} />
                  </button>
                </form>
              </section>

              <section className="section-card resident-tickets">
                <div className="section-heading">
                  <div>
                    <h2>My grievances</h2>
                    <p>Track your submitted requests</p>
                  </div>
                  <span className="count-badge">{tickets.length}</span>
                </div>

                {tickets.slice(0, 5).map((ticket) => (
                  <div className="resident-ticket" key={ticket.id}>
                    <div className="category-icon">
                      <IconForCategory category={ticket.category} />
                    </div>
                    <div className="resident-ticket-main">
                      <strong>{ticket.category}</strong>
                      <p>Room {ticket.roomNumber} · #{ticket.id}</p>
                      <small>{ticket.description}</small>
                    </div>
                    <StatusBadge status={ticket.status} />
                  </div>
                ))}

                {!tickets.length && (
                  <div className="empty-state">
                    You haven't submitted any grievances yet.
                  </div>
                )}
              </section>
            </div>
          )}

          <footer className="footer">
            <span>© 2026 Haven Residence Systems</span>
            <span><span className="footer-dot" /> All changes sync with the API</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

function StatCard({ icon, label, value, foot, tone }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </article>
  );
}

function TicketTools({ search, setSearch, statusFilter, setStatusFilter }) {
  return (
    <div className="ticket-tools">
      <div className="search-box">
        <Search size={16} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tickets…"
        />
      </div>
      <select
        aria-label="Filter by status"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
      >
        <option>All</option>
        {statuses.map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
    </div>
  );
}

function TicketRow({ ticket, onStatus }) {
  return (
    <div className="ticket-row">
      <div className="ticket-category-icon">
        <IconForCategory category={ticket.category} />
      </div>
      <div className="ticket-content">
        <div className="ticket-title-line">
          <strong>{ticket.category}</strong>
          <span className="ticket-id">#{ticket.id}</span>
          <StatusBadge status={ticket.status} />
        </div>
        <p>{ticket.description}</p>
        <div className="ticket-meta">
          <span>{ticket.studentName}</span>
          <span>Room {ticket.roomNumber}</span>
        </div>
      </div>
      <div className="ticket-status-control">
        <label htmlFor={`status-${ticket.id}`}>Update status</label>
        <select
          id={`status-${ticket.id}`}
          value={ticket.status}
          onChange={(e) => onStatus(ticket.id, e.target.value)}
        >
          {statuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const cls =
    status === "Resolved"
      ? "status-resolved"
      : status === "In Progress"
        ? "status-progress"
        : "status-open";

  return (
    <span className={`ticket-status ${cls}`}>
      <span /> {status}
    </span>
  );
}

export default App;