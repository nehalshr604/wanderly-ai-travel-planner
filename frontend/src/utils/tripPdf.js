import { jsPDF } from 'jspdf';

const INK = [40, 36, 33];
const MUTED = [115, 106, 100];
const PRIMARY = [153, 65, 28];
const SECONDARY = [84, 99, 76];
const LINE = [226, 214, 204];
const CATEGORY_COLORS = {
  Stay: [153, 65, 28],
  Food: [84, 99, 76],
  Transport: [186, 140, 86],
  Activities: [121, 84, 43],
};

const PT_MM = 25.4 / 72; // 1 point in millimetres
const SCALE = 4; // canvas pixels per point (higher is sharper)
// The browser picks the first font in this list that has the letter it needs
const FONT_STACK =
  "'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans JP', 'Nirmala UI', 'Yu Gothic UI', 'Meiryo', 'Hiragino Sans', 'Malgun Gothic', 'Microsoft YaHei', 'Segoe UI', Arial, sans-serif";

// ---------- Text helpers ----------
// Cleans text and swaps symbols the PDF font cannot draw
const prep = (value) =>
  String(value ?? '')
    .normalize('NFC')
    .replace(/₹/g, 'Rs. ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF]/g, '-')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Can the standard PDF font draw this text? (English letters and Latin accents)
const isPlain = (s) => !/[^\x20-\x7E\u00A0-\u00FF]/.test(s);

const rs = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

const dateText = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
    : '';

// ---------- Drawing text with the browser (for Hindi, Japanese and other scripts) ----------
const fontString = (sizePt, style) =>
  `${style.includes('italic') ? 'italic ' : ''}${style.includes('bold') ? 'bold ' : ''}${sizePt * SCALE}px ${FONT_STACK}`;

let measureCtx = null;
const widthMm = (text, sizePt, style) => {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = fontString(sizePt, style);
  return (measureCtx.measureText(text).width / SCALE) * PT_MM;
};

// Splits text into letters the way a person sees them (keeps Hindi matras with their letter)
const graphemes = (text) =>
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    : Array.from(text);

// Wraps text to a width. Breaks at spaces when it can, and between letters when there are no spaces.
function wrapImageText(text, maxMm, sizePt, style) {
  const lines = [];
  let line = '';
  for (const ch of graphemes(text)) {
    const candidate = line + ch;
    if (line && widthMm(candidate, sizePt, style) > maxMm) {
      const cut = line.lastIndexOf(' ');
      if (cut > 0 && ch !== ' ') {
        lines.push(line.slice(0, cut).trim());
        line = line.slice(cut + 1) + ch;
      } else {
        lines.push(line.trim());
        line = ch === ' ' ? '' : ch;
      }
    } else {
      line = candidate;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.length ? lines : [''];
}

// Draws one line of text on a canvas and returns it as an image
function lineImage(text, sizePt, style, color) {
  const baseline = sizePt * SCALE * 1.25; // room above the baseline for Hindi marks
  const w = Math.ceil((widthMm(text, sizePt, style) / PT_MM) * SCALE) + 8;
  const h = Math.ceil(sizePt * SCALE * 1.8);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.font = fontString(sizePt, style);
  ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 4, baseline);
  return {
    url: canvas.toDataURL('image/png'),
    w: (w / SCALE) * PT_MM,
    h: (h / SCALE) * PT_MM,
    base: (baseline / SCALE) * PT_MM,
  };
}

export function downloadTripPdf(trip) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const PAGE_W = 210;
  const PAGE_H = 297;
  const M = 16; // page margin
  const W = PAGE_W - M * 2; // usable width
  const BOTTOM = PAGE_H - 20; // keep space for the footer
  let y = 0; // the current vertical position on the page (in mm)

  // ---------- Small drawing helpers ----------
  const setFont = (size, style = 'normal', color = INK) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
  };
  const lh = (size) => size * 0.5; // line height in mm for a font size in points

  const newPage = () => {
    doc.addPage();
    y = M;
  };
  // Start a new page if the next block would not fit
  const ensure = (height) => {
    if (y + height > BOTTOM) newPage();
  };

  // Breaks text into lines for a width. Each line knows if it needs the browser to draw it.
  const wrap = (value, width, size, style) => {
    const text = prep(value);
    if (!text) return [];
    if (isPlain(text)) {
      setFont(size, style);
      return doc.splitTextToSize(text, width).map((t) => ({ text: t, image: false }));
    }
    return wrapImageText(text, width, size, style).map((t) => ({ text: t, image: true }));
  };

  // Draws one wrapped line with its baseline at baseY
  const put = (line, x, baseY, size, style, color) => {
    if (line.image) {
      const img = lineImage(line.text, size, style, color);
      doc.addImage(img.url, 'PNG', x, baseY - img.base, img.w, img.h);
    } else {
      setFont(size, style, color);
      doc.text(line.text, x, baseY);
    }
  };

  // Draws only the first line of a text (used in tight places like table cells)
  const single = (value, x, baseY, size, style, color, width = W) => {
    const [first] = wrap(value, width, size, style);
    if (first) put(first, x, baseY, size, style, color);
  };

  // Wrapped text. Moves y down.
  const paragraph = (text, { size = 10, style = 'normal', color = INK, x = M, width = W, after = 1.5 } = {}) => {
    wrap(text, width, size, style).forEach((line) => {
      ensure(lh(size));
      y += lh(size);
      put(line, x, y, size, style, color);
    });
    y += after;
  };

  const heading = (text) => {
    ensure(20);
    y += 6;
    setFont(14, 'bold', PRIMARY);
    y += lh(14);
    doc.text(prep(text), M, y);
    y += 2;
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.4);
    doc.line(M, y, M + W, y);
    y += 2;
  };

  // ---------- Numbers we need ----------
  const totals = { Stay: 0, Food: 0, Transport: 0, Activities: 0 };
  trip.plan.forEach((d) => {
    totals.Stay += d.stay || 0;
    d.items.forEach((it) => {
      if (totals[it.category] !== undefined) totals[it.category] += it.cost || 0;
    });
  });
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  const first = trip.plan[0];
  const last = trip.plan[trip.plan.length - 1];

  // ---------- Cover ----------
  doc.setFillColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.rect(0, 0, PAGE_W, 34, 'F');
  setFont(22, 'bolditalic', [255, 255, 255]);
  doc.text('Wanderly', M, 17);
  setFont(9, 'normal', [255, 232, 220]);
  doc.text('AI-assisted travel plan', M, 25);
  doc.text(
    `Generated on ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    M + W,
    25,
    { align: 'right' }
  );
  y = 40;

  paragraph(`${trip.days} ${trip.days === 1 ? 'Day' : 'Days'} in ${trip.destination}`, {
    size: 20, style: 'bold', after: 2,
  });
  if (first?.date && last?.date) {
    paragraph(`${dateText(first.date)} to ${dateText(last.date)}`, { size: 10.5, color: MUTED });
  }
  if (trip.vibes?.length) {
    paragraph(`Travel style: ${trip.vibes.join(', ')}${(trip.travelers || 1) > 1 ? `  |  ${trip.travelers} travelers (costs are for the whole group)` : ''}`);
  }

  // Summary box
  y += 3;
  ensure(26);
  doc.setFillColor(251, 245, 240);
  doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, y, W, 20, 3, 3, 'FD');
  [
    ['Estimated budget', rs(grandTotal), PRIMARY],
    ['Budget per day', rs(trip.budgetPerDay), INK],
    ['Duration', `${trip.days} ${trip.days === 1 ? 'day' : 'days'}`, INK],
  ].forEach(([label, value, color], i) => {
    const cx = M + 6 + i * (W / 3);
    setFont(7.5, 'bold', MUTED);
    doc.text(label.toUpperCase(), cx, y + 7);
    setFont(13, 'bold', color);
    doc.text(value, cx, y + 15);
  });
  y += 24;

  paragraph(
    'Costs are AI estimates and are not live prices. Please verify prices and availability before booking.',
    { size: 8.5, style: 'italic', color: MUTED }
  );

  // ---------- Weather ----------
  const weatherDays = trip.plan.filter(
    (d) => d.weather && d.weather.source && d.weather.source !== 'none' && d.weather.temp != null
  );
  if (weatherDays.length) {
    heading('Weather');
    setFont(8, 'bold', MUTED);
    y += 5;
    doc.text('DAY', M, y);
    doc.text('DATE', M + 14, y);
    doc.text('CONDITION', M + 46, y);
    doc.text('TEMPERATURE', M + 96, y);
    doc.text('RAIN CHANCE', M + 132, y);
    y += 1;
    weatherDays.forEach((d) => {
      ensure(7);
      y += 5.5;
      const w = d.weather;
      setFont(9.5, 'bold', INK);
      doc.text(`Day ${d.day}`, M, y);
      setFont(9.5, 'normal', INK);
      doc.text(dateText(d.date), M + 14, y);
      doc.text(prep(w.label) + (w.source === 'typical' ? ' (typical)' : ''), M + 46, y);
      const range = w.tempMin != null && w.tempMax != null ? `${w.tempMin}-${w.tempMax}°C` : `${w.temp}°C`;
      doc.text(range, M + 96, y);
      doc.text(w.rain != null ? `${w.rain}%` : '-', M + 132, y);
    });
    y += 2;
    paragraph(
      'Forecast covers about 16 days. Days marked "typical" show the weather on the same dates last year. Weather data: Open-Meteo.com.',
      { size: 8, style: 'italic', color: MUTED }
    );
  }

  // ---------- Day by day ----------
  heading('Day-by-day plan');
  trip.plan.forEach((d) => {
    const dayTotal = (d.stay || 0) + d.items.reduce((s, it) => s + (it.cost || 0), 0);
    ensure(36);
    y += 5;
    setFont(12, 'bold', INK);
    y += lh(12);
    doc.text(`Day ${d.day}${d.date ? '  -  ' + dateText(d.date) : ''}`, M, y);
    setFont(10, 'bold', PRIMARY);
    doc.text(rs(dayTotal), M + W, y, { align: 'right' });
    y += 1;
    paragraph(d.title, { size: 10, style: 'italic', color: MUTED, after: 1 });

    d.items.forEach((it) => {
      const TX = M + 24; // where the title and description start
      const titleLines = wrap(it.title, W - 24 - 26, 10, 'bold');
      const descLines = wrap(it.desc, W - 24, 9, 'normal');
      const titleCount = Math.max(1, titleLines.length);
      ensure(titleCount * 5 + descLines.length * 4.3 + 9);

      y += 1;
      const top = y;
      setFont(8.5, 'bold', PRIMARY);
      doc.text(prep(it.time), M, top + 4);
      titleLines.forEach((line, i) => put(line, TX, top + 4 + i * 5, 10, 'bold', INK));
      setFont(9, 'bold', INK);
      doc.text(rs(it.cost), M + W, top + 4, { align: 'right' });

      let ty = top + 4 + (titleCount - 1) * 5;
      descLines.forEach((line, i) => put(line, TX, ty + 4.3 * (i + 1), 9, 'normal', MUTED));
      ty += descLines.length * 4.3;

      const catColor = CATEGORY_COLORS[it.category] || MUTED;
      setFont(7.5, 'bold', catColor);
      doc.text(prep(it.category).toUpperCase(), TX, ty + 4.2);
      y = ty + 6.5;
    });

    // The overnight stay estimate for this day
    ensure(9);
    y += 5;
    setFont(9, 'bold', SECONDARY);
    doc.text('Overnight stay (estimate)', M + 24, y);
    doc.text(rs(d.stay), M + W, y, { align: 'right' });
    y += 3;
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M, y, M + W, y);
  });

  // ---------- Budget ----------
  heading('Budget breakdown');
  Object.entries(totals).forEach(([name, value]) => {
    ensure(9);
    y += 6;
    setFont(9.5, 'normal', INK);
    doc.text(name, M, y);
    const barX = M + 30;
    const barW = 85;
    doc.setFillColor(240, 232, 224);
    doc.rect(barX, y - 3.2, barW, 3.6, 'F');
    const color = CATEGORY_COLORS[name];
    doc.setFillColor(color[0], color[1], color[2]);
    if (value && grandTotal) doc.rect(barX, y - 3.2, Math.max(0.6, (barW * value) / grandTotal), 3.6, 'F');
    const percent = grandTotal ? Math.round((value / grandTotal) * 100) : 0;
    setFont(9.5, 'bold', INK);
    doc.text(`${rs(value)}  (${percent}%)`, M + W, y, { align: 'right' });
    y += 1;
  });
  y += 3;
  setFont(10.5, 'bold', PRIMARY);
  ensure(8);
  y += 5;
  doc.text('Total (estimate)', M, y);
  doc.text(rs(grandTotal), M + W, y, { align: 'right' });
  y += 2;

  // ---------- Places to stay ----------
  if (Array.isArray(trip.stays) && trip.stays.length > 0) {
    heading('Places to stay');
    paragraph(
      'Found on the web. Prices are copied from the source pages and may be out of date. Availability is not shown, so please check the website and book on your own.',
      { size: 8.5, style: 'italic', color: MUTED, after: 2 }
    );
    trip.stays.forEach((s) => {
      ensure(26);
      y += 2;
      paragraph(s.name, { size: 11, style: 'bold', after: 0.5 });
      if (s.area) paragraph(`Area: ${s.area}`, { size: 9, color: MUTED, after: 0.5 });
      if (s.why) paragraph(s.why, { size: 9, color: INK, after: 0.5 });
      paragraph(s.priceText ? `Listed price: ${s.priceText}` : 'Price not listed', {
        size: 9, style: 'bold', color: SECONDARY, after: 0.5,
      });
      if (/^https?:\/\//i.test(s.sourceUrl || '')) {
        ensure(lh(9));
        y += lh(9);
        setFont(9, 'normal', [30, 90, 160]);
        doc.textWithLink(`Source: ${prep(s.sourceName || s.sourceUrl).slice(0, 70)}`, M, y, { url: s.sourceUrl });
        y += 2;
      }
    });
  }

  // ---------- Packing checklist ----------
  if (trip.packing?.categories?.length) {
    const packedIds = new Set(trip.packing.packed || []);
    const allItems = trip.packing.categories.flatMap((c) => c.items);
    heading('Packing checklist');
    paragraph(
      `${allItems.filter((i) => packedIds.has(i.id)).length} of ${allItems.length} items packed. Created by AI from your trip style and the weather, so please double-check essentials like documents and any personal medicines yourself.`,
      { size: 8.5, style: 'italic', color: MUTED, after: 1 }
    );

    const colW = W / 2;
    trip.packing.categories.forEach((cat) => {
      ensure(18);
      y += 5;
      single(cat.name, M, y, 10.5, 'bold', INK);
      y += 1;
      cat.items.forEach((it, i) => {
        const col = i % 2;
        if (col === 0) {
          ensure(6);
          y += 5.5;
        }
        const x = M + col * colW;
        doc.setDrawColor(MUTED[0], MUTED[1], MUTED[2]);
        doc.setLineWidth(0.3);
        doc.rect(x, y - 3.2, 3.4, 3.4);
        if (packedIds.has(it.id)) {
          doc.line(x + 0.6, y - 1.5, x + 1.5, y - 0.5);
          doc.line(x + 1.5, y - 0.5, x + 2.9, y - 2.7);
        }
        // Long labels are cut after the first line
        const label = prep(it.label) + (it.qty > 1 ? ` x${it.qty}` : '');
        const lines = wrap(label, colW - 8, 9.5, 'normal');
        if (lines[0]) {
          const shown = { ...lines[0] };
          if (lines.length > 1) shown.text = shown.text.trimEnd() + '...';
          put(shown, x + 5.5, y, 9.5, 'normal', INK);
        }
      });
      y += 1;
    });
  }

  // ---------- Footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M, PAGE_H - 15, M + W, PAGE_H - 15);
    setFont(8, 'bold', PRIMARY);
    doc.text('Wanderly', M, PAGE_H - 10.5);
    setFont(8, 'normal', MUTED);
    doc.text(`Page ${p} of ${pages}`, M + W, PAGE_H - 10.5, { align: 'right' });
    setFont(7, 'normal', MUTED);
    doc.text(
      'Student project. Costs are AI estimates, stay prices are not live. Weather data: Open-Meteo.com. Please verify before booking.',
      M,
      PAGE_H - 6.5
    );
  }

  const slug =
    prep(trip.destination)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'trip';
  doc.save(`Wanderly-${slug}-${trip.days}days.pdf`);
}