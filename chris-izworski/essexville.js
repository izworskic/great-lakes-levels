// The visible table is the sole source of observations. Leave it usable on its own.
(() => {
  const panel = document.getElementById('essexville');
  if (!panel) return;
  const slider = panel.querySelector('input');
  const rows = Array.from(panel.querySelectorAll('tbody tr'), row => ({
    time: row.cells[0].textContent,
    mm: Array.from(row.querySelectorAll('td'), cell => Math.round(parseFloat(cell.textContent) * 1000))
  }));
  // Plot 176.700 down to 176.100 meters on a 320 by 150 coordinate grid.
  const y = mm => (176700 - mm) / 4;
  const x = index => index * 320 / (rows.length - 1);
  if (rows.length !== 17 || rows.some(row => row.mm.length !== 2 ||
      row.mm.some(mm => !Number.isFinite(mm) || y(mm) < 0 || y(mm) > 150))) return;

  const chart = panel.querySelector('.comparison');
  const cursor = chart.querySelector('line');
  const buttons = chart.querySelectorAll('button');
  const days = ['march', 'may'].map((name, day) => {
    const points = rows.map((row, index) => x(index) + ',' + y(row.mm[day]));
    chart.querySelector('polyline.' + name).setAttribute('points', points.join(' '));
    return { dot: chart.querySelector('i.' + name), value: chart.querySelector('.' + name + ' strong') };
  });

  function showHour() {
    const index = slider.valueAsNumber - Number(slider.min);
    const { time, mm } = rows[index];
    const gap = Math.abs(mm[0] - mm[1]) / 25.4;
    const higher = mm[0] > mm[1] ? 'March' : 'May';
    const comparison = gap === 0 ? 'Same level' : higher + ' +' + gap.toFixed(1) + ' in';
    cursor.setAttribute('x1', x(index));
    cursor.setAttribute('x2', x(index));
    days.forEach(({ dot, value }, day) => {
      dot.style.left = x(index) / 320 * 100 + '%';
      dot.style.top = y(mm[day]) / 150 * 100 + '%';
      value.textContent = (mm[day] / 1000).toFixed(3) + ' m';
    });
    slider.setAttribute('aria-valuetext', time + ' EDT. March 27, ' + days[0].value.textContent +
      '. May 1, ' + days[1].value.textContent + '.');
    chart.querySelector('output').textContent = time + ' · ' + comparison;
    buttons.forEach(button => button.setAttribute('aria-pressed', button.value === slider.value));
  }

  slider.addEventListener('input', showHour);
  buttons.forEach(button => button.addEventListener('click', () => {
    slider.value = button.value;
    showHour();
  }));
  showHour();
  chart.hidden = false;
})();
