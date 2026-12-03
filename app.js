import {bounds, createSeed, dateKey, dueTime, groupProjects, id, normalizeRefs, noteLimits, noteTypes, parseRefText, periods, priorities, projectKey, reminderKey, statuses, stepPeriod, taskOrder, upcoming, versionMatches} from './model.js?v=5';
import {action, boardPage, completedPage, completedRows, e, formatDone, formatDue, formatNoteDate, icon, iconButton, mobileNav, noteCards, notesPage, releasePage, sidebar, topbar, visibleBoards} from './views.js?v=11';
import {refsFromDirectory, refsFromFiles} from './git.js';
import './json-page.js?v=2';
import {mergeBackup, readBackup, writeBackup} from './backup.js?v=5';
import {renderNoteMarkdown} from './note-markdown.js';
import {canPairMySql, checkMySqlConnection, connectMySql, hasSavedState, isLocalMySql, loadState, rememberMySql, requestSqlBackup, selectBrowserStorage, stateKey, storeState, usesMySql} from './state-store.js?v=2';

const main = document.querySelector('#main');
const dialog = document.querySelector('#dialog');
const toasts = document.querySelector('#toasts');
const fallback = document.querySelector('#directory-fallback');
const views = {boards: boardPage, releases: releasePage, completed: completedPage, notes: notesPage};
const ui = {view: 'boards', date: dateKey(), period: 'week', exactDate: false, calendarMonth: '', completedFilter: '', completedScope: null, notes: {queries: {study: '', memo: ''}, type: 'study'}};
let state;
let jsonWorkspace;
let onSubmit = null;
let onInput = null;
let worker = null;
let drag = null;
let suppressClick = 0;
let saveSequence = 0;
let hasUnsavedMySql = false;
let checkingConnection = false;
const storageMode = document.querySelector('#storage-mode');
const databaseMessage = document.querySelector('#database-message');
const retryDatabase = document.querySelector('#retry-database');

function warnUnsaved(event) {
  event.preventDefault();
  event.returnValue = true;
}
function databaseNotice(message, retry = null, unsaved = false) {
  databaseMessage.textContent = message;
  retryDatabase.hidden = !retry;
  retryDatabase.onclick = retry;
  hasUnsavedMySql = unsaved;
  if (unsaved) window.addEventListener('beforeunload', warnUnsaved);
  else window.removeEventListener('beforeunload', warnUnsaved);
}

function showStorageMode(connection = '未连接') {
  storageMode.textContent = usesMySql ? `本机 MySQL · ${connection}` : '浏览器存储';
}

async function refreshConnection() {
  if (!usesMySql || !state || checkingConnection || document.hidden) return;
  checkingConnection = true;
  try {
    await checkMySqlConnection();
    showStorageMode('已连接');
  } catch {
    showStorageMode();
  } finally {
    checkingConnection = false;
  }
}

async function persist(value, reportUnsaved = true) {
  const sequence = ++saveSequence;
  if (usesMySql) databaseNotice('正在写入本机 MySQL…', null, reportUnsaved);
  try {
    await storeState(value);
    if (usesMySql && sequence === saveSequence) {
      showStorageMode('已连接');
      databaseNotice('已保存到本机 MySQL');
    }
  } catch (error) {
    if (usesMySql && sequence === saveSequence) {
      const repairable = !error.status || error.status === 503;
      if (repairable || error.status === 401) showStorageMode();
      const message = repairable ? '本机 MySQL 写入失败。请检查本机服务，然后重试保存。' : error.message;
      databaseNotice(message, repairable && reportUnsaved ? () => void save() : null, reportUnsaved);
    }
    throw error;
  }
}

async function save(message = '') {
  try {
    await persist(state);
    if (message) toast(message);
  } catch {
    if (!usesMySql) toast('浏览器无法保存记录，刷新页面后可能丢失本次修改。');
  }
}
function toast(message, taskId = '') {
  const item = document.createElement('div');
  item.className = 'toast';
  item.innerHTML = `${icon(taskId ? 'bell' : 'check')}<span>${e(message)}</span>${taskId ? action('查看', 'task-detail', '', {key: taskId}) : ''}${iconButton('关闭提示', 'close-toast', 'close', {cls: 'subtle compact'})}`;
  toasts.append(item);
  setTimeout(() => item.remove(), taskId ? 20_000 : 4_000);
}
const findBoard = key => state.boards.find(board => board.id === key);
const findTask = key => state.tasks.find(task => task.id === key);
const findRelease = key => state.releases.find(release => release.id === key);
const findNote = key => state.notes?.find(note => note.id === key);
function findBranch(key) {
  const release = state.releases.find(item => item.branches.some(branch => branch.id === key));
  return release && {release, branch: release.branches.find(branch => branch.id === key)};
}
function render() {
  const scroll = main.querySelector('.canvas-scroll');
  const left = scroll?.scrollLeft || 0;
  document.querySelector('#sidebar').innerHTML = sidebar(ui.view, state, true);
  document.querySelector('#topbar').innerHTML = topbar(ui.view, state);
  const navigation = mobileNav(ui.view, state, true);
  if (ui.view === 'json') {
    jsonWorkspace ??= document.createElement('workbench-json');
    if (jsonWorkspace.parentElement === main) {
      main.querySelector('.mobile-nav').outerHTML = navigation;
    } else {
      main.innerHTML = navigation;
      main.append(jsonWorkspace);
    }
    return;
  }
  main.innerHTML = navigation + views[ui.view](state, ui);
  sizeCanvas();
  const canvasScroll = main.querySelector('.canvas-scroll');
  if (canvasScroll) canvasScroll.scrollLeft = left;
}
function navigate(view, scope = null) {
  ui.view = view;
  ui.completedScope = scope;
  ui.completedFilter = '';
  render();
  main.focus({preventScroll: true});
  window.scrollTo(0, 0);
}
function showCalendarMonth(date, focus) {
  ui.calendarMonth = date;
  render();
  main.querySelector(focus)?.focus({preventScroll: true});
}
function commit(message = '') {
  void save(message);
  dialog.close();
  render();
  void checkReminders();
}
function sizeCanvas() {
  const canvas = main.querySelector('.canvas');
  if (!canvas) return;
  const cards = [...canvas.querySelectorAll('.board-card')];
  canvas.style.setProperty('--card-width', `${Math.min(308, Math.max(245, canvas.parentElement.clientWidth - 26))}px`);
  canvas.style.width = `${Math.max(canvas.parentElement.clientWidth, ...cards.map(card => card.offsetLeft + card.offsetWidth + 14))}px`;
  canvas.style.height = `${Math.max(435, ...cards.map(card => card.offsetTop + card.offsetHeight + 14))}px`;
}

