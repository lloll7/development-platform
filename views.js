import {bounds, dateKey, dueTime, groupProjects, noteTypes, parseDay, periods, periodLabel, priorities, shiftDate, shortDay, statuses, taskOrder, upcoming} from './model.js?v=5';

const paths = {
  logo: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 4 2.5 2.5L22 15',
  board: 'M3 4h18v16H3zM3 9h18M9 9v11', check: 'm5 12 4 4L19 6',
  done: 'M20.6 10a9 9 0 1 1-5.5-6.4M7 11l4 4 9-10',
  git: 'M6 7v10m12-10v3a5 5 0 0 1-5 5H6M8 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v5m8-5v5m-8 6h2m4 0h2m-8 4h2',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9m-8 12a2 2 0 0 0 4 0',
  search: 'M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  left: 'm15 5-7 7 7 7', right: 'm9 5 7 7-7 7', down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6', plus: 'M12 5v14M5 12h14',
  layers: 'm12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  cube: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9 8-4.5m-8 4.5L4 7.5m8 4.5v9',
  book: 'M4 19a3 3 0 0 1 3-3h13M7 3h13v19H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm1 5h8m-8 4h6',
  rocket: 'M8 16c3 1 4-2 6-4 4-4 4-7 4-9-2 0-5 0-9 4-2 2-5 3-4 6m3 3-2 2m2-2-3-3m2-4H4l-1 4h2m8 3v3l-4 1v-3m5-9h.01M3 21l2-2',
  layout: 'M3 4h18v16H3zM3 9h18m-12 0v11m6-11v11', move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  more: 'M4 12h.01M12 12h.01M20 12h.01', clock: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  edit: 'm14 5 5 5m-15 7 1-4L15 3a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L11 19l-4 1H4z',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v6m4-6v6', close: 'm6 6 12 12M6 18 18 6',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  terminal: 'M3 5h18v14H3zM7 9l3 3-3 3m6 0h4', refresh: 'M20 8a8 8 0 1 0 0 8M20 4v5h-5',
  person: 'M5 21v-2a7 7 0 0 1 14 0v2M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  braces: 'M9 3H7a2 2 0 0 0-2 2v4a3 3 0 0 1-3 3 3 3 0 0 1 3 3v4a2 2 0 0 0 2 2h2m6-18h2a2 2 0 0 1 2 2v4a3 3 0 0 0 3 3 3 3 0 0 0-3 3v4a2 2 0 0 1-2 2h-2',
  copy: 'M8 8h12v12H8zM16 4H4v12',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
};
export const icon = (name, size = 19) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.board}"/></svg>`;
export const e = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
export const action = (label, name, glyph, {key = '', cls = '', attrs = ''} = {}) => `<button type="button" class="button ${cls}" data-action="${name}" data-id="${e(key)}" ${attrs}>${glyph ? icon(glyph) : ''}${label}</button>`;
export const iconButton = (label, name, glyph, {key = '', cls = '', attrs = ''} = {}) => `<button type="button" class="icon-button ${cls}" data-action="${name}" data-id="${e(key)}" title="${e(label)}" aria-label="${e(label)}" ${attrs}>${icon(glyph)}</button>`;
export const empty = (glyph, title, message, button = '') => `<div class="empty">${icon(glyph)}<strong>${title}</strong><p>${message}</p>${button}</div>`;
export const viewLabels = {boards: '待办面板', releases: '项目版本', completed: '已完成的任务', notes: '笔记/备忘录', json: 'JSON 格式化'};

