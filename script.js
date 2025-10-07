/* script.js - To-Do List with LocalStorage, filters, counts, modal add/edit */
const STORAGE_KEY = 'unindra_todos_v1';
let todos = [];
let editId = null;

/* DOM elements */
const btnAdd = document.getElementById('btn-add');
const btnClear = document.getElementById('btn-clear');
const modal = document.getElementById('modal');
const btnCancel = document.getElementById('btn-cancel');
const form = document.getElementById('task-form');
const titleInput = document.getElementById('title');
const descInput = document.getElementById('desc');
const categoryInput = document.getElementById('category');
const priorityInput = document.getElementById('priority');
const deadlineInput = document.getElementById('deadline');

const taskList = document.getElementById('task-list');
const filterCategory = document.getElementById('filter-category');
const filterPriority = document.getElementById('filter-priority');

const countTotal = document.getElementById('count-total');
const countDone = document.getElementById('count-done');
const countPending = document.getElementById('count-pending');
const countDeadline = document.getElementById('count-deadline');

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }

/* init */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    todos = raw ? JSON.parse(raw) : [];
  } catch(e) {
    todos = [];
  }
  render();
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

/* modal helpers */
btnAdd.addEventListener('click', ()=> openModal());
btnCancel.addEventListener('click', closeModal);
modal.addEventListener('click', (e)=> { if(e.target === modal) closeModal(); });

function openModal(editTodo) {
  modal.classList.add('active');
  if(editTodo){
    editId = editTodo.id;
    titleInput.value = editTodo.title;
    descInput.value = editTodo.desc || '';
    categoryInput.value = editTodo.category || 'Kuliah';
    priorityInput.value = editTodo.priority || 'Rendah';
    if(editTodo.deadline) {
      // set input to format yyyy-mm-ddThh:mm
      const d = new Date(editTodo.deadline);
      const iso = new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
      deadlineInput.value = iso;
    } else deadlineInput.value = '';
  } else {
    editId = null;
    form.reset();
    // default deadline suggestion: today end of day not set
    deadlineInput.value = '';
  }
  titleInput.focus();
}
function closeModal() {
  modal.classList.remove('active');
  form.reset();
  editId = null;
}

/* submit */
form.addEventListener('submit', (e)=>{
  e.preventDefault();
  const title = titleInput.value.trim();
  if(!title) return alert('Isi judul tugas.');
  const desc = descInput.value.trim();
  const category = categoryInput.value;
  const priority = priorityInput.value;
  const deadlineVal = deadlineInput.value ? new Date(deadlineInput.value).toISOString() : null;

  if(editId){
    // update
    todos = todos.map(t => {
      if(t.id === editId) return {...t, title, desc, category, priority, deadline: deadlineVal};
      return t;
    });
  } else {
    const newTodo = {
      id: uid(),
      title, desc, category, priority,
      createdAt: new Date().toISOString(),
      deadline: deadlineVal,
      done: false
    };
    todos.unshift(newTodo);
  }
  save();
  closeModal();
  render();
});

/* clear */
btnClear.addEventListener('click', ()=>{
  if(!todos.length) return;
  if(confirm('Hapus semua tugas? Tindakan ini tidak dapat dibatalkan.')) {
    todos = [];
    save();
    render();
  }
});

/* render */
function render() {
  // apply filters
  const cat = filterCategory.value;
  const pri = filterPriority.value;
  let filtered = todos.slice();

  if(cat !== 'all') filtered = filtered.filter(t => t.category === cat);
  if(pri !== 'all') filtered = filtered.filter(t => t.priority === pri);

  // empty state
  if(filtered.length === 0){
    taskList.classList.add('empty');
    taskList.innerHTML = `<div class="empty-state">
      <div class="icon">📋</div>
      <div class="text-1">Belum ada tugas</div>
      <div class="text-2">Mulai tambahkan tugas pertama Anda!</div>
    </div>`;
  } else {
    taskList.classList.remove('empty');
    taskList.innerHTML = '';
    filtered.forEach(t => {
      const el = document.createElement('div');
      el.className = 'task';
      el.innerHTML = `
        <div class="task-left">
          <div class="checkbox ${t.done ? 'checked' : ''}" data-id="${t.id}">${t.done ? '✔' : ''}</div>
          <div class="task-info">
            <div class="task-title">${escapeHtml(t.title)}</div>
            <div class="task-desc">${escapeHtml(t.desc||'')}</div>
            <div class="tags">
              <div class="tag">${t.category}</div>
              <div class="tag priority-${t.priority}">${t.priority}</div>
              ${t.deadline ? `<div class="tag">Due: ${formatShort(t.deadline)}</div>` : ''}
            </div>
          </div>
        </div>
        <div class="task-actions">
          <button class="icon-btn edit" data-id="${t.id}" title="Edit">✏️</button>
          <button class="icon-btn delete" data-id="${t.id}" title="Hapus">🗑️</button>
        </div>
      `;
      taskList.appendChild(el);
    });
  }

  updateCounts();
  attachTaskListeners();
}

/* listeners for dynamic task controls */
function attachTaskListeners(){
  document.querySelectorAll('.checkbox').forEach(cb=>{
    cb.onclick = ()=>{
      const id = cb.dataset.id;
      todos = todos.map(t => t.id === id ? {...t, done: !t.done} : t);
      save(); render();
    };
  });
  document.querySelectorAll('.icon-btn.delete').forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.id;
      if(confirm('Hapus tugas ini?')) {
        todos = todos.filter(t => t.id !== id);
        save(); render();
      }
    };
  });
  document.querySelectorAll('.icon-btn.edit').forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.id;
      const tt = todos.find(t => t.id === id);
      if(tt) openModal(tt);
    };
  });
}

/* filters */
filterCategory.addEventListener('change', render);
filterPriority.addEventListener('change', render);

/* counts and deadline detection */
function updateCounts(){
  const total = todos.length;
  const done = todos.filter(t=>t.done).length;
  const pending = total - done;

  // deadline near: tasks with deadline within next 48 hours and not done
  const now = new Date();
  const soonLimit = new Date(now.getTime() + 48*60*60*1000);
  const deadlines = todos.filter(t => t.deadline && !t.done).filter(t => {
    const d = new Date(t.deadline);
    return d >= now && d <= soonLimit;
  }).length;

  countTotal.textContent = total;
  countDone.textContent = done;
  countPending.textContent = pending;
  countDeadline.textContent = deadlines;
}

/* helpers */
function formatShort(iso){
  const d = new Date(iso);
  const opts = { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' };
  return d.toLocaleString('id-ID', opts).replace(',', '');
}
function escapeHtml(text){
  if(!text) return '';
  return text.replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]) });
}

/* initial call */
load();