const field = (label, content) => `<label class="field"><span>${label}</span>${content}</label>`;
const input = (name, value = '', attrs = '') => `<input name="${name}" value="${e(value)}" ${attrs}>`;
const textarea = (name, value = '', attrs = '') => `<textarea name="${name}" ${attrs}>${e(value)}</textarea>`;
const select = (name, options, selected) => `<select name="${name}">${Object.entries(options).map(([value, label]) => `<option value="${e(value)}" ${selected === value ? 'selected' : ''}>${e(label)}</option>`).join('')}</select>`;
const submit = label => `<button type="submit" class="button primary">${label}</button>`;
function openDialog(title, contents, handlers = {}) {
  onSubmit = handlers.submit || null;
  onInput = handlers.input || null;
  dialog.innerHTML = `<header class="dialog-head"><h2 id="dialog-title">${e(title)}</h2>${iconButton('关闭', 'close-dialog', 'close', {cls: 'subtle'})}</header><div class="dialog-body">${contents}</div>`;
  if (!dialog.open) dialog.showModal();
  const focus = dialog.querySelector('[data-focus], input:not([type=checkbox]), textarea, select, .dialog-body button');
  focus?.focus();
}
function formDialog(title, fields, handler, {label = '保存', extra = ''} = {}) {
  openDialog(title, `<form class="dialog-form">${fields}<p class="form-error" hidden role="alert"></p><div class="dialog-actions">${extra}${action('取消', 'close-dialog', '')}${submit(label)}</div></form>`, typeof handler === 'function' ? {submit: handler} : handler);
}
function formError(message) {
  const error = dialog.querySelector('.form-error');
  error.textContent = message;
  error.hidden = false;
}
function confirmDialog(title, message, callback, label = '删除') {
  openDialog(title, `<p>${e(message)}</p><form class="dialog-actions">${action('取消', 'close-dialog', '')}<button type="submit" class="button danger">${label}</button></form>`, {submit: callback});
}
function openMenu(title, buttons) {
  openDialog(title, `<div class="menu-list">${buttons.join('')}</div>`);
}
function details(items) {
  return `<dl class="detail">${items.map(([label, value]) => `<dt>${label}</dt><dd>${e(value || '—')}</dd>`).join('')}</dl>`;
}

function editBoard(board) {
  const adding = !board;
  formDialog(adding ? '新建面板' : '编辑面板',
    field('面板名称', input('name', board?.name, 'required maxlength="80" placeholder="例如：设备适配"')) +
    `<div class="field-grid">${field('时间维度', select('period', periods, board?.period || (ui.exactDate ? 'day' : ui.period)))}${field('面板日期', input('date', board?.date || ui.date, 'type="date" required'))}</div>` +
    field('面板颜色', select('color', {indigo: '靛蓝', teal: '青绿', amber: '琥珀'}, board?.color || 'indigo')),
    values => {
      const name = values.get('name').trim();
      if (!name) return formError('请输入面板名称。');
      const record = {name, period: values.get('period'), date: values.get('date'), color: values.get('color'), sample: false};
      if (adding) state.boards.push({id: id(), sort: 'auto', order: [], ...record});
      else Object.assign(board, record);
      ui.period = record.period;
      ui.date = record.date;
      commit(adding ? '已创建面板' : '已更新面板');
    });
}
function removeBoard(board) {
  const count = state.tasks.filter(task => task.boardId === board.id).length;
  confirmDialog('删除面板', `将删除「${board.name}」和其中的 ${count} 项任务（含已完成任务）。`, () => {
    state.boards = state.boards.filter(item => item !== board);
    state.tasks = state.tasks.filter(task => task.boardId !== board.id);
    delete state.positions[board.id];
    commit('已删除面板');
  });
}
function setTaskSort(board) {
  if (board.sort === 'manual') {
    board.sort = 'auto';
    commit('已按优先级和截止时间排序');
  } else {
    board.order = taskOrder(board, state.tasks).map(task => task.id);
    board.sort = 'manual';
    commit('已启用手动排序，可拖动任务右侧手柄');
  }
}
function editTask(board, task) {
  formDialog(task ? '编辑任务' : '新建任务',
    field('任务名称', input('title', task?.title, 'required maxlength="140" placeholder="输入任务名称"')) +
    `<div class="field-grid">${field('截止时间', input('due', task?.due, 'type="datetime-local"'))}${field('紧急程度', select('priority', Object.fromEntries(Object.entries(priorities).map(([key, value]) => [key, value.label])), task?.priority || 'normal'))}</div>` +
    field('备注', textarea('notes', task?.notes, 'maxlength="5000" placeholder="记录需求、检查项或相关链接"')),
    values => {
      const title = values.get('title').trim();
      if (!title) return formError('请输入任务名称。');
      const record = {title, due: values.get('due'), priority: values.get('priority'), notes: values.get('notes').trim(), sample: false};
      if (task) {
        if (task.due !== record.due) delete state.notified[reminderKey(task)];
        Object.assign(task, record);
      } else state.tasks.push({id: id(), boardId: board.id, doneAt: null, ...record});
      commit(task ? '已更新任务' : '已添加任务');
    });
}
function taskDetail(task) {
  const board = findBoard(task.boardId);
  openDialog(task.title, `${details([
    ['面板', board?.name], ['状态', task.doneAt ? '已完成' : '待处理'], ['紧急程度', priorities[task.priority].label],
    ['截止时间', formatDue(task.due, true)], ...task.doneAt ? [['完成时间', formatDone(task.doneAt)]] : [], ['备注', task.notes],
  ])}<div class="dialog-actions">${action('删除任务', 'delete-task', 'trash', {key: task.id, cls: 'left plain-danger'})}${action('编辑', 'edit-task', 'edit', {key: task.id})}${action(task.doneAt ? '恢复待办' : '标记完成', task.doneAt ? 'restore-task' : 'complete', task.doneAt ? 'refresh' : 'check', {key: task.id, cls: 'primary'})}</div>`);
}
function removeTask(task) {
  if (!task) return;
  confirmDialog('删除任务', `将删除「${task.title}」。`, () => {
    state.tasks = state.tasks.filter(item => item.id !== task.id);
    const board = findBoard(task.boardId);
    if (board) board.order = board.order.filter(taskId => taskId !== task.id);
    delete state.notified[reminderKey(task)];
    commit('已删除任务');
  });
}
function complete(task, done) {
  task.doneAt = done ? new Date().toISOString() : null;
  task.sample = false;
  if (!done) delete state.notified[reminderKey(task)];
  commit(done ? '已移至已完成的任务' : '已恢复到待办');
}
function moveTask(task, index) {
  const board = findBoard(task.boardId);
  const order = taskOrder(board, state.tasks).map(item => item.id).filter(key => key !== task.id);
  order.splice(Math.max(0, index), 0, task.id);
  board.order = order;
  commit();
}
function taskMenu(task) {
  if (!task) return;
  const board = findBoard(task.boardId);
  const buttons = [];
  if (board?.sort === 'manual') {
    const tasks = taskOrder(board, state.tasks);
    const index = tasks.findIndex(item => item.id === task.id);
    buttons.push(
      action('上移一位', 'move-task-up', 'up', {key: task.id, attrs: index <= 0 ? 'disabled' : ''}),
      action('下移一位', 'move-task-down', 'down', {key: task.id, attrs: index >= tasks.length - 1 ? 'disabled' : ''}),
    );
  }
  buttons.push(
    action('编辑任务', 'edit-task', 'edit', {key: task.id}),
    action('删除任务', 'delete-task', 'trash', {key: task.id, cls: 'plain-danger'}),
  );
  openMenu('任务操作', buttons);
}
function boardPosition(board) {
  const card = main.querySelector(`[data-board="${board.id}"]`);
  formDialog('设置面板位置', `<div class="field-grid">${field('水平位置（像素）', input('x', card.offsetLeft, 'type="number" min="0" max="10000" step="1" required'))}${field('垂直位置（像素）', input('y', card.offsetTop, 'type="number" min="0" max="10000" step="1" required'))}</div>`,
    values => {
      state.positions[board.id] = {x: Number(values.get('x')), y: Number(values.get('y'))};
      commit('已移动面板');
    }, {extra: action('恢复默认位置', 'reset-position', 'refresh', {key: board.id, cls: 'left'})});
}

