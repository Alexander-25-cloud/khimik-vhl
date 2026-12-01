#!/usr/bin/env node
// Загрузка данных ВХЛ для публикации на GitHub Pages.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const SEASON_ID = '1430';
const TEAM_ID = '15532';
const BASE = `https://www.vhlru.ru/stats/players/${SEASON_ID}/`;
const CALENDAR_URL = `https://www.vhlru.ru/calendar/${SEASON_ID}/0/${TEAM_ID}/`;
const STANDINGS_URL = `https://www.vhlru.ru/standings/league/${SEASON_ID}/`;
const CLUBS_URL = 'https://www.vhlru.ru/teams/';
function download(url) {
  return execFileSync('curl', ['-fsSL', '--retry', '2', '--connect-timeout', '20', '--max-time', '60', '-A', 'Mozilla/5.0 (compatible; KhimikStats)', url], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
}

function cleanText(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

// Разбирает таблицу .table-players: находит нужные столбцы по заголовкам.
function parsePlayers(html) {
  const tableMatch = html.match(/<table class="table table-players">([\s\S]*?)<\/table>/);
  if (!tableMatch) throw new Error('Таблица игроков не найдена на странице');
  const table = tableMatch[1];

  const headers = [];
  const thRe = /<th[^>]*>([\s\S]*?)<\/th>/g;
  let m;
  while ((m = thRe.exec(table))) headers.push(cleanText(m[1]));

  const col = (name) => {
    const i = headers.indexOf(name);
    if (i === -1) throw new Error('Нет столбца «' + name + '» (структура сайта изменилась?)');
    return i;
  };
  const idx = {
    name: col('Игрок'), num: col('#'), games: col('И'), goals: col('Ш'),
    assists: col('А'), points: col('О'), shots: col('БВ'), toi: col('ВП/И'),
  };

  const body = (table.split(/<tbody>/)[1] || '');
  const rows = body.split(/<tr[\s>]/).slice(1);
  const players = [];
  rows.forEach((row) => {
    const cells = [];
    const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/g;
    let c;
    while ((c = tdRe.exec(row))) cells.push(cleanText(c[1]));
    if (cells.length < headers.length) return;
    players.push({
      num: cells[idx.num], name: cells[idx.name], games: cells[idx.games],
      goals: cells[idx.goals], assists: cells[idx.assists], points: cells[idx.points],
      shots: cells[idx.shots], toi: cells[idx.toi],
    });
  });

  players.sort((a, b) => (parseInt(a.num, 10) || 999) - (parseInt(b.num, 10) || 999));
  return players;
}

function parseStandings(html) {
  const table = html.match(/<table\b[^>]*data-table-fixed-column="2"[^>]*>([\s\S]*?)<\/table>/);
  if (!table) throw new Error('Турнирная таблица не найдена');
  const rows = table[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g) || [];
  const teamRows = rows.filter(row => /\/stats\/players\/1430\/all\/\d+\//.test(row));
  const row = teamRows.find(item => item.indexOf('/all/' + TEAM_ID + '/') !== -1);
  if (!row) throw new Error('Химик не найден в турнирной таблице');
  const cells = Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g), m => cleanText(m[1]));
  if (cells.length < 11 || !/^\d+$/.test(cells[0]) || !/^\d+$/.test(cells[2]) || !/^\d+$/.test(cells[10])) {
    throw new Error('Не удалось разобрать турнирную таблицу');
  }
  const standings = teamRows.map(item => {
    const values = Array.from(item.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g), m => cleanText(m[1]));
    if (values.length < 11 || !/^\d+$/.test(values[0]) || !/^\d+$/.test(values[2]) || !/^\d+$/.test(values[10])) {
      throw new Error('Не удалось разобрать строку турнирной таблицы');
    }
    return { place: values[0], team: values[1], games: values[2], points: values[10], khimik: item.indexOf('/all/' + TEAM_ID + '/') !== -1 };
  });
  return { place: cells[0], teams: teamRows.length, games: cells[2], points: cells[10], rows: standings };
}

function parseClubLogos(html) {
  const logos = {};
  const clubs = html.match(/<div class="club_item">[\s\S]*?<\/li>/g) || [];
  clubs.forEach(club => {
    const image = club.match(/<img\s+src="(\/upload\/[^"<>]+)"/);
    const name = club.match(/<p class="club_item__title"><strong>([\s\S]*?)<\/strong>/);
    if (image && name) logos[cleanText(name[1])] = 'https://www.vhlru.ru' + image[1];
  });
  if (!Object.keys(logos).length) throw new Error('Эмблемы команд не найдены');
  return logos;
}

function parseSchedule(html) {
  const groups = html.split('calendar-page__group--code-past');
  if (groups.length < 2 || groups[0].indexOf('calendar-page__group--code-future') === -1) {
    throw new Error('Раздел календаря не найден');
  }
  const future = groups[0].split('calendar-page__group--code-future').pop();
  const days = future.split(/<div class="calendar-page__day"[^>]*>/).slice(1);
  return days.map(day => {
    const get = (cls) => {
      const match = day.match(new RegExp('<div class="' + cls + '">([\\s\\S]*?)</div>'));
      return match ? cleanText(match[1]) : '';
    };
    const teams = Array.from(day.matchAll(/<div class="calendar-page__match-team-name">([\s\S]*?)<\/div>/g), m => cleanText(m[1]));
    const logos = Array.from(day.matchAll(/<div class="calendar-page__match-team-logo">\s*<img\s+src="(https:\/\/img\.khl\.ru\/teams\/ru\/[^"<>]+)"/g), m => m[1]);
    const date = get('calendar-page__day-date');
    const city = get('calendar-page__match-city');
    const time = get('calendar-page__match-date-time');
    if (!date || teams.length !== 2 || !teams.includes('Химик')) throw new Error('Не удалось разобрать календарь');
    return { date, time, city, home: teams[0], away: teams[1], homeLogo: logos[0] || '', awayLogo: logos[1] || '' };
  });
}


function main() {
  const forwards = parsePlayers(download(`${BASE}forwards/${TEAM_ID}/`));
  const defenders = parsePlayers(download(`${BASE}defenses/${TEAM_ID}/`));
  if (!forwards.length || !defenders.length) throw new Error('Пустой список игроков');
  const standings = parseStandings(download(STANDINGS_URL));
  const schedule = parseSchedule(download(CALENDAR_URL));
  const logos = parseClubLogos(download(CLUBS_URL));
  standings.rows.forEach(row => { row.logo = logos[row.team] || ''; });
  const updated = new Date().toISOString();
  const data = { updated, source: 'https://www.vhlru.ru/stats/players/', forwards, defenders,
    standings, standingsUpdated: updated, schedule, scheduleUpdated: updated };
  const output = '// Файл создаётся автоматически — не редактируйте вручную.\nwindow.KHIMIK_STATS = ' + JSON.stringify(data, null, 2) + ';\n';
  const destination = path.join(__dirname, 'data.js');
  const temporary = destination + '.tmp';
  fs.writeFileSync(temporary, output);
  fs.renameSync(temporary, destination);
  console.log(`Обновлено: ${forwards.length} нападающих, ${defenders.length} защитников, ${standings.rows.length} команд, ${schedule.length} встреч`);
}
main();