function nav(view, state, includeNotes) {
  const count = state.tasks.filter(task => task.doneAt).length;
  return Object.entries(viewLabels).filter(([name]) => includeNotes || name !== 'notes').map(([name, label]) => {
    const glyph = {boards: 'board', releases: 'git', completed: 'done', notes: 'edit', json: 'braces'}[name];
    const selected = name === view;
    return `<button type="button" data-action="nav" data-id="${name}" class="nav-button ${selected ? 'active' : ''}" ${selected ? 'aria-current="page"' : ''}>${icon(glyph)}${label}${name === 'completed' && count ? `<span class="nav-count">${count}</span>` : ''}</button>`;
  }).join('');
}
export const mobileNav = (view, state, includeNotes) => `<nav class="mobile-nav" aria-label="工作区">${nav(view, state, includeNotes)}</nav>`;
export function sidebar(view, state, includeNotes) {
  return `<div class="brand"><span class="brand-icon">${icon('logo')}</span><div><strong class="brand-name">开发工作台</strong><span class="brand-subtitle">Workbench</span></div></div>
    <div class="nav-label">工作区</div><nav class="nav" aria-label="工作区">${nav(view, state, includeNotes)}</nav>
    <div class="sidebar-bottom">${state.showDemo ? `<div class="demo-card">当前包含示例记录<button type="button" data-action="clear-demo">清除示例数据</button></div>` : ''}<div class="workspace-note"><div class="avatar">${icon('person')}</div><strong>个人工作区</strong></div></div>`;
}
export function topbar(view, state) {
  return `<div class="breadcrumb"><span>工作区</span>${icon('right')}<strong>${viewLabels[view]}</strong></div>
    <div class="top-actions"><button type="button" class="search-trigger" data-action="search" aria-label="搜索记录">${icon('search')}<span>搜索记录</span><kbd>Ctrl K</kbd></button>${iconButton('备份与导入', 'backup', 'layers')}
    <button type="button" class="icon-button" data-action="reminders" title="截止提醒" aria-label="截止提醒">${icon('bell')}${state.tasks.some(task => upcoming(task)) ? '<span class="notice-dot"></span>' : ''}</button></div>`;
}
export const heading = (title, desc, buttons = '') => `<div class="page-heading"><div><h1>${title}</h1><p>${desc}</p></div>${buttons ? `<div class="heading-actions">${buttons}</div>` : ''}</div>`;

export function formatDue(value, showYear = false) {
  if (!value) return '未设截止时间';
  const iso = value.slice(0, 10);
  const time = value.slice(11, 16);
  return `${showYear ? `${iso.slice(0, 4)}年` : ''}${shortDay(iso)}${time ? ` ${time}` : ''}`;
}
export function formatDone(value) {
  const date = new Date(value);
  return `${shortDay(dateKey(date))} ${date.toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit'})}`;
}

function overview(tasks, date, period) {
  const completed = tasks.filter(task => task.doneAt).length;
  const remaining = tasks.length - completed;
  const soon = tasks.filter(task => upcoming(task)).length;
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const current = bounds(dateKey(), period)[0] === bounds(date, period)[0];
  const title = current ? {day: '今日进度', week: '本周进度', month: '本月进度'}[period] : `${periods[period]}计划进度`;
  const stat = (label, value, glyph, name) => `<button type="button" class="stat" data-action="${name}"><span>${icon(glyph)}${label}</span><strong>${value}</strong></button>`;
  return `<section class="overview" aria-labelledby="overview-title"><div><div class="overview-date">${icon('calendar')}${e(periodLabel(date, period))}</div><h2 id="overview-title">${title}</h2><div class="progress-line"><div class="meter" role="progressbar" aria-label="完成度" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div><span>${progress}% 已完成</span></div></div>
    <div class="stats">${stat('待处理', remaining, 'board', 'jump-boards')}${stat('即将到期', soon, 'clock', 'scope-reminders')}${stat('已完成', completed, 'done', 'scope-completed')}</div></section>`;
}

function taskRow(task, manual) {
  const overdue = task.due && dueTime(task) <= Date.now();
  const due = task.due ? formatDue(task.due) : '无截止时间';
  const title = e(task.title);
  return `<article class="task ${task.priority}" data-task="${task.id}"><button class="task-check" type="button" data-action="complete" data-id="${task.id}" aria-label="完成任务：${title}" title="标记完成">${icon('check')}</button>
    <div><button type="button" class="task-title" data-action="task-detail" data-id="${task.id}">${title}</button><div class="task-meta"><span class="pill ${task.priority}">${priorities[task.priority].label}</span><span class="due-date ${overdue ? 'overdue' : ''}">${icon('clock')}${overdue ? '已逾期 · ' : ''}${e(due)}</span></div></div>
    <div class="task-actions">${manual ? iconButton('拖动任务或打开操作菜单', 'task-order', 'grip', {key: task.id, cls: 'subtle task-drag', attrs: 'data-task-drag'}) : iconButton('任务操作', 'task-order', 'more', {key: task.id, cls: 'subtle compact'})}</div></article>`;
}
function boardCard(board, state, position) {
  const list = taskOrder(board, state.tasks);
  const style = position ? `style="--x:${position.x}px;--y:${position.y}px"` : '';
  const emblem = {indigo: 'cube', teal: 'rocket', amber: 'book'}[board.color];
  return `<article class="board-card ${board.color}" data-board="${board.id}" ${style}><header class="board-head"><div class="board-emblem">${icon(emblem)}</div><div class="board-head-copy"><div class="board-title"><h3>${e(board.name)}</h3><span class="count-badge">${list.length}</span></div><p>${periods[board.period]}面板 · ${shortDay(board.date)}${board.sort === 'manual' ? ' · 手动排序' : ''}</p></div>
    <div class="board-tools">${position ? iconButton('拖动面板或输入坐标', 'board-position', 'move', {key: board.id, cls: 'subtle compact board-move', attrs: 'data-board-drag'}) : ''}${iconButton('面板设置', 'board-menu', 'more', {key: board.id, cls: 'subtle compact'})}</div></header>
    <div class="task-list">${list.map(task => taskRow(task, board.sort === 'manual')).join('') || '<p class="board-empty">暂无待办任务</p>'}</div>${action('添加任务', 'new-task', 'plus', {key: board.id, cls: 'add-row'})}</article>`;
}