function sameRelease(project, version, except) {
  const key = projectKey(project);
  return state.releases.find(item => item !== except && projectKey(item.project) === key && item.version.toLowerCase() === version.toLowerCase());
}
function projectField(value) {
  const options = groupProjects(state.releases).map(project => `<option value="${e(project.name)}"></option>`).join('');
  return field('项目名称', input('project', value, 'required maxlength="100" list="release-projects" placeholder="输入或选择项目"')) +
    `<datalist id="release-projects">${options}</datalist>`;
}
function editRelease(release, existingProject = '') {
  const title = release ? '编辑项目版本' : existingProject ? `添加版本 · ${existingProject}` : '新建项目';
  const versionField = field(release || existingProject ? '版本' : '首个版本', input('version', release?.version, 'required maxlength="80" placeholder="例如：v2.12.0"'));
  const fields = existingProject ? versionField : `<div class="field-grid">${projectField(release?.project)}${versionField}</div>`;
  formDialog(title, fields +
    field('版本备注', textarea('notes', release?.notes, 'maxlength="5000" placeholder="记录发布范围或注意事项"')),
    values => {
      const project = existingProject || values.get('project').trim();
      const version = values.get('version').trim();
      if (!project || !version) return formError('请输入项目名称和版本。');
      if (sameRelease(project, version, release)) return formError('该项目版本已存在。');
      const record = {project, version, notes: values.get('notes').trim(), sample: false};
      if (release) Object.assign(release, record);
      else state.releases.push({id: id(), branches: [], ...record});
      commit(release ? '已更新项目版本' : '已创建项目版本');
    });
}
function editBranch(release, branch) {
  formDialog(branch ? '编辑分支' : '添加分支',
    field('分支名', input('name', branch?.name, 'required maxlength="250" placeholder="例如：feature/device-reporting"')) +
    field('关联需求或改动', textarea('summary', branch?.summary, 'maxlength="5000" placeholder="输入需求标题、问题编号或改动说明"')) +
    field('状态', select('status', statuses, branch?.status || 'doing')),
    values => {
      const name = values.get('name').trim();
      if (!name) return formError('请输入分支名。');
      if (release.branches.some(item => item !== branch && item.name === name)) return formError('这个版本里已有同名分支。');
      const record = {name, summary: values.get('summary').trim(), status: values.get('status'), sample: false};
      if (branch) Object.assign(branch, record);
      else release.branches.push({id: id(), ...record});
      commit(branch ? '已更新分支' : '已添加分支');
    });
}
function branchDetail(release, branch) {
  openDialog('分支详情', `${details([['项目版本', `${release.project} ${release.version}`], ['分支名', branch.name], ['关联需求或改动', branch.summary], ['状态', statuses[branch.status]]])}
    <div class="dialog-actions">${action('删除分支', 'delete-branch', 'trash', {key: branch.id, cls: 'left plain-danger'})}${action('编辑分支', 'edit-branch', 'edit', {key: branch.id, cls: 'primary'})}</div>`);
}
function removeRelease(release) {
  confirmDialog('删除版本卡片', `将删除「${release.project} ${release.version}」和其中的 ${release.branches.length} 条分支记录。`, () => {
    state.releases = state.releases.filter(item => item !== release);
    commit('已删除版本卡片');
  });
}
function removeBranch(release, branch) {
  confirmDialog('删除分支记录', `将从此版本删除「${branch.name}」的跟踪记录。`, () => {
    release.branches = release.branches.filter(item => item !== branch);
    commit('已删除分支记录');
  });
}

