// Заполняет таблицы данными из data.js и периодически подхватывает обновления.

const RELOAD_EVERY_MS = 6 * 60 * 60 * 1000;

function cellValue(value) {
  const v = String(value ?? '').trim();
  return v === '' || v === '0' || v === '-' ? '—' : v;
}

function renderTable(tbodyId, players) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody || !Array.isArray(players) || players.length === 0) return;

  tbody.replaceChildren(
    ...players.map((p) => {
      const tr = document.createElement('tr');
      [p.num, p.name, p.games, p.goals, p.assists, p.points, p.shots, p.toi].forEach((value, i) => {
        const td = document.createElement('td');
        td.textContent = i === 1 ? value : cellValue(value);
        tr.appendChild(td);
      });
      return tr;
    })
  );
}

function renderStats() {
  const data = window.KHIMIK_STATS;
  const status = document.getElementById('update-status');

  if (!data) {
    if (status) status.textContent = 'Автообновление ещё не запускалось — показаны сохранённые данные';
    return;
  }

  renderTable('forwards-body', data.forwards);
  renderTable('defenders-body', data.defenders);
  renderStandings(data);
  renderSchedule(data);

  if (status) {
    const updated = new Date(data.updated);
    status.textContent = 'Данные с сайта ВХЛ обновлены: ' + updated.toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  }
}

function formatUpdated(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function addUpdated(container, value) {
  const date = formatUpdated(value);
  if (!date) return;
  const note = document.createElement('p');
  note.className = 'info-note';
  note.textContent = 'Обновлено: ' + date;
  container.appendChild(note);
}

function renderStandings(data) {
  const tbody = document.getElementById('standings-body');
  if (!tbody || !data.standings) return;
  const standings = data.standings;
  const rows = standings.rows || [{ ...standings, team: 'Химик', khimik: true }];
  tbody.replaceChildren(...rows.map(entry => {
    const row = document.createElement('tr');
    if (entry.khimik) row.className = 'khimik-row';
    [entry.place, entry.team, entry.games, entry.points].forEach((value, index) => {
      const cell = document.createElement('td');
      if (index === 1 && entry.logo && /^https:\/\/www\.vhlru\.ru\/upload\//.test(entry.logo)) {
        const content = document.createElement('span');
        content.className = 'standings-team';
        const logo = document.createElement('img');
        logo.src = entry.logo;
        logo.alt = '';
        logo.loading = 'lazy';
        logo.addEventListener('error', () => { logo.hidden = true; });
        const name = document.createElement('span');
        name.textContent = value;
        content.append(logo, name);
        cell.appendChild(content);
      } else {
        cell.textContent = value;
      }
      row.appendChild(cell);
    });
    return row;
  }));
  const updated = document.getElementById('standings-updated');
  const date = formatUpdated(data.standingsUpdated);
  if (updated) updated.textContent = date ? 'Обновлено: ' + date : '';
}

function renderSchedule(data) {
  const container = document.getElementById('schedule-info');
  if (!container || !Array.isArray(data.schedule)) return;
  container.replaceChildren();
  if (!data.schedule.length) {
    container.textContent = 'Предстоящих встреч в календаре ВХЛ нет.';
  } else {
    const list = document.createElement('ul');
    list.className = 'match-list';
    data.schedule.forEach(match => {
      const item = document.createElement('li');
      const date = document.createElement('span');
      date.className = 'match-date';
      date.textContent = match.date + (match.time ? ', ' + match.time : '');
      const teams = document.createElement('span');
      teams.className = 'match-teams';
      const addTeam = (name, url) => {
        const team = document.createElement('span');
        team.className = 'match-team';
        if (url && /^https:\/\/img\.khl\.ru\/teams\/ru\//.test(url)) {
          const logo = document.createElement('img');
          logo.src = url;
          logo.alt = '';
          logo.loading = 'lazy';
          logo.addEventListener('error', () => { logo.hidden = true; });
          team.appendChild(logo);
        }
        const label = document.createElement('span');
        label.textContent = name;
        team.appendChild(label);
        teams.appendChild(team);
      };
      addTeam(match.home, match.homeLogo);
      const separator = document.createElement('span');
      separator.textContent = '—';
      teams.appendChild(separator);
      addTeam(match.away, match.awayLogo);
      const city = document.createElement('span');
      city.className = 'match-city';
      city.textContent = match.city || 'Город уточняется';
      item.append(date, teams, city);
      list.appendChild(item);
    });
    container.appendChild(list);
  }
  addUpdated(container, data.scheduleUpdated);
}

renderStats();
setTimeout(() => location.reload(), RELOAD_EVERY_MS);