export function visibleBoards(state, ui) {
  const [start, end] = bounds(ui.date, ui.period);
  return state.boards.filter(board => ui.exactDate ? board.date === ui.date : board.period === ui.period && board.date >= start && board.date <= end)
    .sort((a, b) => (state.settings.panelOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.name.localeCompare(b.name, 'zh-CN'));
}

function calendarDay(date, boards, today) {
  const isToday = date === today;
  const names = boards.slice(0, 2).map(board => `<span class="calendar-panel-name">${e(board.name)}</span>`).join('');
  return `<td><button type="button" class="calendar-day${boards.length ? ' has-panels' : ''}" data-action="calendar-date" data-id="${date}" aria-label="${e(periodLabel(date, 'day'))}${isToday ? '，今天' : ''}，${boards.length} 个面板"${isToday ? ' aria-current="date"' : ''}>
    <span class="calendar-day-header"><time datetime="${date}">${Number(date.slice(8))}</time>${boards.length ? `<span class="calendar-count">${boards.length} 个</span>` : ''}</span>
    ${names}</button></td>`;
}

function boardCalendar(state, date) {
  const today = dateKey();
  const [first, last] = bounds(date, 'month');
  const offset = (parseDay(first).getDay() + 6) % 7;
  const days = Number(last.slice(8));
  const panels = new Map();
  for (const board of state.boards) {
    if (board.date < first || board.date > last) continue;
    if (!panels.has(board.date)) panels.set(board.date, []);
    panels.get(board.date).push(board);
  }
  const cells = Array.from({length: Math.ceil((offset + days) / 7) * 7}, (_, index) => {
    if (index < offset || index >= offset + days) return '<td class="calendar-blank"></td>';
    const key = shiftDate(first, index - offset);
    return calendarDay(key, panels.get(key) || [], today);
  });
  const rows = [];
  for (let index = 0; index < cells.length; index += 7) rows.push(`<tr>${cells.slice(index, index + 7).join('')}</tr>`);
  return `${heading('面板日历', '按面板日期查看日、周、月记录，点击日期打开当天的面板。', action('返回面板', 'close-calendar', 'left'))}
    <section class="calendar" aria-labelledby="calendar-month-title">
      <header class="calendar-toolbar">
        <div class="toolbar-group"><h2 id="calendar-month-title">${e(periodLabel(date, 'month'))}</h2>${action('本月', 'calendar-today', '')}</div>
        <div class="toolbar-group">${iconButton('上个月', 'step-calendar', 'left', {key: '-1'})}<input type="month" id="calendar-month" aria-label="跳转月份" min="0100-01" max="9999-12" value="${first.slice(0, 7)}">${iconButton('下个月', 'step-calendar', 'right', {key: '1'})}</div>
      </header>
      <table class="calendar-grid" aria-labelledby="calendar-month-title">
        <thead><tr>${Array.from('一二三四五六日', day => `<th scope="col">周${day}</th>`).join('')}</tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </section>`;
}

export function boardPage(state, ui) {
  if (ui.calendarMonth) return boardCalendar(state, ui.calendarMonth);
  const boards = visibleBoards(state, ui);
  const ids = new Set(boards.map(board => board.id));
  const free = state.settings.layout === 'free';
  const period = ui.exactDate ? 'day' : ui.period;
  const cards = free
    ? `<p class="custom-hint">按住面板右上角的移动图标拖动，或点击图标输入坐标。</p><div class="canvas-scroll"><div class="canvas">${boards.map((board, index) => boardCard(board, state, state.positions[board.id] || {x: 12 + (index % 3) * 325, y: 12 + Math.floor(index / 3) * 432})).join('')}</div></div>`
    : `<div class="boards">${boards.map(board => boardCard(board, state)).join('')}</div>`;
  return `${heading('待办工作台', '按日、周、月组织待办，随时查看截止时间和完成进度。', action('日历总览', 'open-calendar', 'calendar') + action('新建面板', 'new-board', 'plus', {cls: 'primary'}))}
    ${overview(state.tasks.filter(task => ids.has(task.boardId)), ui.date, period)}
    <section class="board-section" id="task-boards" aria-labelledby="boards-title"><div class="section-heading"><h2 id="boards-title">我的面板</h2><span class="count-badge">${boards.length}</span></div>
    <div class="board-toolbar"><div class="toolbar-group"><div class="segmented" aria-label="时间维度">${Object.entries(periods).map(([name, label]) => `<button type="button" data-action="period" data-id="${name}" class="${!ui.exactDate && ui.period === name ? 'active' : ''}" aria-pressed="${!ui.exactDate && ui.period === name}">${label}</button>`).join('')}
    <button type="button" data-action="exact-date" class="${ui.exactDate ? 'active' : ''}" aria-pressed="${ui.exactDate}">当天全部</button></div>
    <div class="date-switch">${iconButton('上一时间段', 'step-date', 'left', {key: '-1', cls: 'subtle compact'})}<span>${e(periodLabel(ui.date, period))}</span>${iconButton('下一时间段', 'step-date', 'right', {key: '1', cls: 'subtle compact'})}</div></div>
    <div class="toolbar-group"><label class="toolbar-select"><select id="panel-order" aria-label="面板日期排序" ${free ? 'disabled' : ''}><option value="asc">日期升序</option><option value="desc" ${state.settings.panelOrder === 'desc' ? 'selected' : ''}>日期降序</option></select>${icon('down')}</label>
    ${action(free ? '自由布局' : '日期布局', 'toggle-layout', free ? 'move' : 'layout', {cls: free ? 'selected' : '', attrs: `aria-pressed="${free}" title="切换日期布局和自由布局"`})}</div></div>
    ${boards.length ? cards : empty('board', '这个时段还没有面板', '新建面板，或切换日期查看其他计划。', action('新建面板', 'new-board', 'plus'))}</section>`;
}

function releaseCard(release) {
  return `<article class="release-card"><header class="release-header"><div class="release-copy"><h3><span class="version-pill">${e(release.version)}</span><span class="count-badge">${release.branches.length} 个分支</span></h3>${release.notes ? `<p>${e(release.notes)}</p>` : ''}</div>
    <div class="release-actions">${action('添加分支', 'new-branch', 'plus', {key: release.id})}${iconButton('版本卡片设置', 'release-menu', 'more', {key: release.id, cls: 'subtle'})}</div></header>
    ${release.branches.length ? `<div class="table-scroll"><table><thead><tr><th>分支名</th><th>关联需求或改动</th><th>状态</th><th>操作</th></tr></thead><tbody>${release.branches.map(branch => `<tr><td><button type="button" class="table-link mono" data-action="branch-detail" data-id="${branch.id}">${e(branch.name)}</button></td><td>${e(branch.summary || '—')}</td><td><span class="pill ${branch.status}">${statuses[branch.status]}</span></td><td>${iconButton('编辑分支', 'edit-branch', 'edit', {key: branch.id, cls: 'subtle compact'})}${iconButton('删除分支', 'delete-branch', 'trash', {key: branch.id, cls: 'subtle compact'})}</td></tr>`).join('')}</tbody></table></div>` : '<p class="board-empty">此版本暂无分支记录</p>'}</article>`;
}

export function releasePage(state) {
  const projects = groupProjects(state.releases);
  const cards = projects.map(project => `<section class="project-card" aria-label="${e(project.name)}">
    <header class="project-header"><div class="board-emblem">${icon('git')}</div><div class="project-title"><h2>${e(project.name)}</h2><span class="count-badge">${project.releases.length} 个版本</span></div>
    ${action('添加版本', 'new-release', 'plus', {key: project.name})}</header>
    <div class="project-versions">${project.releases.map(releaseCard).join('')}</div></section>`).join('');
  return `${heading('项目版本', '在项目下管理版本，在版本下跟踪分支。', action('导入本地 Git', 'import', 'folder') + action('新建项目', 'new-release', 'plus', {cls: 'primary'}))}<div class="release-list">${cards || empty('git', '还没有项目版本', '新建项目并添加首个版本，或从本地 Git 导入。')}</div>`;
}

const noteDateFormat = new Intl.DateTimeFormat('zh-CN', {dateStyle: 'medium', timeStyle: 'short'});
export const formatNoteDate = value => noteDateFormat.format(new Date(value));

export function noteCards(notes = [], {queries, type}) {
  const category = notes.filter(note => note.type === type);
  const term = queries[type].trim().toLowerCase();
  const visible = category.filter(note => [note.title, note.content].some(text => text.toLowerCase().includes(term)))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  if (!visible.length) return category.length
    ? empty('search', '没有符合条件的笔记', '试试其他关键词。')
    : empty('edit', `还没有${noteTypes[type]}`, '新建一条笔记，或导入 Markdown 文件。');

  return `<div class="note-grid">${visible.map(note => `<article class="note-card">
    <h2><button class="table-link" type="button" data-action="note-detail" data-id="${e(note.id)}">${e(note.title)}</button></h2>
    ${note.content ? `<p class="note-preview">${e(note.content.slice(0, 220))}${note.content.length > 220 ? '…' : ''}</p>` : ''}
    <time datetime="${e(note.updatedAt)}">${e(formatNoteDate(note.updatedAt))}</time>
    </article>`).join('')}</div>`;
}

export function notesPage(state, ui) {
  const {type, queries} = ui.notes;
  const tabs = Object.entries(noteTypes).map(([key, label]) => `<button type="button" id="note-tab-${key}" role="tab" aria-selected="${key === type}" aria-controls="notes-panel" tabindex="${key === type ? 0 : -1}" class="${key === type ? 'active' : ''}" data-action="notes-category" data-id="${key}">${label}</button>`).join('');
  const buttons = action('导入 .md', 'import-note', 'folder') + action('新建笔记', 'new-note', 'plus', {cls: 'primary'});
  return `${heading(viewLabels.notes, '用 Markdown 记录学习心得和日常备忘。', buttons)}
    <input type="file" id="note-markdown-file" accept=".md,.markdown,text/markdown" hidden>
    <div class="notes-controls"><div class="segmented" role="tablist" aria-label="笔记类别">${tabs}</div>
    <input type="search" id="notes-query" aria-label="搜索当前类别的笔记" placeholder="搜索标题或正文" value="${e(queries[type])}"></div>
    <section id="notes-panel" role="tabpanel" aria-labelledby="note-tab-${type}"><div id="note-list">${noteCards(state.notes, ui.notes)}</div></section>`;
}

export function completedRows(state, filter, scope) {
  const names = new Map(state.boards.map(board => [board.id, board.name]));
  const search = filter.trim().toLowerCase();
  const done = state.tasks.filter(task => task.doneAt && (!scope || scope.has(task.boardId)) && [task.title, task.notes, names.get(task.boardId)].some(value => value?.toLowerCase().includes(search))).sort((a, b) => b.doneAt.localeCompare(a.doneAt));
  if (!done.length) return empty('done', '没有符合条件的已完成任务', '完成待办后，可在这里查看任务记录。');
  return `<div class="table-shell"><div class="table-scroll"><table><thead><tr><th>任务</th><th>面板</th><th>优先级</th><th>完成时间</th><th>操作</th></tr></thead><tbody>${done.map(task => `<tr><td><button class="table-link" type="button" data-action="task-detail" data-id="${task.id}">${e(task.title)}</button></td><td>${e(names.get(task.boardId) || '已删除的面板')}</td><td><span class="pill ${task.priority}">${priorities[task.priority].label}</span></td><td>${e(formatDone(task.doneAt))}</td><td><div class="completed-task-actions">
    ${iconButton('恢复待办', 'restore-task', 'refresh', {key: task.id, cls: 'subtle compact'})}
    ${iconButton('编辑任务', 'edit-task', 'edit', {key: task.id, cls: 'subtle compact'})}
    ${iconButton('删除任务', 'delete-task', 'trash', {key: task.id, cls: 'subtle compact plain-danger'})}</div></td></tr>`).join('')}</tbody></table></div></div>`;
}
export function completedPage(state, ui) {
  return `${heading('已完成的任务', '查看任务详情、原面板和完成时间，也可以把任务恢复到待办。')}
    <div class="completed-controls"><input type="search" id="completed-filter" aria-label="筛选已完成任务" placeholder="搜索任务、备注或面板" value="${e(ui.completedFilter)}">${ui.completedScope ? action('查看全部已完成任务', 'clear-scope', 'layers') : ''}</div><div id="completed-rows">${completedRows(state, ui.completedFilter, ui.completedScope)}</div>`;
}