const REF_COMMAND = "git for-each-ref --format='%(refname)' refs/heads refs/tags";
function importDialog(message = '') {
  formDialog('导入本地 Git', `<p>选择仓库根目录或 <code>.git</code> 目录，读取本地分支和版本 Tag。若目录选择受限，可在本地仓库执行下方命令并粘贴结果。</p>
    <div>${action('选择仓库目录', 'pick-git', 'folder')}</div><code class="code-block">${e(REF_COMMAND)}</code>
    ${field('Git 命令输出', textarea('refs', '', 'placeholder="refs/heads/feature/device-reporting"'))}${message ? `<p class="form-error" role="alert">${e(message)}</p>` : ''}`,
    values => importReview(normalizeRefs(parseRefText(values.get('refs')))), {label: '读取引用'});
}
async function pickDirectory() {
  if (typeof window.showDirectoryPicker === 'function' && window.self === window.top) {
    try {
      const directory = await window.showDirectoryPicker({id: 'workbench-git', mode: 'read'});
      importReview(await refsFromDirectory(directory));
    } catch (error) {
      if (error.name === 'AbortError') return;
      importDialog(error.name === 'SecurityError' || error.name === 'NotAllowedError' ? '浏览器限制了目录读取。请粘贴 Git 命令输出。' : error.message);
    }
  } else {
    fallback.value = '';
    fallback.click();
  }
}
function importReview(refs) {
  if (!refs.tags.length && !refs.branches.length) {
    formError('未发现本地分支或 Tag，请核对目录或命令输出。');
    return;
  }
  const version = refs.tags.find(tag => /^v?\d+[.]\d+/i.test(tag)) || refs.tags[0] || '';
  const tags = refs.tags.map(tag => `<option value="${e(tag)}"></option>`).join('');
  const branchList = refs.branches.map(name => `<label><input type="checkbox" name="branch" value="${e(name)}" ${versionMatches(name, version) ? 'checked' : ''}><span class="mono">${e(name)}</span></label>`).join('');
  formDialog('确认导入版本', `<p>已读取 ${refs.branches.length} 个本地分支、${refs.tags.length} 个 Tag。一个版本可包含多个分支，请勾选要归入该版本的分支。</p>
    <div class="field-grid">${projectField(refs.project)}${field('版本 Tag 或计划版本', input('version', version, 'required list="import-tags" placeholder="例如：v2.12.0"'))}</div>
    <datalist id="import-tags">${tags}</datalist>${refs.tags.length ? `<label class="field"><span>已读取的 Tag</span>${select('tag', {'': '选择 Tag', ...Object.fromEntries(refs.tags.map(tag => [tag, tag]))}, version)}</label>` : ''}
    ${refs.branches.length ? `<div class="toolbar-group">${action('全选分支', 'check-import', '', {key: 'all'})}${action('清空选择', 'check-import', '', {key: 'none'})}</div>` : ''}
    <div class="import-list" aria-label="选择分支">${branchList || '<p class="help">此仓库只有 Tag，可以直接创建版本卡片。</p>'}</div>`, {
    input(event) {
      if (event.target.name === 'tag' && event.target.value) {
        dialog.querySelector('[name=version]').value = event.target.value;
        selectMatchingBranches(event.target.value);
      }
    },
    submit(values) {
      const project = values.get('project').trim();
      const selected = values.get('version').trim();
      if (!project || !selected) return formError('请输入项目名称和版本。');
      let release = sameRelease(project, selected);
      if (!release) {
        release = {id: id(), project, version: selected, notes: '', branches: []};
        state.releases.push(release);
      }
      const existing = new Set(release.branches.map(branch => branch.name));
      const added = values.getAll('branch').filter(name => !existing.has(name));
      added.forEach(name => release.branches.push({id: id(), name, summary: '', status: 'doing'}));
      if (added.length) release.sample = false;
      ui.view = 'releases';
      commit(`已保存 ${release.version}，新增 ${added.length} 条分支记录`);
    },
  }, {label: '保存到版本卡片', extra: action('返回导入', 'import', '', {cls: 'left'})});
}
function selectMatchingBranches(version) {
  dialog.querySelectorAll('input[name=branch]').forEach(input => { input.checked = versionMatches(input.value, version); });
}

function editNote(note, draft = note) {
  formDialog(note ? '编辑笔记' : '新建笔记', `<div class="note-editor-fields">
    ${field('标题', input('title', draft?.title, `required maxlength="${noteLimits.title}"`))}
    ${field('类别', select('type', noteTypes, draft?.type || ui.notes.type))}
    <div class="segmented note-editor-mode" role="group" aria-label="正文视图">${action('编辑', 'note-editor-mode', '', {key: 'write', cls: 'active', attrs: 'aria-pressed="true"'})}${action('预览', 'note-editor-mode', '', {key: 'preview', attrs: 'aria-pressed="false"'})}</div>
    <div class="note-source">${field('Markdown 正文', textarea('content', '', `maxlength="${noteLimits.content}"`))}</div>
    <div class="note-body markdown-body" id="note-draft-preview" aria-label="Markdown 预览" hidden></div></div>`, values => {
    const title = values.get('title').trim();
    if (!title) return formError('请输入笔记标题。');
    const type = values.get('type');
    const updatedAt = new Date().toISOString();
    const changes = {title, type, content: values.get('content'), updatedAt};
    if (note) Object.assign(note, changes);
    else (state.notes ??= []).push({id: id(), createdAt: updatedAt, ...changes});
    if (ui.view === 'notes') {
      ui.notes.type = type;
      ui.notes.queries[type] = '';
    }
    commit(note ? '已更新笔记' : '已保存笔记');
  });
  dialog.querySelector('[name="content"]').value = draft?.content ?? '';
}

