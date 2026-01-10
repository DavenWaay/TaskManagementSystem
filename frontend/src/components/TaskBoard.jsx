import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import './TaskBoard.css';

const STATUS = [
  { key: 'todo', label: 'To Do' },
  { key: 'in-progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
];

function isOverdue(dateStr) {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    // overdue if strictly before today
    return d < new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } catch {
    return false;
  }
}

export default function TaskBoard() {
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);

  const [errorMsg, setErrorMsg] = useState('');

  const [modal, setModal] = useState(null); // 'user' | 'project' | 'task' | null

  const [userForm, setUserForm] = useState({ name: '', email: '' });
  const [projectForm, setProjectForm] = useState({ name: '', description: '', startDate: '', endDate: '' });
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    status: 'todo',
    deadline: '',
    projectId: '',
    userId: '',
  });

  // Normalize incoming API shapes (TypeORM returns numbers, but sometimes SQLite/serialization can surface strings)
  const normalizedTasks = useMemo(() => {
    return tasks.map((t) => ({
      ...t,
      projectId: Number(t.projectId),
      userId: Number(t.userId),
    }));
  }, [tasks]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId],
  );

  const filteredTasks = useMemo(() => {
    if (!activeProjectId) return tasks;
    const pid = Number(activeProjectId);
    return normalizedTasks.filter((t) => Number(t.projectId) === pid);
  }, [normalizedTasks, activeProjectId, tasks]);

  const tasksByStatus = useMemo(() => {
    const map = { todo: [], 'in-progress': [], completed: [] };
    for (const t of filteredTasks) {
      const key = map[t.status] ? t.status : 'todo';
      map[key].push(t);
    }
    // sort by soonest deadline first
    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    }
    return map;
  }, [filteredTasks]);

  async function loadAll() {
    try {
      const [p, u] = await Promise.all([api.getProjects(), api.getUsers()]);
      setProjects(p.data);
      setUsers(u.data);

      // Default the active project if none selected.
      let pid = activeProjectId;
      if (!pid && p.data.length) {
        pid = p.data[0].id;
        setActiveProjectId(pid);
      }

      // Load tasks for the selected project (makes the "click a project -> see tasks" behavior reliable)
      if (pid) {
        const tr = await api.getTasksByProject(pid);
        setTasks(tr.data);
      } else {
        const tr = await api.getTasks();
        setTasks(tr.data);
      }

      setErrorMsg('');
    } catch (e) {
      console.error('Failed to load data', e);
      setErrorMsg('Could not load data from the API. Is the backend running on http://localhost:3000 ?');
    }
  }

  // Whenever the active project changes, reload tasks for that project.
  useEffect(() => {
    if (!activeProjectId) return;
    api
      .getTasksByProject(activeProjectId)
      .then((r) => {
        setTasks(r.data);
        setErrorMsg('');
      })
      .catch((e) => {
        console.error('Failed to load tasks by project', e);
        setErrorMsg('Could not load tasks for the selected project.');
      });
  }, [activeProjectId]);

  useEffect(() => {
    loadAll().catch((e) => console.error('Failed to load data', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const all = tasks.length;
    const done = tasks.filter((t) => t.status === 'completed').length;
    const overdue = tasks.filter((t) => t.status !== 'completed' && isOverdue(t.deadline)).length;
    return { all, done, overdue, projects: projects.length, users: users.length };
  }, [tasks, projects.length, users.length]);

  async function onCreateUser(e) {
    e.preventDefault();
    await api.createUser(userForm);
    setUserForm({ name: '', email: '' });
    setModal(null);
    await loadAll();
  }

  async function onCreateProject(e) {
    e.preventDefault();
    const res = await api.createProject(projectForm);
    setProjectForm({ name: '', description: '', startDate: '', endDate: '' });
    setModal(null);
    await loadAll();
    if (res?.data?.id) setActiveProjectId(res.data.id);
  }

  async function onCreateTask(e) {
    e.preventDefault();
    await api.createTask({
      ...taskForm,
      projectId: Number(taskForm.projectId),
      userId: Number(taskForm.userId),
    });
    setTaskForm({ title: '', description: '', status: 'todo', deadline: '', projectId: '', userId: '' });
    setModal(null);
    await loadAll();
  }

  async function onMoveTask(taskId, status) {
    // Optimistic UI: update locally first so the dropdown doesn't feel stuck.
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
    try {
      await api.updateTask(taskId, { status });
      // Refresh tasks for the currently selected project.
      if (activeProjectId) {
        const tr = await api.getTasksByProject(activeProjectId);
        setTasks(tr.data);
      } else {
        await loadAll();
      }
    } catch (e) {
      console.error('Failed to update task status', e);
      setErrorMsg('Failed to update task status. Check the backend and try again.');
      if (activeProjectId) {
        try {
          const tr = await api.getTasksByProject(activeProjectId);
          setTasks(tr.data);
        } catch {
          // ignore
        }
      }
    }
  }

  async function onDeleteTask(taskId) {
    if (!window.confirm('Delete this task?')) return;
    await api.deleteTask(taskId);
    await loadAll();
  }

  async function onDeleteProject(projectId) {
    if (!window.confirm('Delete this project (and its tasks)?')) return;
    await api.deleteProject(projectId);
    await loadAll();
    setActiveProjectId((prev) => {
      if (prev !== projectId) return prev;
      const remaining = projects.filter((p) => p.id !== projectId);
      return remaining[0]?.id ?? null;
    });
  }

  return (
    <div className="tb">
      {errorMsg ? (
        <div className="tb__error" role="alert">
          {errorMsg}
        </div>
      ) : null}
      <header className="tb__topbar">
        <div>
          <h1 className="tb__title">TaskBoard</h1>
          <div className="tb__subtitle">A simple project + task dashboard.</div>
        </div>
        <div className="tb__actions">
          <button className="btn" onClick={() => setModal('user')}>+ User</button>
          <button className="btn" onClick={() => setModal('project')}>+ Project</button>
          <button className="btn btn--primary" onClick={() => {
            setTaskForm((f) => ({ ...f, projectId: String(activeProjectId ?? ''), userId: String(users[0]?.id ?? '') }));
            setModal('task');
          }}>+ Task</button>
        </div>
      </header>

      <section className="tb__stats">
        <div className="card"><div className="card__big">{counts.projects}</div><div className="card__small">Projects</div></div>
        <div className="card"><div className="card__big">{counts.users}</div><div className="card__small">Users</div></div>
        <div className="card"><div className="card__big">{counts.all}</div><div className="card__small">Tasks</div></div>
        <div className="card"><div className="card__big">{counts.done}</div><div className="card__small">Completed</div></div>
        <div className="card card--warn"><div className="card__big">{counts.overdue}</div><div className="card__small">Overdue</div></div>
      </section>

      <div className="tb__layout">
        <aside className="tb__sidebar">
          <div className="sidebar__section">
            <div className="sidebar__heading">Projects</div>
            <div className="sidebar__list">
              {projects.length === 0 ? (
                <div className="sidebar__empty">No projects yet.</div>
              ) : (
                projects.map((p) => (
                  <div
                    key={p.id}
                    className={p.id === activeProjectId ? 'sidebar__item sidebar__item--active' : 'sidebar__item'}
                    onClick={() => setActiveProjectId(p.id)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="sidebar__itemTitle">{p.name}</div>
                    <div className="sidebar__itemMeta">{p.startDate} → {p.endDate}</div>
                    <button className="link-danger" onClick={(e) => { e.stopPropagation(); onDeleteProject(p.id).catch(console.error); }}>
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="sidebar__section">
            <div className="sidebar__heading">Active Project</div>
            {activeProject ? (
              <div className="sidebar__active">
                <div className="sidebar__activeName">{activeProject.name}</div>
                <div className="sidebar__activeDesc">{activeProject.description}</div>
              </div>
            ) : (
              <div className="sidebar__empty">Select a project.</div>
            )}
          </div>
        </aside>

        <main className="tb__board">
          {STATUS.map((s) => (
            <div key={s.key} className="col">
              <div className="col__header">{s.label}</div>
              <div className="col__body">
                {tasksByStatus[s.key].length === 0 ? (
                  <div className="col__empty">No tasks</div>
                ) : (
                  tasksByStatus[s.key].map((t) => {
                    const u = users.find((x) => x.id === t.userId);
                    const overdue = t.status !== 'completed' && isOverdue(t.deadline);
                    return (
                      <div key={t.id} className={overdue ? 'task task--overdue' : 'task'}>
                        <div className="task__title">{t.title}</div>
                        <div className="task__desc">{t.description}</div>
                        <div className="task__meta">
                          <div><strong>Assigned:</strong> {u?.name || 'Unknown'}</div>
                          <div><strong>Due:</strong> {t.deadline}{overdue ? ' (Overdue)' : ''}</div>
                        </div>
                        <div className="task__footer">
                          <select
                            value={t.status}
                            onChange={(e) => onMoveTask(t.id, e.target.value)}
                          >
                            <option value="todo">To Do</option>
                            <option value="in-progress">In Progress</option>
                            <option value="completed">Completed</option>
                          </select>
                          <button className="link-danger" onClick={() => onDeleteTask(t.id).catch(console.error)}>Delete</button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </main>
      </div>

      {modal && (
        <div className="modal" onMouseDown={() => setModal(null)}>
          <div className="modal__panel" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal__header">
              <div className="modal__title">
                {modal === 'user' ? 'Add User' : modal === 'project' ? 'Add Project' : 'Add Task'}
              </div>
              <button className="btn btn--ghost" onClick={() => setModal(null)}>Close</button>
            </div>

            {modal === 'user' && (
              <form className="form" onSubmit={onCreateUser}>
                <label>
                  Name
                  <input value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} required />
                </label>
                <label>
                  Email
                  <input type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
                </label>
                <button className="btn btn--primary" type="submit">Create</button>
              </form>
            )}

            {modal === 'project' && (
              <form className="form" onSubmit={onCreateProject}>
                <label>
                  Project Name
                  <input value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} required />
                </label>
                <label>
                  Description
                  <textarea value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} required />
                </label>
                <div className="grid2">
                  <label>
                    Start Date
                    <input type="date" value={projectForm.startDate} onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })} required />
                  </label>
                  <label>
                    End Date
                    <input type="date" value={projectForm.endDate} onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value })} required />
                  </label>
                </div>
                <button className="btn btn--primary" type="submit">Create</button>
              </form>
            )}

            {modal === 'task' && (
              <form className="form" onSubmit={onCreateTask}>
                <label>
                  Title
                  <input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required />
                </label>
                <label>
                  Description
                  <textarea value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} required />
                </label>
                <div className="grid2">
                  <label>
                    Project
                    <select value={taskForm.projectId} onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })} required>
                      <option value="">Select...</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                  <label>
                    Assigned User
                    <select value={taskForm.userId} onChange={(e) => setTaskForm({ ...taskForm, userId: e.target.value })} required>
                      <option value="">Select...</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid2">
                  <label>
                    Status
                    <select value={taskForm.status} onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}>
                      <option value="todo">To Do</option>
                      <option value="in-progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </label>
                  <label>
                    Deadline
                    <input type="date" value={taskForm.deadline} onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })} required />
                  </label>
                </div>
                <button className="btn btn--primary" type="submit">Create</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