function setNoteEditorMode(mode) {
  const source = dialog.querySelector('.note-source');
  const preview = dialog.querySelector('#note-draft-preview');
  const writing = mode === 'write';
  if (!writing) preview.innerHTML = renderNoteMarkdown(source.querySelector('textarea').value) || '<p>还没有正文。</p>';
  source.hidden = !writing;
  preview.hidden = writing;
  for (const button of dialog.querySelectorAll('[data-action="note-editor-mode"]')) {
    const active = button.dataset.id === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

async function importNoteMarkdown(field) {
  const file = field.files[0];
  const type = ui.notes.type;
  field.value = '';
  if (!file) return;
  if (!/\.(md|markdown)$/i.test(file.name)) return toast('请选择 .md 或 .markdown 文件。');
  if (file.size > noteLimits.content * 4 + 3) return toast('Markdown 正文超出笔记长度上限。');
  try {
    const content = (await file.text()).replace(/^\uFEFF/, '');
    if (!field.isConnected) return;
    if (content.length > noteLimits.content) return toast('Markdown 正文超出笔记长度上限。');
    const title = file.name.replace(/\.(md|markdown)$/i, '').trim().slice(0, noteLimits.title);
    editNote(null, {title, content, type});
  } catch {
    toast('无法读取 Markdown 文件。');
  }
}

function downloadNote(note) {
  if (!note) return;
  const filename = note.title.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_').replace(/[. ]+$/g, '');
  downloadFile(new Blob([note.content], {type: 'text/markdown;charset=utf-8'}), `笔记-${filename || '未命名'}.md`);
}

function noteDetail(note) {
  if (!note) return;
  openDialog(note.title, `<div class="note-reading"><p class="note-meta">${noteTypes[note.type]} · 更新于 ${e(formatNoteDate(note.updatedAt))}</p>
    <div class="note-body markdown-body" role="region" aria-label="笔记正文" tabindex="0" data-focus>${renderNoteMarkdown(note.content) || '<p>这条笔记还没有正文。</p>'}</div>
    <div class="dialog-actions">${action('删除笔记', 'delete-note', 'trash', {key: note.id, cls: 'left plain-danger'})}
    ${action('下载 .md', 'download-note', 'folder', {key: note.id})}
    ${action('编辑笔记', 'edit-note', 'edit', {key: note.id, cls: 'primary'})}</div></div>`);
}

function removeNote(note) {
  if (!note) return;
  confirmDialog('删除笔记', `将删除「${note.title}」。`, () => {
    state.notes = state.notes.filter(item => item.id !== note.id);
    commit('已删除笔记');
  });
}

function updateNoteList() {
  document.querySelector('#note-list').innerHTML = noteCards(state.notes, ui.notes);
}

function switchNotesType(type) {
  if (type === ui.notes.type) return;
  ui.notes.type = type;
  render();
  document.querySelector(`#note-tab-${type}`).focus({preventScroll: true});
}

function searchDialog() {
  openDialog('搜索记录', `<input id="global-search" type="search" aria-label="搜索记录" placeholder="搜索任务、项目版本、分支或笔记"><div class="search-results"></div>`, {input: event => searchResults(event.target.value)});
  searchResults('');
}
function searchResults(query) {
  const value = query.trim().toLowerCase();
  const match = (...fields) => fields.some(field => field?.toLowerCase().includes(value));
  const result = (title, subtitle, name, key) => `<button type="button" class="result-item" data-action="${name}" data-id="${key}"><strong>${e(title)}</strong><small>${e(subtitle)}</small></button>`;
  const tasks = state.tasks.filter(task => match(task.title, task.notes, findBoard(task.boardId)?.name)).map(task => result(task.title, `${task.doneAt ? '已完成' : '待办'} · ${findBoard(task.boardId)?.name || '任务'}`, 'task-detail', task.id));
  const branches = state.releases.flatMap(release => release.branches.filter(branch => match(branch.name, branch.summary, release.project, release.version)).map(branch => result(branch.name, `${release.project} · ${release.version}`, 'branch-detail', branch.id)));
  const notes = (state.notes ?? []).filter(note => match(note.title, note.content)).map(note => result(note.title, noteTypes[note.type], 'note-detail', note.id));
  dialog.querySelector('.search-results').innerHTML = [...tasks, ...branches, ...notes].slice(0, 30).join('') || '<p class="help">没有匹配的记录。</p>';
}

function remindersDialog(scoped = false) {
  const boards = scoped ? new Set(visibleBoards(state, ui).map(board => board.id)) : null;
  const tasks = state.tasks.filter(task => upcoming(task) && (!boards || boards.has(task.boardId))).sort((a, b) => dueTime(a) - dueTime(b));
  const permission = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const descriptions = {
    granted: '系统通知已开启。保持工作台页面打开，剩余 24 小时以内的任务会触发提醒。',
    default: '开启系统通知后，在工作台页面打开期间，任务剩余 24 小时以内时可收到系统弹窗。',
    denied: '浏览器已关闭本站通知权限。可通过地址栏的站点设置开启，或在这里查看即将到期的任务。',
    unsupported: '当前浏览器无法显示系统通知。工作台打开时，仍会显示站内截止提醒。',
  };
  openDialog(scoped ? '当前时段即将到期' : '截止提醒', `<p>${descriptions[permission]}</p><div class="reminder-list">${tasks.map(task => `<button type="button" class="result-item" data-action="task-detail" data-id="${task.id}"><strong>${e(task.title)}</strong><small>${e(formatDue(task.due, true))}</small></button>`).join('') || '<p class="help">未来 24 小时内没有待办任务到期。</p>'}</div>
    <div class="dialog-actions">${state.showDemo ? action('清除示例数据', 'clear-demo', '', {cls: 'left'}) : ''}${permission === 'default' ? action('开启系统通知', 'enable-notifications', 'bell', {cls: 'primary', key: scoped ? 'scoped' : ''}) : ''}</div>`);
}
async function enableNotifications(scoped) {
  try {
    const permission = await Notification.requestPermission();
    const stillUpcoming = state.tasks.filter(task => !task.sample && upcoming(task));
    if (permission === 'granted') {
      stillUpcoming.forEach(task => delete state.notified[reminderKey(task)]);
      save();
      toast('已开启系统通知');
      await checkReminders();
    } else if (permission === 'default') toast('可在浏览器站点设置内开启系统通知');
  } catch {
    toast('当前页面无法开启系统通知，请在独立浏览器标签页打开站点。');
  }
  if (dialog.open) remindersDialog(scoped);
}
async function systemNotify(task) {
  if (globalThis.Notification?.permission !== 'granted') return false;
  const title = '任务将在 24 小时内到期';
  const url = new URL(location.href);
  url.hash = `task=${task.id}`;
  const options = {body: `${task.title} · ${formatDue(task.due)}`, tag: reminderKey(task), icon: './icon.svg', data: {taskId: task.id, url: url.href}};
  try {
    const registration = await worker;
    if (registration?.active) await registration.showNotification(title, options);
    else {
      const notification = new Notification(title, options);
      notification.onclick = () => { window.focus(); openTaskFromNotification(task.id); };
    }
    return true;
  } catch { return false; }
}
let checking = false;
async function checkReminders() {
  if (checking || !state) return;
  checking = true;
  try {
    const upcomingTasks = state.tasks.filter(task => !task.sample && upcoming(task) && !state.notified[reminderKey(task)]);
    if (!upcomingTasks.length) return;
    for (const task of upcomingTasks) state.notified[reminderKey(task)] = true;
    save();
    for (const task of upcomingTasks) {
      const sent = await systemNotify(task);
      if (sent || !document.hidden) toast(`24 小时内到期：${task.title}`, task.id);
      else {
        delete state.notified[reminderKey(task)];
        save();
      }
    }
  } finally {
    checking = false;
  }
}
function openTaskFromNotification(taskId) {
  const task = state && findTask(taskId);
  if (task) taskDetail(task);
}
function clearDemo() {
  confirmDialog('清除示例数据', '将删除未修改的预置示例，保留你创建或编辑的记录。', () => {
    state.tasks = state.tasks.filter(task => !task.sample);
    const usedBoards = new Set(state.tasks.map(task => task.boardId));
    state.boards = state.boards.filter(board => !board.sample || usedBoards.has(board.id));
    state.releases = state.releases.map(release => ({...release, branches: release.branches.filter(branch => !branch.sample)})).filter(release => !release.sample || release.branches.length);
    state.showDemo = false;
    commit('已清除示例数据');
  }, '清除示例');
}

function storageSettings() {
  if (isLocalMySql) {
    return openDialog('数据存储', '<p>待办和项目记录保存在本机 MySQL。</p>');
  }
  if (!canPairMySql) return openDialog('数据存储', '<p>待办和项目记录保存在当前浏览器。</p>');

  const description = usesMySql ? '待办和项目记录使用本机 MySQL。切回浏览器存储后，会显示此浏览器中的记录。' : '连接后会显示本机 MySQL 中的记录。首次连接时，请在 Windows 弹窗中确认。';
  const disconnect = usesMySql ? action('切回浏览器存储', 'forget-mysql', '', {cls: 'left'}) : '';
  formDialog('数据存储', `<p>${description}</p>`, async () => {
    const form = dialog.querySelector('form');
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const label = button.textContent;
    dialog.addEventListener('close', cancel, {once: true});
    button.disabled = true;
    button.textContent = '正在连接…';
    try {
      const pairedToken = await connectMySql(controller.signal);
      if (!dialog.open || form !== dialog.querySelector('form')) return;
      rememberMySql(pairedToken);
      if (!usesMySql) return location.reload();
      dialog.close();
      if (!state) void loadWorkbench();
      else if (hasUnsavedMySql) void save();
      else showStorageMode('已连接');
    } catch (error) {
      const message = error.status ? error.message : '无法连接本机工作台。请启动本机服务，并在浏览器提示时允许访问本机应用。';
      if (dialog.open && form === dialog.querySelector('form')) formError(message);
    } finally {
      dialog.removeEventListener('close', cancel);
      button.disabled = false;
      button.textContent = label;
    }
  }, {label: usesMySql ? '重新连接' : '连接本机 MySQL', extra: disconnect});
}

function switchToBrowser() {
  const reload = () => {
    try {
      selectBrowserStorage();
      window.removeEventListener('beforeunload', warnUnsaved);
      location.reload();
    } catch {
      toast('浏览器无法更改存储设置');
    }
  };
  if (!hasUnsavedMySql) return reload();
  openDialog('切回浏览器存储', `<p>本机 MySQL 还有未保存的修改。可以先下载当前 JSON 保留这次修改。</p>
    <form class="dialog-actions">${action('下载当前 JSON', 'download-backup', 'folder', {cls: 'left'})}${action('取消', 'close-dialog', '')}${submit('切回浏览器存储')}</form>`, {submit: reload});
}

function backupDialog() {
  const description = usesMySql ? 'SQL 和 JSON 备份包含待办、项目版本、分支和笔记。SQL 备份也会存到本机备份目录。' : '下载当前浏览器的待办、项目版本、分支和笔记。导入 JSON 备份时会保留当前已有记录。';
  const sqlDownload = usesMySql ? action('下载 SQL 备份', 'download-sql-backup', 'folder', {cls: 'primary'}) : '';
  formDialog('备份与导入', `<p>${description}</p>
    <div class="toolbar-group">${sqlDownload}${action('下载 JSON 备份', 'download-backup', 'folder')}</div>
    ${field('导入 JSON 备份', '<input type="file" name="backup" accept=".json,application/json">')}`, async values => {
    const file = values.get('backup');
    if (!file?.size) return formError('请选择工作台导出的 JSON 备份。');
    if (file.size > 15_000_000) return formError('备份过大，单次最多导入 15 MB。');
    const form = dialog.querySelector('form');
    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    try {
      const imported = readBackup((await file.text()).replace(/^\uFEFF/, ''));
      if (!dialog.open || form !== dialog.querySelector('form')) return;
      const next = hasSavedState() ? mergeBackup(state, imported) : imported;
      await persist(next, false);
      state = next;
      if (form === dialog.querySelector('form')) dialog.close();
      render();
      toast(`读取了 ${imported.boards.length} 个面板、${imported.tasks.length} 项任务、${imported.releases.length} 个项目版本和 ${imported.notes.length} 条笔记。`);
      void checkReminders();
    } catch (error) {
      if (dialog.open && form === dialog.querySelector('form')) formError(error.name === 'QuotaExceededError' ? '浏览器空间不足，导入未保存。' : error.message);
    } finally {
      submitButton.disabled = false;
    }
  }, {label: '导入 JSON 备份'});
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function downloadBackup() {
  downloadFile(new Blob([writeBackup(state)], {type: 'application/json'}), `workbench-backup-${dateKey()}.json`);
}

async function downloadSqlBackup(button) {
  const form = button.form;
  const label = button.lastChild.textContent;
  button.disabled = true;
  button.lastChild.textContent = '正在生成 SQL 备份…';
  form.querySelector('.form-error').hidden = true;
  try {
    const response = await requestSqlBackup();
    const filename = response.headers.get('Content-Disposition')?.match(/filename="([\w.-]+\.sql)"/)?.[1];
    downloadFile(await response.blob(), filename || `workbench-backup-${dateKey()}.sql`);
    toast('SQL 备份已保存到本机备份目录');
  } catch {
    if (dialog.open && form === dialog.querySelector('form')) formError('生成 SQL 备份失败。请确认本机 MySQL 正在运行，再重试。');
    else toast('生成 SQL 备份失败，请重试');
  } finally {
    button.disabled = false;
    button.lastChild.textContent = label;
  }
}

const actions = {
  nav: key => navigate(key),
  period: key => { ui.period = key; ui.exactDate = false; render(); },
  'exact-date': () => { ui.exactDate = true; render(); },
  'step-date': key => { ui.date = stepPeriod(ui.date, ui.exactDate ? 'day' : ui.period, Number(key)); render(); },
  'open-calendar': () => { ui.calendarMonth = ui.date; navigate('boards'); },
  'close-calendar': () => { ui.calendarMonth = ''; navigate('boards'); },
  'step-calendar': key => showCalendarMonth(stepPeriod(ui.calendarMonth, 'month', Number(key)), `[data-action="step-calendar"][data-id="${key}"]`),
  'calendar-today': () => showCalendarMonth(dateKey(), '[data-action="calendar-today"]'),
  'calendar-date': key => {
    ui.date = key;
    ui.exactDate = true;
    ui.calendarMonth = '';
    navigate('boards');
  },
  'toggle-layout': () => {
    state.settings.layout = state.settings.layout === 'free' ? 'grid' : 'free';
    commit();
  },
  'jump-boards': () => document.querySelector('#task-boards').scrollIntoView({block: 'start', behavior: 'smooth'}),
  'scope-completed': () => navigate('completed', new Set(visibleBoards(state, ui).map(board => board.id))),
  'clear-scope': () => { ui.completedScope = null; render(); },
  'scope-reminders': () => remindersDialog(true),
  reminders: () => remindersDialog(),
  'enable-notifications': key => void enableNotifications(key === 'scoped'),
  search: searchDialog,
  'notes-category': switchNotesType,
  'new-note': () => editNote(),
  'import-note': () => document.querySelector('#note-markdown-file').click(),
  'download-note': key => downloadNote(findNote(key)),
  'note-editor-mode': setNoteEditorMode,
  'note-detail': key => noteDetail(findNote(key)),
  'edit-note': key => { const note = findNote(key); if (note) editNote(note); },
  'delete-note': key => removeNote(findNote(key)),
  'storage-settings': storageSettings,
  'forget-mysql': switchToBrowser,
  backup: backupDialog,
  'download-backup': downloadBackup,
  'download-sql-backup': (_key, button) => void downloadSqlBackup(button),
  'clear-demo': clearDemo,
  'new-board': () => editBoard(),
  'board-menu': key => {
    const board = findBoard(key);
    openMenu(board.name, [
      action('编辑或重命名面板', 'edit-board', 'edit', {key}),
      action(board.sort === 'manual' ? '按优先级和截止时间排序' : '手动排序任务', 'task-sort', 'grip', {key}),
      action('删除整个面板', 'delete-board', 'trash', {key, cls: 'plain-danger'}),
    ]);
  },
  'edit-board': key => editBoard(findBoard(key)),
  'delete-board': key => removeBoard(findBoard(key)),
  'board-position': key => boardPosition(findBoard(key)),
  'reset-position': key => { delete state.positions[key]; commit('已恢复面板默认位置'); },
  'task-sort': key => setTaskSort(findBoard(key)),
  'new-task': key => editTask(findBoard(key)),
  'edit-task': key => {
    const task = findTask(key);
    if (task) editTask(findBoard(task.boardId), task);
  },
  'task-detail': key => {
    const task = findTask(key);
    if (task) taskDetail(task);
  },
  'delete-task': key => removeTask(findTask(key)),
  'task-order': key => taskMenu(findTask(key)),
  'move-task-up': key => stepTask(key, -1),
  'move-task-down': key => stepTask(key, 1),
  complete: key => complete(findTask(key), true),
  'restore-task': key => complete(findTask(key), false),
  'new-release': key => editRelease(null, key),
  'release-menu': key => {
    const release = findRelease(key);
    openMenu(`${release.project} ${release.version}`, [
      action('编辑版本卡片', 'edit-release', 'edit', {key}),
      action('删除版本卡片', 'delete-release', 'trash', {key, cls: 'plain-danger'}),
    ]);
  },
  'edit-release': key => editRelease(findRelease(key)),
  'delete-release': key => removeRelease(findRelease(key)),
  'new-branch': key => editBranch(findRelease(key)),
  'edit-branch': key => { const {release, branch} = findBranch(key); editBranch(release, branch); },
  'branch-detail': key => { const {release, branch} = findBranch(key); branchDetail(release, branch); },
  'delete-branch': key => { const {release, branch} = findBranch(key); removeBranch(release, branch); },
  import: () => importDialog(),
  'pick-git': () => void pickDirectory(),
  'check-import': key => dialog.querySelectorAll('input[name=branch]').forEach(input => { input.checked = key === 'all'; }),
  'close-dialog': () => dialog.close(),
  'close-toast': (_key, button) => button.closest('.toast').remove(),
};

function stepTask(key, change) {
  const task = findTask(key);
  const order = taskOrder(findBoard(task.boardId), state.tasks);
  const index = order.indexOf(task) + change;
  if (index >= 0 && index < order.length) moveTask(task, index);
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (Date.now() < suppressClick && button.matches('[data-board-drag], [data-task-drag]')) return;
  actions[button.dataset.action]?.(button.dataset.id, button);
});
dialog.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const error = form.querySelector('.form-error');
  if (error) error.hidden = true;
  onSubmit?.(new FormData(form));
});
dialog.addEventListener('input', event => onInput?.(event));
document.addEventListener('input', event => {
  if (event.target.id === 'notes-query') {
    ui.notes.queries[ui.notes.type] = event.target.value;
    updateNoteList();
  }
  if (event.target.id !== 'completed-filter') return;
  ui.completedFilter = event.target.value;
  document.querySelector('#completed-rows').innerHTML = completedRows(state, ui.completedFilter, ui.completedScope);
});
document.addEventListener('change', event => {
  if (event.target.id === 'note-markdown-file') void importNoteMarkdown(event.target);
  if (event.target.id === 'calendar-month' && event.target.validity.valid && /^\d{4}-\d{2}$/.test(event.target.value)) {
    showCalendarMonth(`${event.target.value}-01`, '#calendar-month');
  }
  if (event.target.id === 'panel-order') {
    state.settings.panelOrder = event.target.value;
    commit();
  }
});
fallback.addEventListener('change', async () => {
  try { importReview(await refsFromFiles(fallback.files)); }
  catch (error) { importDialog(error.message); }
  fallback.value = '';
});
document.addEventListener('keydown', event => {
  if (event.target.dataset?.action === 'notes-category' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const type = event.key === 'Home' ? 'study' : event.key === 'End' ? 'memo' : ui.notes.type === 'study' ? 'memo' : 'study';
    switchNotesType(type);
    return;
  }
  if (state && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    searchDialog();
  }
});

document.addEventListener('pointerdown', event => {
  const handle = event.target.closest('[data-board-drag], [data-task-drag]');
  if (!handle || event.button !== 0 || drag) return;
  const boardMove = handle.hasAttribute('data-board-drag');
  const card = handle.closest(boardMove ? '.board-card' : '.task');
  drag = {handle, card, boardMove, key: handle.dataset.id, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, originalX: card.offsetLeft, originalY: card.offsetTop, moving: false};
});
document.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointer) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moving && Math.hypot(dx, dy) < 5) return;
  if (!drag.moving) {
    drag.moving = true;
    drag.card.classList.add('moving');
    drag.handle.setPointerCapture(event.pointerId);
  }
  if (drag.boardMove) {
    drag.x = Math.min(10_000, Math.max(0, Math.round(drag.originalX + dx)));
    drag.y = Math.min(10_000, Math.max(0, Math.round(drag.originalY + dy)));
    drag.card.style.setProperty('--x', `${drag.x}px`);
    drag.card.style.setProperty('--y', `${drag.y}px`);
  } else {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.task');
    drag.target?.classList.remove('drop-target');
    drag.target = target !== drag.card && target?.parentElement === drag.card.parentElement ? target : null;
    drag.target?.classList.add('drop-target');
  }
});
document.addEventListener('pointerup', finishDrag);
document.addEventListener('pointercancel', finishDrag);
function finishDrag(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  const finished = drag;
  drag = null;
  if (!finished.moving) return;
  suppressClick = Date.now() + 300;
  finished.card.classList.remove('moving');
  finished.target?.classList.remove('drop-target');
  if (event.type === 'pointercancel') { render(); return; }
  if (finished.boardMove) {
    state.positions[finished.key] = {x: finished.x, y: finished.y};
    commit();
  } else if (finished.target) {
    const task = findTask(finished.key);
    const order = taskOrder(findBoard(task.boardId), state.tasks).filter(item => item !== task);
    const dropIndex = order.findIndex(item => item.id === finished.target.dataset.task);
    const rect = finished.target.getBoundingClientRect();
    moveTask(task, dropIndex + (event.clientY >= rect.top + rect.height / 2 ? 1 : 0));
  }
}

window.addEventListener('resize', sizeCanvas);
window.addEventListener('storage', event => {
  if (!usesMySql && event.key === stateKey && event.newValue && !dialog.open && !drag) {
    state = JSON.parse(event.newValue);
    render();
  }
});
if ('serviceWorker' in navigator) {
  worker = navigator.serviceWorker.register('./sw.js').catch(() => null);
  navigator.serviceWorker.addEventListener('message', event => openTaskFromNotification(event.data?.taskId));
}
function openHashTask() {
  if (location.hash.startsWith('#task=')) openTaskFromNotification(location.hash.slice(6));
}
window.addEventListener('hashchange', openHashTask);
function refreshVisibleState() {
  if (document.hidden) return;
  void refreshConnection();
  if (!drag) void checkReminders();
}

async function loadWorkbench() {
  if (usesMySql) {
    showStorageMode('正在连接');
    databaseNotice('');
  }
  try { state = await loadState() || createSeed(); }
  catch (error) {
    showStorageMode();
    const message = error.status ? error.message : '无法读取本机 MySQL。请检查本机服务和浏览器权限。';
    databaseNotice(message, loadWorkbench);
    return;
  }
  if (usesMySql) showStorageMode('已连接');
  render();
  openHashTask();
  void checkReminders();
}

window.addEventListener('focus', refreshVisibleState);
document.addEventListener('visibilitychange', refreshVisibleState);
void loadWorkbench();
setInterval(() => {
  refreshVisibleState();
}, 15_000);
